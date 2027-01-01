// Server-only: ledger balances and reconciliations in the central database. Callers must already be
// signed in with the permission checked (see finance-ledger.functions.ts). A saved reconciliation is
// never edited; one row per account per day, with one audit row.
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, financeLedger, reconciliations } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { getLatestClosedMonth } from "./finance-controls.server";
import {
  type CashBookRow,
  type LedgerAccount,
  ledgerBalance,
  type LedgerRow,
  reconciliationDifference,
  reconciliationProblem,
  round2,
} from "./finance-ledger-rules";
import { today } from "./dates";

export type LedgerResult = { ok: true; difference?: number } | { ok: false; message: string };

/** Balance of one account on or before `upTo`, read from the append-only ledger. */
export async function accountBalance(account: LedgerAccount, upTo: string): Promise<number> {
  const { db } = getDb();
  const rows: LedgerRow[] = await db
    .select({
      account: financeLedger.account,
      day: sql<string>`${financeLedger.day}::text`,
      direction: financeLedger.direction,
      amount: sql<number>`${financeLedger.amount}::float8`,
    })
    .from(financeLedger)
    .where(and(eq(financeLedger.account, account), sql`${financeLedger.day} <= ${upTo}`))
    .then((r) => r.map((x) => ({ ...x, direction: x.direction === "in" ? "in" : "out" })));
  return ledgerBalance(rows, account, upTo);
}

/**
 * Save a reconciliation of one account for one day. The book balance is read here from the server
 * ledger, never from the browser. Refuses a second reconciliation for the same account and day.
 */
export async function saveReconciliation(
  input: {
    account: LedgerAccount;
    day: string;
    statement: number;
    adjustment: number;
    note: string;
  },
  actor: StaffIdentity,
  id: string,
): Promise<LedgerResult> {
  if (!serverPermsOf(actor.role).includes("finance.close"))
    return { ok: false, message: "You do not have closing permission" };
  const latest = await getLatestClosedMonth();
  const problem = reconciliationProblem(input, today(), latest);
  if (problem) return { ok: false, message: problem };

  const book = await accountBalance(input.account, input.day);
  const difference = reconciliationDifference(input.statement, input.adjustment, book);

  const { db } = getDb();
  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(reconciliations)
      .values({
        id,
        account: input.account,
        day: input.day,
        statement: String(round2(input.statement)),
        adjustment: String(round2(input.adjustment)),
        book: String(book),
        difference: String(difference),
        note: input.note.trim(),
        byId: actor.employeeId,
      })
      .onConflictDoNothing({ target: [reconciliations.account, reconciliations.day] })
      .returning({ id: reconciliations.id });
    if (inserted.length === 0)
      return { ok: false as const, message: "This account is already reconciled for that day" };
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.reconciled",
      entity: "reconciliations",
      entityId: id,
      details: { account: input.account, day: input.day, book, difference },
    });
    return { ok: true as const, difference };
  });
}

/**
 * Every approved money movement, from the append-only finance_ledger, oldest first. Opening balances
 * are ledger rows too, so a running balance from these rows needs no other source.
 */
export async function listCashBook(): Promise<CashBookRow[]> {
  const { db } = getDb();
  const rows = await db
    .select({
      day: sql<string>`${financeLedger.day}::text`,
      account: financeLedger.account,
      direction: financeLedger.direction,
      amount: sql<number>`${financeLedger.amount}::float8`,
      head: financeLedger.head,
      sourceType: financeLedger.sourceType,
      sourceId: financeLedger.sourceId,
      postedBy: financeLedger.postedBy,
      approvedBy: financeLedger.approvedBy,
    })
    .from(financeLedger)
    .orderBy(financeLedger.day, financeLedger.id);
  return rows.map((r) => ({
    ...r,
    direction: r.direction === "in" ? "in" : "out",
  }));
}
