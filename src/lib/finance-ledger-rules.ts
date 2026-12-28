// Pure ledger and reconciliation rules for the server. No database here, so they are tested directly.
// The browser's balanceOfAccount and reconcile (finance-store.ts) follow the same maths.
import { isDateLocked } from "./finance-controls-rules";

export const LEDGER_ACCOUNTS = ["Cash", "Bank", "Other"] as const;
export type LedgerAccount = (typeof LEDGER_ACCOUNTS)[number];

export interface LedgerRow {
  account: string;
  day: string;
  direction: "in" | "out";
  amount: number;
}

/** Round to paisa, so repeated additions never drift by a fraction. */
export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Balance of one account on or before `upTo` (YYYY-MM-DD). Opening balance is passed in. */
export function ledgerBalance(
  rows: readonly LedgerRow[],
  account: string,
  upTo: string,
  opening = 0,
): number {
  return round2(
    rows
      .filter((r) => r.account === account && r.day <= upTo)
      .reduce((b, r) => b + (r.direction === "in" ? r.amount : -r.amount), opening),
  );
}

/** Difference between the statement (plus adjustments) and the book balance. Zero means matched. */
export const reconciliationDifference = (statement: number, adjustment: number, book: number) =>
  round2(statement + adjustment - book);

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Why a reconciliation cannot be saved (null when it can). */
export function reconciliationProblem(
  input: {
    account: string;
    day: string;
    statement: number;
    adjustment: number;
    note: string;
  },
  today: string,
  latestClosedMonth: string | null,
): string | null {
  if (!(LEDGER_ACCOUNTS as readonly string[]).includes(input.account)) return "Choose an account";
  if (!DAY_RE.test(input.day) || input.day > today) return "Choose a valid date, not in the future";
  if (isDateLocked(input.day, latestClosedMonth)) return "This accounting period is closed";
  if (!Number.isFinite(input.statement) || input.statement < 0)
    return "Enter a valid statement balance";
  if (!Number.isFinite(input.adjustment)) return "Enter a valid adjustment";
  if (!input.note.trim()) return "Statement reference or cash-count note is required";
  return null;
}

/**
 * Why an entry cannot leave an account (null when it can). Money coming in is always allowed.
 * Money going out cannot take the account below zero.
 */
export function outflowProblem(
  account: string,
  direction: "in" | "out",
  amount: number,
  balance: number,
): string | null {
  if (!(amount > 0)) return "Amount must be more than 0";
  if (direction === "out" && balance < amount)
    return `Only ৳${balance.toLocaleString("en-IN")} is in ${account}`;
  return null;
}
