// Server-only: income, expense and transfer entries. An entry is Pending when entered and posts to
// finance_ledger only when another person approves it. Maker ≠ checker, the approval limit and the
// overdraw check are all enforced here, inside one transaction with the row locked, so a double
// click cannot approve the same entry twice. Callers must already be signed in with the permission
// checked (see finance-entries.functions.ts).
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  auditLog,
  canteenShifts,
  financeLedger,
  moneyEntries,
  transferEntries,
  opsFrs,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { checkApproval, getLatestClosedMonth } from "./finance-controls.server";
import { entryHead } from "./finance-heads.server";
import {
  decideEntryProblem,
  entryProblem,
  type LedgerAccount,
  ledgerBalance,
  type LedgerRow,
  round2,
  transferProblem,
} from "./finance-ledger-rules";
import { today } from "./dates";

export type EntryResult = { ok: true } | { ok: false; message: string };

type Conn = ReturnType<typeof getDb>["db"];

/**
 * Balance of one account as of today, for a write inside `conn`'s transaction. The account's lock is
 * held until that transaction ends, so two payments cannot both spend the same money. Take row locks
 * before calling it.
 */
export async function balanceOn(conn: Conn, account: LedgerAccount): Promise<number> {
  await conn.execute(sql`select pg_advisory_xact_lock(hashtext(${"ledger_account:" + account}))`);
  const day = today();
  const rows: LedgerRow[] = await conn
    .select({
      account: financeLedger.account,
      day: sql<string>`${financeLedger.day}::text`,
      direction: financeLedger.direction,
      amount: sql<number>`${financeLedger.amount}::float8`,
    })
    .from(financeLedger)
    .where(eq(financeLedger.account, account))
    .then((r) => r.map((x) => ({ ...x, direction: x.direction === "in" ? "in" : "out" })));
  return ledgerBalance(rows, account, day);
}

export interface NewEntryInput {
  kind: "income" | "expense";
  day: string;
  account: LedgerAccount;
  head: string;
  studentId: string;
  description: string;
  amount: number;
  /** One key per submit attempt. A repeat with the same key returns the first result. */
  idempotencyKey?: string | undefined;
  campus?: string | undefined;
  qty?: number | undefined;
  note?: string | undefined;
  receivedBy?: string | undefined;
  subHead?: string | undefined;
  expenseType?: string | undefined;
  payee?: string | undefined;
}

/**
 * Record a new income or expense as Pending. It does not touch the ledger until approved.
 * With an idempotencyKey, a repeated request (double click, retry after a dropped connection) gets
 * the first result and writes no second row. The key's advisory lock makes two identical requests
 * arriving at the same moment queue behind each other.
 */
export async function createMoneyEntry(
  input: NewEntryInput,
  actor: StaffIdentity,
  id: string,
): Promise<EntryResult> {
  if (!serverPermsOf(actor.role).includes("finance.entry"))
    return { ok: false, message: "You do not have permission to enter money" };
  const { db } = getDb();
  return db.transaction(async (tx): Promise<EntryResult> => {
    if (input.idempotencyKey) {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${"money_entry:" + input.idempotencyKey}))`,
      );
      const [first] = await tx
        .select({ id: moneyEntries.id })
        .from(moneyEntries)
        .where(eq(moneyEntries.idempotencyKey, input.idempotencyKey))
        .limit(1);
      if (first) return { ok: true };
    }
    const problem = entryProblem(input, today(), await getLatestClosedMonth(tx));
    if (problem) return { ok: false, message: problem };
    if (!input.head.trim()) return { ok: false, message: "Choose a head" };
    // Only an active head of this kind; the row keeps the name as the list spells it.
    const named = await entryHead(tx, input.kind, input.head, input.subHead ?? "");
    if ("problem" in named) return { ok: false, message: named.problem };
    await tx.insert(moneyEntries).values({
      id,
      idempotencyKey: input.idempotencyKey ?? null,
      kind: input.kind,
      day: input.day,
      account: input.account,
      head: named.head,
      studentId: input.studentId.trim() || null,
      description: input.description.trim(),
      campus: (input.campus ?? "").trim(),
      qty: input.qty ?? 1,
      note: (input.note ?? "").trim(),
      receivedBy: (input.receivedBy ?? "").trim(),
      subHead: named.subHead,
      expenseType: (input.expenseType ?? "").trim(),
      payee: (input.payee ?? "").trim(),
      amount: String(round2(input.amount)),
      status: "Pending",
      byId: actor.employeeId,
    });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.entry_created",
      entity: "money_entries",
      entityId: id,
      details: { kind: input.kind, account: input.account, amount: round2(input.amount) },
    });
    return { ok: true };
  });
}

/**
 * Approve or reject a Pending entry. An approval posts exactly one ledger row (in for income, out for
 * expense). The row is locked for the whole decision, so it can be decided only once.
 */
export async function decideMoneyEntry(
  id: string,
  decision: "Approved" | "Rejected",
  actor: StaffIdentity,
): Promise<EntryResult> {
  if (!serverPermsOf(actor.role).includes("finance.approve"))
    return { ok: false, message: "You do not have permission to approve" };
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [entry] = await tx
      .select()
      .from(moneyEntries)
      .where(eq(moneyEntries.id, id))
      .for("update");
    if (!entry) return { ok: false as const, message: "Entry not found" };
    const kind = entry.kind === "expense" ? "expense" : "income";
    const amount = Number(entry.amount);
    const account = entry.account as LedgerAccount;
    const day = entry.day;
    // A canteen settlement is the cashier's own cash, so the cashier cannot decide it either.
    const [shift] = await tx
      .select({ id: canteenShifts.id, cashierId: canteenShifts.cashierId })
      .from(canteenShifts)
      .where(eq(canteenShifts.settlementRef, id))
      .for("update");
    if (shift?.cashierId === actor.employeeId)
      return {
        ok: false as const,
        message: "This is cash from your own shift — another person must approve it",
      };

    // A supplier payment's entry is recorded under its approver; the person who raised it is its
    // maker too, so they cannot decide it either.
    const sp = /^ops-sp:(.+):\d+$/.exec(entry.idempotencyKey ?? "");
    if (sp?.[1]) {
      const [paper] = await tx
        .select({ byId: opsFrs.byId })
        .from(opsFrs)
        .where(eq(opsFrs.id, sp[1]));
      if (paper?.byId === actor.employeeId)
        return {
          ok: false as const,
          message: "You raised this supplier payment — another person must approve it",
        };
    }

    if (decision === "Rejected") {
      if (entry.status !== "Pending") return { ok: false as const, message: "Already decided" };
      if (entry.byId === actor.employeeId)
        return { ok: false as const, message: "You entered this — another person must approve it" };
      await tx
        .update(moneyEntries)
        .set({ status: "Rejected", checkedBy: actor.employeeId, updatedAt: new Date() })
        .where(eq(moneyEntries.id, id));
      if (shift)
        await tx
          .update(canteenShifts)
          .set({ settlementStatus: "Rejected" })
          .where(eq(canteenShifts.id, shift.id));
      await tx.insert(auditLog).values({
        actorId: actor.employeeId,
        action: "finance.entry_rejected",
        entity: "money_entries",
        entityId: id,
        details: { amount },
      });
      return { ok: true as const };
    }

    const limitProblem = await checkApproval(actor, amount, tx);
    const balance = kind === "expense" ? await balanceOn(tx, account) : null;
    const problem = decideEntryProblem(
      { kind, status: entry.status, byId: entry.byId, account, amount, day: String(day) },
      actor.employeeId,
      limitProblem,
      balance,
      await getLatestClosedMonth(tx),
    );
    if (problem) return { ok: false as const, message: problem };

    await tx
      .update(moneyEntries)
      .set({ status: "Approved", checkedBy: actor.employeeId, updatedAt: new Date() })
      .where(eq(moneyEntries.id, id));
    if (shift)
      await tx
        .update(canteenShifts)
        .set({ settlementStatus: "Approved" })
        .where(eq(canteenShifts.id, shift.id));
    await tx.insert(financeLedger).values({
      day: String(day),
      account,
      head: entry.head,
      direction: kind === "income" ? "in" : "out",
      amount: String(round2(amount)),
      sourceType: "entry",
      sourceId: id,
      postedBy: entry.byId,
      approvedBy: actor.employeeId,
    });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.entry_approved",
      entity: "money_entries",
      entityId: id,
      details: { kind, account, amount: round2(amount) },
    });
    return { ok: true as const };
  });
}

/**
 * Record a transfer between two accounts. It posts out of one and into the other in one transaction.
 * A repeat with the same idempotencyKey moves nothing and reports the first result.
 */
export async function createTransfer(
  input: {
    day: string;
    from: LedgerAccount;
    to: LedgerAccount;
    amount: number;
    note: string;
    idempotencyKey?: string | undefined;
  },
  actor: StaffIdentity,
  id: string,
): Promise<EntryResult> {
  if (!serverPermsOf(actor.role).includes("finance.entry"))
    return { ok: false, message: "You do not have permission to enter money" };
  const { db } = getDb();
  return db.transaction(async (tx) => {
    if (input.idempotencyKey) {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${"transfer:" + input.idempotencyKey}))`,
      );
      const [first] = await tx
        .select({ id: transferEntries.id })
        .from(transferEntries)
        .where(eq(transferEntries.idempotencyKey, input.idempotencyKey))
        .limit(1);
      if (first) return { ok: true as const };
    }
    const balanceFrom = await balanceOn(tx, input.from);
    const problem = transferProblem(
      { from: input.from, to: input.to, day: input.day, amount: input.amount },
      balanceFrom,
      today(),
      await getLatestClosedMonth(tx),
    );
    if (problem) return { ok: false as const, message: problem };
    const amount = String(round2(input.amount));
    await tx.insert(transferEntries).values({
      id,
      idempotencyKey: input.idempotencyKey ?? null,
      day: input.day,
      fromAccount: input.from,
      toAccount: input.to,
      amount,
      note: input.note.trim(),
      byId: actor.employeeId,
    });
    await tx.insert(financeLedger).values([
      {
        day: input.day,
        account: input.from,
        head: "Transfer",
        direction: "out",
        amount,
        sourceType: "transfer",
        sourceId: id,
        postedBy: actor.employeeId,
        approvedBy: actor.employeeId,
      },
      {
        day: input.day,
        account: input.to,
        head: "Transfer",
        direction: "in",
        amount,
        sourceType: "transfer",
        sourceId: id,
        postedBy: actor.employeeId,
        approvedBy: actor.employeeId,
      },
    ]);
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.transfer_created",
      entity: "transfer_entries",
      entityId: id,
      details: { from: input.from, to: input.to, amount },
    });
    return { ok: true as const };
  });
}

/** One row of the Finance list. Amounts are numbers for the screen; the database keeps them as numeric. */
export interface MoneyEntryRow {
  id: string;
  kind: "income" | "expense";
  date: string;
  account: LedgerAccount;
  head: string;
  studentId: string;
  description: string;
  campus: string;
  qty: number;
  note: string;
  receivedBy: string;
  subHead: string;
  expenseType: string;
  payee: string;
  amount: number;
  status: "Pending" | "Approved" | "Rejected";
  byId: string;
  checkedBy: string;
}

/** Income or expense entries, newest first. Read-only; the list never changes a row. */
export async function listMoneyEntries(
  kind: "income" | "expense",
  studentId?: string,
): Promise<MoneyEntryRow[]> {
  const { db } = getDb();
  const ofKind = eq(moneyEntries.kind, kind);
  const rows = await db
    .select()
    .from(moneyEntries)
    .where(studentId ? and(ofKind, eq(moneyEntries.studentId, studentId)) : ofKind)
    .orderBy(desc(moneyEntries.day), desc(moneyEntries.createdAt));
  return rows.map((r) => ({
    id: r.id,
    kind,
    date: String(r.day),
    account: r.account as LedgerAccount,
    head: r.head,
    studentId: r.studentId ?? "",
    description: r.description,
    campus: r.campus,
    qty: r.qty,
    note: r.note,
    receivedBy: r.receivedBy,
    subHead: r.subHead,
    expenseType: r.expenseType,
    payee: r.payee,
    amount: Number(r.amount),
    status: r.status as MoneyEntryRow["status"],
    byId: r.byId,
    checkedBy: r.checkedBy ?? "",
  }));
}

export interface TransferRow {
  id: string;
  date: string;
  from: LedgerAccount;
  to: LedgerAccount;
  amount: number;
  note: string;
  byId: string;
}

/** Internal transfers between accounts, newest first. */
export async function listTransfers(): Promise<TransferRow[]> {
  const { db } = getDb();
  const rows = await db
    .select()
    .from(transferEntries)
    .orderBy(desc(transferEntries.day), desc(transferEntries.createdAt));
  return rows.map((r) => ({
    id: r.id,
    date: String(r.day),
    from: r.fromAccount as LedgerAccount,
    to: r.toAccount as LedgerAccount,
    amount: Number(r.amount),
    note: r.note,
    byId: r.byId,
  }));
}
