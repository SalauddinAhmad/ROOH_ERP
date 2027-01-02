// Server-only: petty cash advances, their spending lines and purchase bills. Money moves only through
// finance_ledger, inside one transaction per action with the row locked, so an advance can be settled
// once and a bill paid once. Maker ≠ checker applies to settling and paying. Callers must already be
// signed in with the permission checked (see finance-petty-bills.functions.ts).
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, bills, financeLedger, pettyAdvances, pettyLines } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { checkApproval, getLatestClosedMonth } from "./finance-controls.server";
import { balanceOn } from "./finance-entries.server";
import {
  billPayProblem,
  entryProblem,
  type LedgerAccount,
  pettyAssignProblem,
  pettySettleProblem,
  round2,
} from "./finance-ledger-rules";
import { isDateLocked } from "./finance-controls-rules";
import { REPLAY_MISMATCH } from "./idempotency-rules";
import { today } from "./dates";
import { billHead } from "./finance-heads.server";

export type PettyBillResult = { ok: true } | { ok: false; message: string };

export async function assignPetty(
  input: { empId: string; day: string; assigned: number },
  actor: StaffIdentity,
  id: string,
  idempotencyKey?: string,
): Promise<PettyBillResult> {
  if (!serverPermsOf(actor.role).includes("finance.entry"))
    return { ok: false, message: "You do not have permission to enter money" };
  const empId = input.empId.trim();
  if (!empId) return { ok: false, message: "Choose a person" };
  const { db } = getDb();
  return db.transaction(async (tx) => {
    if (idempotencyKey) {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${"petty_advance:" + idempotencyKey}))`,
      );
      const [first] = await tx
        .select({
          empId: pettyAdvances.empId,
          day: pettyAdvances.day,
          assigned: pettyAdvances.assigned,
          byId: pettyAdvances.byId,
        })
        .from(pettyAdvances)
        .where(eq(pettyAdvances.idempotencyKey, idempotencyKey))
        .limit(1);
      if (first) {
        const same =
          first.empId === empId &&
          first.day === input.day &&
          Number(first.assigned) === round2(input.assigned) &&
          first.byId === actor.employeeId;
        return same ? { ok: true as const } : { ok: false as const, message: REPLAY_MISMATCH };
      }
    }
    // One open advance per person: two requests with different keys queue here.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"petty_open:" + empId}))`);
    const open = await tx
      .select({ id: pettyAdvances.id })
      .from(pettyAdvances)
      .where(and(eq(pettyAdvances.empId, empId), eq(pettyAdvances.status, "Open")))
      .limit(1);
    const cash = await balanceOn(tx, "Cash");
    const problem = pettyAssignProblem(
      input,
      open.length > 0,
      cash,
      today(),
      await getLatestClosedMonth(tx),
    );
    if (problem) return { ok: false as const, message: problem };
    const amount = String(round2(input.assigned));
    await tx.insert(pettyAdvances).values({
      id,
      empId,
      day: input.day,
      assigned: amount,
      status: "Open",
      idempotencyKey: idempotencyKey ?? null,
      byId: actor.employeeId,
    });
    await tx.insert(financeLedger).values({
      day: input.day,
      account: "Cash",
      head: "Petty cash",
      direction: "out",
      amount,
      sourceType: "petty",
      sourceId: id,
      postedBy: actor.employeeId,
      approvedBy: actor.employeeId,
    });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.petty_assigned",
      entity: "petty_advances",
      entityId: id,
      details: { empId, amount },
    });
    return { ok: true as const };
  });
}

export async function addPettyLine(
  advanceId: string,
  line: { day: string; description: string; amount: number },
  actor: StaffIdentity,
  idempotencyKey?: string,
): Promise<PettyBillResult> {
  if (!serverPermsOf(actor.role).includes("finance.entry"))
    return { ok: false, message: "You do not have permission to enter money" };
  const problem = entryProblem(line, today(), await getLatestClosedMonth());
  if (problem) return { ok: false, message: problem };
  if (!line.description.trim())
    return { ok: false, message: "Describe what the money was spent on" };
  const { db } = getDb();
  return db.transaction(async (tx) => {
    if (idempotencyKey) {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${"petty_line:" + idempotencyKey}))`,
      );
      const [first] = await tx
        .select({
          advanceId: pettyLines.advanceId,
          day: pettyLines.day,
          description: pettyLines.description,
          amount: pettyLines.amount,
          byId: pettyLines.byId,
        })
        .from(pettyLines)
        .where(eq(pettyLines.idempotencyKey, idempotencyKey))
        .limit(1);
      if (first) {
        const same =
          first.advanceId === advanceId &&
          first.day === line.day &&
          first.description === line.description.trim() &&
          Number(first.amount) === round2(line.amount) &&
          first.byId === actor.employeeId;
        return same ? { ok: true as const } : { ok: false as const, message: REPLAY_MISMATCH };
      }
    }
    const [advance] = await tx
      .select({ status: pettyAdvances.status })
      .from(pettyAdvances)
      .where(eq(pettyAdvances.id, advanceId))
      .for("update");
    if (!advance || advance.status !== "Open")
      return { ok: false as const, message: "This petty cash is already settled or missing" };
    await tx.insert(pettyLines).values({
      advanceId,
      day: line.day,
      description: line.description.trim(),
      amount: String(round2(line.amount)),
      idempotencyKey: idempotencyKey ?? null,
      byId: actor.employeeId,
    });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.petty_line_added",
      entity: "petty_advances",
      entityId: advanceId,
      details: { amount: round2(line.amount) },
    });
    return { ok: true as const };
  });
}

/**
 * Settle an open advance once. Cash left over returns to Cash; spending above the advance is paid
 * from Cash. The settler cannot be the person who gave the advance out.
 */
export async function settlePetty(
  advanceId: string,
  actor: StaffIdentity,
): Promise<PettyBillResult> {
  if (!serverPermsOf(actor.role).includes("finance.approve"))
    return { ok: false, message: "You do not have permission to approve" };
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [advance] = await tx
      .select()
      .from(pettyAdvances)
      .where(eq(pettyAdvances.id, advanceId))
      .for("update");
    if (!advance || advance.status !== "Open")
      return { ok: false as const, message: "This petty cash is already settled or missing" };
    if (advance.byId === actor.employeeId)
      return {
        ok: false as const,
        message: "You gave this advance — another person must settle it",
      };
    const [sum] = await tx
      .select({ spent: sql<number>`coalesce(sum(${pettyLines.amount}), 0)::float8` })
      .from(pettyLines)
      .where(eq(pettyLines.advanceId, advanceId));
    const spent = Number(sum?.spent ?? 0);
    const assigned = Number(advance.assigned);
    const day = today();
    const cash = await balanceOn(tx, "Cash");
    const problem = pettySettleProblem(spent, assigned, cash, await getLatestClosedMonth(tx), day);
    if (problem) return { ok: false as const, message: problem };

    const diff = round2(assigned - spent);
    if (diff !== 0) {
      await tx.insert(financeLedger).values({
        day,
        account: "Cash",
        head: "Petty cash",
        direction: diff > 0 ? "in" : "out",
        amount: String(round2(Math.abs(diff))),
        sourceType: "petty_settle",
        sourceId: advanceId,
        postedBy: actor.employeeId,
        approvedBy: actor.employeeId,
      });
    }
    await tx
      .update(pettyAdvances)
      .set({
        status: "Settled",
        settledOn: day,
        settledBy: actor.employeeId,
        updatedAt: new Date(),
      })
      .where(eq(pettyAdvances.id, advanceId));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.petty_settled",
      entity: "petty_advances",
      entityId: advanceId,
      details: { assigned, spent, difference: diff },
    });
    return { ok: true as const };
  });
}

export async function addBill(
  input: {
    poNo: string;
    supplier: string;
    contact: string;
    billNo: string;
    day: string;
    amount: number;
    notes: string;
    head: string;
    summary: string;
    file: { name: string; size: number; type: string } | null;
  },
  actor: StaffIdentity,
  id: string,
): Promise<PettyBillResult> {
  if (!serverPermsOf(actor.role).includes("finance.entry"))
    return { ok: false, message: "You do not have permission to enter money" };
  const problem = entryProblem(input, today(), await getLatestClosedMonth());
  if (problem) return { ok: false, message: problem };
  if (!input.supplier.trim() || !input.billNo.trim())
    return { ok: false, message: "Supplier and bill number are required" };
  const { db } = getDb();
  return db.transaction(async (tx) => {
    // Same supplier and bill number queue here, so the second one gets the message below.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`bill:${input.supplier.trim()}|${input.billNo.trim()}`.toLowerCase()}))`,
    );
    const dup = await tx
      .select({ id: bills.id })
      .from(bills)
      .where(
        and(
          sql`lower(${bills.supplier}) = lower(${input.supplier.trim()})`,
          sql`lower(${bills.billNo}) = lower(${input.billNo.trim()})`,
        ),
      )
      .limit(1);
    if (dup.length > 0)
      return {
        ok: false as const,
        message: "This bill number is already entered for the supplier",
      };
    // The head is optional on a bill; when given it must be an active expense head.
    const head = input.head.trim() ? await billHead(tx, input.head) : "";
    if (head === null)
      return {
        ok: false as const,
        message: "This expense head is not in the list or is switched off. Choose an active head.",
      };
    await tx.insert(bills).values({
      id,
      poNo: input.poNo.trim(),
      supplier: input.supplier.trim(),
      contact: input.contact.trim(),
      billNo: input.billNo.trim(),
      day: input.day,
      amount: String(round2(input.amount)),
      notes: input.notes.trim(),
      head,
      summary: input.summary.trim(),
      fileName: input.file?.name ?? null,
      fileSize: input.file?.size ?? null,
      fileType: input.file?.type ?? null,
      status: "Unpaid",
      byId: actor.employeeId,
    });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.bill_added",
      entity: "bills",
      entityId: id,
      details: { supplier: input.supplier.trim(), amount: round2(input.amount) },
    });
    return { ok: true as const };
  });
}

/** Pay an unpaid bill once from one account. Posts one ledger row. The payer cannot be the one who entered it. */
export async function payBill(
  id: string,
  from: LedgerAccount,
  actor: StaffIdentity,
): Promise<PettyBillResult> {
  if (!serverPermsOf(actor.role).includes("finance.approve"))
    return { ok: false, message: "You do not have permission to approve" };
  const latest = await getLatestClosedMonth();
  const day = today();
  if (isDateLocked(day, latest)) return { ok: false, message: "This accounting period is closed" };
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [bill] = await tx.select().from(bills).where(eq(bills.id, id)).for("update");
    if (!bill) return { ok: false as const, message: "Bill not found" };
    const amount = Number(bill.amount);
    const balance = await balanceOn(tx, from);
    const problem = billPayProblem(
      { status: bill.status, byId: bill.byId, amount },
      actor.employeeId,
      from,
      balance,
    );
    if (problem) return { ok: false as const, message: problem };
    const approvalProblem = await checkApproval(actor, amount, tx);
    if (approvalProblem) return { ok: false as const, message: approvalProblem };
    await tx.insert(financeLedger).values({
      day,
      account: from,
      head: bill.head || "Purchase bill",
      direction: "out",
      amount: String(round2(amount)),
      sourceType: "bill",
      sourceId: id,
      postedBy: bill.byId,
      approvedBy: actor.employeeId,
    });
    await tx
      .update(bills)
      .set({
        status: "Paid",
        paidFrom: from,
        paidOn: day,
        paidBy: actor.employeeId,
        updatedAt: new Date(),
      })
      .where(eq(bills.id, id));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.bill_paid",
      entity: "bills",
      entityId: id,
      details: { from, amount: round2(amount) },
    });
    return { ok: true as const };
  });
}
