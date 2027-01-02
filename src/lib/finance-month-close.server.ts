// Server-only: close a month, and read the month-end position. Closing runs in one transaction under an
// advisory lock: the date rule, the pending check, the month-end reconciliation for every account, then
// one closed_periods row and one audit row. The read (monthEndView) uses the same checks, so the screen
// can never say "ready" when the close would refuse. Closed months are never reopened; corrections after
// a close are reversal rows dated in an open month. Rules: finance-month-close-rules.ts, finance-controls-rules.ts.
import { and, desc, eq, lte, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  auditLog,
  closedPeriods,
  feeReceipts,
  financeLedger,
  moneyEntries,
  reconciliations,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { closeMonthProblem, monthEnd } from "./finance-controls-rules";
import {
  ledgerBalance,
  LEDGER_ACCOUNTS,
  monthRollup,
  type LedgerRow,
} from "./finance-ledger-rules";
import { monthCloseChecksProblem, type MonthEndCheck } from "./finance-month-close-rules";
import { today } from "./dates";

export type MonthCloseResult = { ok: true } | { ok: false; message: string };

type Conn = ReturnType<typeof getDb>["db"];

/** Pending items, and each account's reconciliation and ledger balance, at the end of `end`. */
async function monthEndFacts(conn: Conn, end: string) {
  const [entries] = await conn
    .select({ n: sql<number>`count(*)::int` })
    .from(moneyEntries)
    .where(and(eq(moneyEntries.status, "Pending"), lte(moneyEntries.day, end)));
  const [receipts] = await conn
    .select({ n: sql<number>`count(*)::int` })
    .from(feeReceipts)
    .where(and(eq(feeReceipts.status, "Pending"), lte(feeReceipts.day, end)));
  const pendingCount = Number(entries?.n ?? 0) + Number(receipts?.n ?? 0);

  const checks: MonthEndCheck[] = [];
  for (const account of LEDGER_ACCOUNTS) {
    const [rec] = await conn
      .select({
        difference: sql<number>`${reconciliations.difference}::float8`,
        book: sql<number>`${reconciliations.book}::float8`,
      })
      .from(reconciliations)
      .where(and(eq(reconciliations.account, account), eq(reconciliations.day, end)))
      .limit(1);
    const rows: LedgerRow[] = await conn
      .select({
        account: financeLedger.account,
        day: sql<string>`${financeLedger.day}::text`,
        direction: financeLedger.direction,
        amount: sql<number>`${financeLedger.amount}::float8`,
      })
      .from(financeLedger)
      .where(and(eq(financeLedger.account, account), lte(financeLedger.day, end)))
      .then((r) => r.map((x) => ({ ...x, direction: x.direction === "in" ? "in" : "out" })));
    checks.push({
      account,
      found: Boolean(rec),
      difference: Number(rec?.difference ?? NaN),
      book: Number(rec?.book ?? NaN),
      ledgerBalance: ledgerBalance(rows, account, end),
    });
  }
  return { pendingCount, checks };
}

/** The closed accounting months, newest first. The screens use it to warn early; writes check again. */
export async function listClosedMonths(): Promise<string[]> {
  const { db } = getDb();
  const rows = await db
    .select({ month: closedPeriods.month })
    .from(closedPeriods)
    .orderBy(desc(closedPeriods.month));
  return rows.map((r) => r.month);
}

export async function closeMonth(month: string, actor: StaffIdentity): Promise<MonthCloseResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    // Closes run one at a time, so two users cannot both close the same month.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('month_close'))`);

    const [latest] = await tx
      .select({ month: closedPeriods.month })
      .from(closedPeriods)
      .orderBy(desc(closedPeriods.month))
      .limit(1);
    const dateProblem = closeMonthProblem(month, today(), latest ? latest.month : null);
    if (dateProblem) return { ok: false as const, message: dateProblem };

    const end = monthEnd(month);
    if (!end) return { ok: false as const, message: "Enter a valid month (YYYY-MM)" };

    const { pendingCount, checks } = await monthEndFacts(tx, end);
    const problem = monthCloseChecksProblem({
      canClose: serverPermsOf(actor.role).includes("finance.close"),
      pendingCount,
      checks,
    });
    if (problem) return { ok: false as const, message: problem };

    await tx.insert(closedPeriods).values({ month, closedBy: actor.employeeId });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.month_closed",
      entity: "closed_periods",
      entityId: month,
      details: {
        month,
        balances: checks.map((c) => ({ account: c.account, book: c.ledgerBalance })),
      },
    });
    return { ok: true as const };
  });
}

export interface MonthEndAccount {
  account: string;
  opening: number;
  inAmt: number;
  outAmt: number;
  closing: number;
  /** Reconciled on the month-end date: statement matches the book, zero difference. */
  reconciled: boolean;
}

export interface MonthEndView {
  month: string;
  closed: boolean;
  accounts: MonthEndAccount[];
  pendingCount: number;
  /** Why the month cannot be closed now, or null when the close would be accepted. */
  closeProblem: string | null;
  closedPeriods: { month: string; closedBy: string; closedAt: string }[];
}

/** The month-end position as the server sees it. Read only; closeMonth still decides on the write. */
export async function monthEndView(
  month: string,
  actor: StaffIdentity,
): Promise<{ ok: true; view: MonthEndView } | { ok: false; message: string }> {
  const { db } = getDb();
  const closes = await db
    .select({
      month: closedPeriods.month,
      closedBy: closedPeriods.closedBy,
      closedAt: sql<string>`${closedPeriods.closedAt}::text`,
    })
    .from(closedPeriods)
    .orderBy(desc(closedPeriods.month));
  const latest = closes[0]; // sorted newest first
  const end = monthEnd(month);
  if (!end) return { ok: false, message: "Enter a valid month (YYYY-MM)" };
  const from = `${month}-01`;

  const rows: LedgerRow[] = await db
    .select({
      account: financeLedger.account,
      day: sql<string>`${financeLedger.day}::text`,
      direction: financeLedger.direction,
      amount: sql<number>`${financeLedger.amount}::float8`,
    })
    .from(financeLedger)
    .where(lte(financeLedger.day, end))
    .then((r) => r.map((x) => ({ ...x, direction: x.direction === "in" ? "in" : "out" })));

  const { pendingCount, checks } = await monthEndFacts(db, end);
  const accounts: MonthEndAccount[] = LEDGER_ACCOUNTS.map((account) => {
    const roll = monthRollup(rows, account, from, end);
    const check = checks.find((c) => c.account === account);
    const reconciled =
      !!check && check.found && check.difference === 0 && check.book === check.ledgerBalance;
    return { ...roll, reconciled };
  });
  const closed = closes.some((c) => c.month === month);
  const closeProblem = closed
    ? "This month is already closed"
    : (closeMonthProblem(month, today(), latest ? latest.month : null) ??
      monthCloseChecksProblem({
        canClose: serverPermsOf(actor.role).includes("finance.close"),
        pendingCount,
        checks,
      }));
  return {
    ok: true,
    view: { month, closed, accounts, pendingCount, closeProblem, closedPeriods: closes },
  };
}
