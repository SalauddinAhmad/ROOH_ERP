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

/** Largest single income or expense entry (৳), as the browser store has always allowed. */
export const MAX_ENTRY_AMOUNT = 100_000_000;

/** Why a new income, expense or transfer amount/date cannot be recorded (null when it can). */
export function entryProblem(
  input: { day: string; amount: number },
  today: string,
  latestClosedMonth: string | null,
): string | null {
  if (!DAY_RE.test(input.day) || input.day > today) return "Choose a valid date, not in the future";
  if (isDateLocked(input.day, latestClosedMonth)) return "This accounting period is closed";
  if (!Number.isFinite(input.amount) || !(input.amount > 0)) return "Amount must be more than 0";
  if (input.amount > MAX_ENTRY_AMOUNT) return "Amount is too large";
  return null;
}

/**
 * Why a Pending income or expense cannot be approved now (null when it can). `limitProblem` is the
 * approval-limit verdict for the approver. `balance` is the source account balance; it is checked
 * only for expenses, because only money going out can overdraw an account.
 */
export function decideEntryProblem(
  entry: {
    kind: "income" | "expense";
    status: string;
    byId: string;
    account: string;
    amount: number;
    day: string;
  },
  actorId: string,
  limitProblem: string | null,
  balance: number | null,
  latestClosedMonth: string | null,
): string | null {
  if (entry.status !== "Pending") return "Already decided";
  if (isDateLocked(entry.day, latestClosedMonth)) return "This accounting period is closed";
  if (entry.byId === actorId) return "You entered this — another person must approve it";
  if (limitProblem) return limitProblem;
  if (entry.kind === "expense" && balance !== null)
    return outflowProblem(entry.account, "out", entry.amount, balance);
  return null;
}

/** Why a transfer cannot be recorded now (null when it can). */
export function transferProblem(
  input: { from: string; to: string; day: string; amount: number },
  balanceFrom: number,
  today: string,
  latestClosedMonth: string | null,
): string | null {
  if (input.from === input.to) return "Choose two different accounts";
  const entry = entryProblem(input, today, latestClosedMonth);
  if (entry) return entry;
  return outflowProblem(input.from, "out", input.amount, balanceFrom);
}
