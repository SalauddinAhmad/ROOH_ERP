// Pure rule for closing a month. Mirrors the browser's closeMonth in finance-store.ts: the caller needs
// finance.close, nothing may still be Pending up to month end, and every account must have a month-end
// reconciliation with zero difference that matches the current book balance. The date rule itself is
// closeMonthProblem in finance-controls-rules.ts.
import { LEDGER_ACCOUNTS } from "./finance-ledger-rules";

export type MonthEndCheck = {
  account: string;
  /** Whether a reconciliation exists dated on the month-end day. */
  found: boolean;
  difference: number;
  /** The book balance stored on that reconciliation. */
  book: number;
  /** The book balance computed from the ledger now. */
  ledgerBalance: number;
};

export function monthCloseChecksProblem(input: {
  canClose: boolean;
  pendingCount: number;
  checks: MonthEndCheck[];
}): string | null {
  if (!input.canClose) return "You do not have closing permission";
  if (input.pendingCount > 0) return "Resolve pending income, expenses and fee payments first";
  for (const account of LEDGER_ACCOUNTS) {
    const c = input.checks.find((x) => x.account === account);
    if (!c || !c.found || c.difference !== 0 || c.book !== c.ledgerBalance)
      return `Reconcile ${account} at month-end with zero difference first`;
  }
  return null;
}
