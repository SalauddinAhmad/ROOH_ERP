// Server-only: student fee charges, concessions (financial aid) and fee receipts. A receipt is
// Pending until another approver accepts it; only then does money post to finance_ledger (insert-only).
// Rules are in fee-payments-rules.ts. Callers must already be signed in (see finance-fees.functions.ts).
import { randomUUID } from "node:crypto";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  auditLog,
  feeCharges,
  feeConcessions,
  feeReceiptLines,
  feeReceipts,
  financeLedger,
  students,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { checkApproval, getLatestClosedMonth } from "./finance-controls.server";
import { isDateLocked } from "./finance-controls-rules";
import { round2 } from "./finance-ledger-rules";
import { today } from "./dates";
import {
  collectibleOf,
  collectProblem,
  decideDiscountProblem,
  decidePaymentProblem,
  dueOf,
  feeAccountOf,
  invoiceSkipped,
  netOf,
  recommendDiscountProblem,
  voidInvoiceProblem,
  type DiscountFacts,
  type InvoiceFacts,
} from "./fee-payments-rules";

export type FeeResult = { ok: true; id?: string } | { ok: false; message: string };
type Conn = ReturnType<typeof getDb>["db"];

const num = (v: string | number) => Number(v);
const deny = (message: string) => ({ ok: false as const, message });

export interface ChargeState {
  id: string;
  studentId: string;
  typeName: string;
  month: string;
  amount: number;
  net: number;
  approvedPaid: number;
  pendingPaid: number;
  collectible: number;
  due: number;
}

/** Net, approved paid, pending paid and what is still collectible, for every active charge of one student. */
export async function chargeStates(conn: Conn, studentId: string): Promise<ChargeState[]> {
  return chargeStatesOf(conn, [studentId]);
}

/** The same figures for several students at once. */
async function chargeStatesOf(conn: Conn, studentIds: string[]): Promise<ChargeState[]> {
  const charges = await conn
    .select()
    .from(feeCharges)
    .where(and(inArray(feeCharges.studentId, studentIds), eq(feeCharges.status, "Active")));
  const concessions = await conn
    .select()
    .from(feeConcessions)
    .where(inArray(feeConcessions.studentId, studentIds));
  const paid = await conn
    .select({
      chargeId: feeReceiptLines.invoiceId,
      amount: feeReceiptLines.amount,
      status: feeReceipts.status,
    })
    .from(feeReceiptLines)
    .innerJoin(feeReceipts, eq(feeReceiptLines.paymentId, feeReceipts.id))
    .innerJoin(feeCharges, eq(feeReceiptLines.invoiceId, feeCharges.id))
    .where(inArray(feeCharges.studentId, studentIds));

  const discounts: DiscountFacts[] = concessions.map((d) => ({
    studentId: d.studentId,
    applicableFor: d.applicableFor,
    mode: d.mode === "%" ? "%" : "Fixed",
    value: num(d.value),
    status: d.status as DiscountFacts["status"],
    createdOn: d.createdOn,
    decidedOn: d.decidedOn ?? null,
  }));
  const sumPaid = (chargeId: string, status: string) =>
    round2(
      paid
        .filter((r) => r.chargeId === chargeId && r.status === status)
        .reduce((a, r) => a + num(r.amount), 0),
    );

  return charges.map((c) => {
    const inv: InvoiceFacts = {
      id: c.id,
      studentId: c.studentId,
      month: c.month,
      typeName: c.typeName,
      amount: num(c.amount),
      createdOn: c.createdOn,
    };
    const net = netOf(inv, discounts);
    const approvedPaid = sumPaid(c.id, "Approved");
    const pendingPaid = sumPaid(c.id, "Pending");
    return {
      id: c.id,
      studentId: c.studentId,
      typeName: c.typeName,
      month: c.month,
      amount: inv.amount,
      net,
      approvedPaid,
      pendingPaid,
      collectible: collectibleOf(net, approvedPaid, pendingPaid),
      due: dueOf(net, approvedPaid),
    };
  });
}

/** Next receipt number RCT-YYYY-NNNN. The advisory lock stops two collections taking the same number. */
async function nextReceiptNo(tx: Conn, day: string): Promise<string> {
  const year = day.slice(0, 4);
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('fee_receipt_no'))`);
  const [row] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(feeReceipts)
    .where(sql`${feeReceipts.receiptNo} like ${`RCT-${year}-%`}`);
  return `RCT-${year}-${String((row?.n ?? 0) + 1).padStart(4, "0")}`;
}

/** Forward regular, dues or extra fees for students. Duplicates and closed months are skipped. */
export interface ChargeInput {
  studentId: string;
  month: string;
  typeName: string;
  description: string;
  amount: number;
  dueDate: string;
  kind: "Regular" | "Dues" | "Extra";
}

/** One forwarded fee as the server holds it. `inserted` is false when the row already existed. */
export interface ForwardedCharge {
  id: string;
  studentId: string;
  month: string;
  typeName: string;
  description: string;
  amount: number;
  dueDate: string;
  kind: "Regular" | "Dues" | "Extra";
  createdOn: string;
  inserted: boolean;
}
export type ChargesResult = { ok: true; rows: ForwardedCharge[] } | { ok: false; message: string };

/**
 * Forward fees. One fee type per student per month is billed once: a repeat (or a row that already
 * exists) is returned with inserted false, so the browser can show who was skipped and keep its copy
 * in step. Closed months and zero amounts are dropped before anything is written.
 */
export async function addCharges(
  items: ChargeInput[],
  actor: StaffIdentity,
): Promise<ChargesResult> {
  if (!serverPermsOf(actor.role).includes("fees.collect"))
    return deny("You do not have permission to forward fees");
  const latest = await getLatestClosedMonth();
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const rows: ForwardedCharge[] = [];
    for (const item of items) {
      if (invoiceSkipped(item.amount, item.month, latest)) continue;
      const inserted = await tx
        .insert(feeCharges)
        .values({
          id: `IN-${randomUUID()}`,
          studentId: item.studentId,
          month: item.month,
          typeName: item.typeName,
          description: item.description,
          amount: String(round2(item.amount)),
          dueDate: item.dueDate,
          kind: item.kind,
          createdOn: today(),
          createdBy: actor.employeeId,
        })
        .onConflictDoNothing()
        .returning({ id: feeCharges.id });
      const [row] = await tx
        .select()
        .from(feeCharges)
        .where(
          and(
            eq(feeCharges.studentId, item.studentId),
            eq(feeCharges.month, item.month),
            eq(feeCharges.typeName, item.typeName),
            eq(feeCharges.status, "Active"),
          ),
        )
        .limit(1);
      if (!row) continue;
      rows.push({
        id: row.id,
        studentId: row.studentId,
        month: row.month,
        typeName: row.typeName,
        description: row.description,
        amount: num(row.amount),
        dueDate: String(row.dueDate),
        kind: row.kind as ForwardedCharge["kind"],
        createdOn: String(row.createdOn),
        inserted: inserted.length > 0,
      });
    }
    const added = rows.filter((r) => r.inserted).length;
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "fees.charges_forwarded",
      entity: "fee_charges",
      entityId: "batch",
      details: { requested: items.length, added },
    });
    return { ok: true as const, rows };
  });
}

/** Void a fee. Never deleted: the row is kept with status Removed. Blocked once money is against it. */
export async function voidCharge(id: string, actor: StaffIdentity): Promise<FeeResult> {
  const perms = serverPermsOf(actor.role);
  if (actor.role === "accountant" || !perms.includes("finance.delete"))
    return deny("You do not have permission to remove fees");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [charge] = await tx.select().from(feeCharges).where(eq(feeCharges.id, id)).for("update");
    if (!charge || charge.status !== "Active") return deny("Fee not found");
    const [sum] = await tx
      .select({ total: sql<string>`coalesce(sum(${feeReceiptLines.amount}), 0)` })
      .from(feeReceiptLines)
      .innerJoin(feeReceipts, eq(feeReceiptLines.paymentId, feeReceipts.id))
      .where(and(eq(feeReceiptLines.invoiceId, id), ne(feeReceipts.status, "Rejected")));
    const problem = voidInvoiceProblem({
      month: charge.month,
      latestClosedMonth: await getLatestClosedMonth(tx),
      collectedNotRejected: num(sum?.total ?? 0),
    });
    if (problem) return deny(problem);
    await tx
      .update(feeCharges)
      .set({ status: "Removed", updatedAt: new Date() })
      .where(eq(feeCharges.id, id));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "fees.charge_voided",
      entity: "fee_charges",
      entityId: id,
      details: { studentId: charge.studentId, amount: num(charge.amount) },
    });
    return { ok: true as const };
  });
}

/** Record a collection for one student. It stays Pending until another approver accepts it. */
export interface CollectInput {
  studentId: string;
  day: string;
  mode: "Cash" | "Bank" | "bKash" | "Nagad" | "Other";
  reference: string;
  note: string;
  lines: { chargeId: string; amount: number }[];
  /** One key per submit attempt. A repeat with the same key returns the first receipt. */
  idempotencyKey?: string | undefined;
}

export type CollectResult =
  { ok: true; id: string; receiptNo: string } | { ok: false; message: string };

export async function collectFee(
  input: CollectInput,
  actor: StaffIdentity,
): Promise<CollectResult> {
  if (!serverPermsOf(actor.role).includes("fees.collect"))
    return deny("You do not have permission to collect fees");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    // Lock this student's charges, so two collections cannot both use the same due.
    await tx
      .select({ id: feeCharges.id })
      .from(feeCharges)
      .where(eq(feeCharges.studentId, input.studentId))
      .for("update");
    // Replay check comes after the lock: the first attempt has already used these dues, so the
    // due check below would refuse a genuine repeat. Same key → same receipt, nothing new written.
    if (input.idempotencyKey) {
      const [first] = await tx
        .select({ id: feeReceipts.id, receiptNo: feeReceipts.receiptNo })
        .from(feeReceipts)
        .where(eq(feeReceipts.idempotencyKey, input.idempotencyKey))
        .limit(1);
      if (first) return { ok: true as const, id: first.id, receiptNo: first.receiptNo };
    }
    const states = await chargeStates(tx, input.studentId);
    const byId = new Map(states.map((s) => [s.id, s]));
    const problem = collectProblem({
      day: input.day,
      today: today(),
      latestClosedMonth: await getLatestClosedMonth(tx),
      lines: input.lines.map((l) => ({
        amount: l.amount,
        available: byId.get(l.chargeId)?.collectible ?? null,
      })),
    });
    if (problem) return deny(problem);

    const used = input.lines.filter((l) => l.amount > 0);
    const total = round2(used.reduce((a, l) => a + l.amount, 0));
    const id = `FR-${randomUUID()}`;
    const receiptNo = await nextReceiptNo(tx, input.day);
    await tx.insert(feeReceipts).values({
      id,
      idempotencyKey: input.idempotencyKey ?? null,
      receiptNo,
      studentId: input.studentId,
      day: input.day,
      mode: input.mode,
      reference: input.reference,
      total: String(total),
      collectedBy: actor.employeeId,
      collectedByName: actor.name,
      status: "Pending",
      note: input.note,
    });
    await tx.insert(feeReceiptLines).values(
      used.map((l) => ({
        paymentId: id,
        invoiceId: l.chargeId,
        amount: String(round2(l.amount)),
      })),
    );
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "fees.collected",
      entity: "fee_receipts",
      entityId: id,
      details: { studentId: input.studentId, total, mode: input.mode },
    });
    return { ok: true as const, id, receiptNo };
  });
}

/** Accept or reject a pending receipt. Only an approver who did not collect it may decide. Accepting posts to the ledger. */
export async function decideFeeReceipt(
  id: string,
  decision: "Approved" | "Rejected",
  actor: StaffIdentity,
): Promise<FeeResult> {
  if (!serverPermsOf(actor.role).includes("finance.approve"))
    return deny("You do not have permission to approve");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [receipt] = await tx
      .select()
      .from(feeReceipts)
      .where(eq(feeReceipts.id, id))
      .for("update");
    if (!receipt) return deny("Receipt not found");
    // The same approver repeating the same decision (double tap, retry): it is already done, so
    // nothing new is written and no second ledger line is posted.
    if (receipt.status === decision && receipt.decidedBy === actor.employeeId)
      return { ok: true as const };
    await tx
      .select({ id: feeCharges.id })
      .from(feeCharges)
      .where(eq(feeCharges.studentId, receipt.studentId))
      .for("update");

    const total = num(receipt.total);
    const states = await chargeStates(tx, receipt.studentId);
    const byId = new Map(states.map((s) => [s.id, s]));
    const lines = await tx.select().from(feeReceiptLines).where(eq(feeReceiptLines.paymentId, id));
    const approving = decision === "Approved";
    const problem = decidePaymentProblem({
      status: receipt.status,
      actorId: actor.employeeId,
      collectorId: receipt.collectedBy,
      approvalDenied: approving ? await checkApproval(actor, total, tx) : null,
      closed: isDateLocked(String(receipt.day), await getLatestClosedMonth(tx)),
      approving,
      lines: lines.map((l) => ({
        amount: num(l.amount),
        due: byId.get(l.invoiceId)?.due ?? null,
      })),
    });
    if (problem) return deny(problem);

    await tx
      .update(feeReceipts)
      .set({
        status: decision,
        decidedBy: actor.employeeId,
        decidedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(feeReceipts.id, id));
    if (approving)
      await tx.insert(financeLedger).values({
        day: String(receipt.day),
        account: feeAccountOf(receipt.mode),
        head: `Student fees · ${receipt.studentId}`,
        direction: "in",
        amount: String(round2(total)),
        sourceType: "fee",
        sourceId: id,
        postedBy: receipt.collectedBy,
        approvedBy: actor.employeeId,
      });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: approving ? "fees.receipt_approved" : "fees.receipt_rejected",
      entity: "fee_receipts",
      entityId: id,
      details: { total: round2(total) },
    });
    return { ok: true as const };
  });
}

/** Recommend a concession for one student. It stays Pending until the Chairman decides. */
export interface ConcessionInput {
  studentId: string;
  discountType: string;
  applicableFor: string;
  mode: "%" | "Fixed";
  value: number;
  reason: string;
}

export async function recommendConcession(
  input: ConcessionInput,
  actor: StaffIdentity,
): Promise<FeeResult> {
  if (!serverPermsOf(actor.role).includes("fees.discount"))
    return deny("You do not have discount recommendation permission");
  const problem = recommendDiscountProblem({
    reason: input.reason,
    value: input.value,
    mode: input.mode,
  });
  if (problem) return deny(problem);
  const { db } = getDb();
  const [student] = await db
    .select({ id: students.studentId })
    .from(students)
    .where(eq(students.studentId, input.studentId));
  if (!student) return deny("Choose a valid student");
  return db.transaction(async (tx) => {
    // No unique index here, so the same discount for one student is saved one request at a time.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`concession:${input.studentId}|${input.discountType}|${input.applicableFor}`}))`,
    );
    const [have] = await tx
      .select({ id: feeConcessions.id })
      .from(feeConcessions)
      .where(
        and(
          eq(feeConcessions.studentId, input.studentId),
          eq(feeConcessions.discountType, input.discountType),
          eq(feeConcessions.applicableFor, input.applicableFor),
          eq(feeConcessions.archived, false),
          ne(feeConcessions.status, "Rejected"),
        ),
      )
      .limit(1);
    if (have) return deny("This student already has this discount");
    const id = `DS-${randomUUID()}`;
    await tx.insert(feeConcessions).values({
      id,
      studentId: input.studentId,
      discountType: input.discountType,
      applicableFor: input.applicableFor,
      mode: input.mode,
      value: String(round2(input.value)),
      reason: input.reason,
      status: "Pending",
      createdOn: today(),
      recommendedBy: actor.employeeId,
    });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "fees.concession_recommended",
      entity: "fee_concessions",
      entityId: id,
      details: { studentId: input.studentId, value: round2(input.value), mode: input.mode },
    });
    return { ok: true as const, id };
  });
}

/** Removes a concession that is not approved. It is archived, never erased. */
export async function removeConcession(id: string, actor: StaffIdentity): Promise<FeeResult> {
  if (!serverPermsOf(actor.role).includes("finance.delete") || actor.role === "accountant")
    return deny("You do not have permission to delete accounts records");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(feeConcessions)
      .where(eq(feeConcessions.id, id))
      .for("update");
    if (!row || row.archived) return deny("Discount not found");
    if (row.status === "Approved") return deny("Approved discounts cannot be removed");
    await tx
      .update(feeConcessions)
      .set({ archived: true, updatedAt: new Date() })
      .where(eq(feeConcessions.id, id));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "fees.concession_removed",
      entity: "fee_concessions",
      entityId: id,
      details: { studentId: row.studentId },
    });
    return { ok: true as const };
  });
}

/** Chairman (super admin) decides a concession. The person who recommended it cannot. */
export async function decideConcession(
  id: string,
  decision: "Approved" | "Rejected",
  actor: StaffIdentity,
): Promise<FeeResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(feeConcessions)
      .where(eq(feeConcessions.id, id))
      .for("update");
    if (!row) return deny("Recommendation not found");
    const problem = decideDiscountProblem({
      isChairman: actor.role === "super_admin",
      status: row.status,
      recommenderId: row.recommendedBy,
      actorId: actor.employeeId,
    });
    if (problem) return deny(problem);
    await tx
      .update(feeConcessions)
      .set({
        status: decision,
        decidedOn: today(),
        decidedBy: actor.employeeId,
        updatedAt: new Date(),
      })
      .where(eq(feeConcessions.id, id));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: decision === "Approved" ? "fees.concession_approved" : "fees.concession_rejected",
      entity: "fee_concessions",
      entityId: id,
      details: { studentId: row.studentId, value: num(row.value), mode: row.mode },
    });
    return { ok: true as const };
  });
}

/** Who may read fee amounts: Accounts and the Super Admin. HR and teachers may not. */
const seesFees = (actor: StaffIdentity) => {
  const perms = serverPermsOf(actor.role);
  return perms.includes("fees.collect") || perms.includes("finance.approve");
};

/**
 * For the exam eligibility screen: only whether each student still owes a fee, never how much.
 * A Student ID the school server does not hold is left out, so the screen shows it as unknown.
 */
export async function loadDueFlags(studentIds: string[], actor: StaffIdentity) {
  if (!serverPermsOf(actor.role).includes("module.exams"))
    return deny("You do not have access to exams.");
  const { db } = getDb();
  const known = await db
    .select({ id: students.studentId })
    .from(students)
    .where(inArray(students.studentId, studentIds));
  const owing = new Set(
    (await chargeStatesOf(db, studentIds)).filter((c) => c.due > 0).map((c) => c.studentId),
  );
  return {
    ok: true as const,
    flags: Object.fromEntries(
      known.map((s) => [s.id, owing.has(s.id) ? ("due" as const) : ("clear" as const)]),
    ),
  };
}

/** One student's fee position and receipts, for the student record and the fees screen. */
export async function loadStudentFees(studentId: string, actor: StaffIdentity) {
  if (!seesFees(actor)) return deny("You do not have permission to view student fees");
  const { db } = getDb();
  const charges = await chargeStates(db, studentId);
  const receipts = await db
    .select({
      id: feeReceipts.id,
      receiptNo: feeReceipts.receiptNo,
      day: feeReceipts.day,
      mode: feeReceipts.mode,
      total: feeReceipts.total,
      status: feeReceipts.status,
      collectedByName: feeReceipts.collectedByName,
    })
    .from(feeReceipts)
    .where(eq(feeReceipts.studentId, studentId));
  return { ok: true as const, charges, receipts };
}

/**
 * Every active fee charge and every receipt, for the staff fee screens. Browsers keep only a cache of
 * this; the server stays the source of truth. Voided charges are left out.
 */
export async function loadFeeState(actor: StaffIdentity) {
  if (!seesFees(actor)) return deny("You do not have permission to view fees");
  const { db } = getDb();
  const charges = await db.select().from(feeCharges).where(eq(feeCharges.status, "Active"));
  const receipts = await db.select().from(feeReceipts);
  const lines = await db.select().from(feeReceiptLines);
  return {
    ok: true as const,
    charges: charges.map((c) => ({
      id: c.id,
      studentId: c.studentId,
      month: c.month,
      typeName: c.typeName,
      description: c.description,
      amount: num(c.amount),
      dueDate: String(c.dueDate),
      kind: c.kind as ForwardedCharge["kind"],
      createdOn: String(c.createdOn),
    })),
    receipts: receipts.map((r) => ({
      id: r.id,
      receiptNo: r.receiptNo,
      studentId: r.studentId,
      day: String(r.day),
      mode: r.mode as CollectInput["mode"],
      reference: r.reference,
      note: r.note,
      total: num(r.total),
      status: r.status as "Pending" | "Approved" | "Rejected",
      collectedBy: r.collectedBy,
      collectedByName: r.collectedByName,
      decidedBy: r.decidedBy ?? null,
      lines: lines
        .filter((l) => l.paymentId === r.id)
        .map((l) => ({ invoiceId: l.invoiceId, amount: num(l.amount) })),
    })),
  };
}
