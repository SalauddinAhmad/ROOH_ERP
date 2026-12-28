// Server-only: close a month. One transaction under an advisory lock: the date rule, the pending check,
// the month-end reconciliation for every account, then one closed_periods row and one audit row.
// Closed months are never reopened; corrections after a close are reversal rows dated in an open month.
// The rules are in finance-month-close-rules.ts and finance-controls-rules.ts.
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
import { ledgerBalance, LEDGER_ACCOUNTS, type LedgerRow } from "./finance-ledger-rules";
import { monthCloseChecksProblem, type MonthEndCheck } from "./finance-month-close-rules";
import { today } from "./dates";

export type MonthCloseResult = { ok: true } | { ok: false; message: string };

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

    const [entries] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(moneyEntries)
      .where(and(eq(moneyEntries.status, "Pending"), lte(moneyEntries.day, end)));
    const [receipts] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(feeReceipts)
      .where(and(eq(feeReceipts.status, "Pending"), lte(feeReceipts.day, end)));
    const pendingCount = Number(entries?.n ?? 0) + Number(receipts?.n ?? 0);

    const checks: MonthEndCheck[] = [];
    for (const account of LEDGER_ACCOUNTS) {
      const [rec] = await tx
        .select({
          difference: sql<number>`${reconciliations.difference}::float8`,
          book: sql<number>`${reconciliations.book}::float8`,
        })
        .from(reconciliations)
        .where(and(eq(reconciliations.account, account), eq(reconciliations.day, end)))
        .limit(1);
      const rows: LedgerRow[] = await tx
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
