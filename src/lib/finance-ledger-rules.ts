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

/** Why a petty cash advance cannot be given now (null when it can). */
export function pettyAssignProblem(
  input: { day: string; assigned: number },
  hasOpenAdvance: boolean,
  cashBalance: number,
  today: string,
  latestClosedMonth: string | null,
): string | null {
  const entry = entryProblem({ day: input.day, amount: input.assigned }, today, latestClosedMonth);
  if (entry) return entry;
  if (hasOpenAdvance) return "This person must settle the previous petty cash first";
  return outflowProblem("Cash", "out", input.assigned, cashBalance);
}

/**
 * Why a petty cash advance cannot be settled now (null when it can). Spending above the advance is
 * reimbursed from Cash, so it must be covered. Spending below it returns cash, which is always allowed.
 */
export function pettySettleProblem(
  spent: number,
  assigned: number,
  cashBalance: number,
  latestClosedMonth: string | null,
  today: string,
): string | null {
  if (isDateLocked(today, latestClosedMonth)) return "This accounting period is closed";
  const extra = round2(spent - assigned);
  if (extra > 0 && extra > cashBalance)
    return "Not enough cash in hand to reimburse the extra spending";
  return null;
}

/** Why a bill cannot be paid now (null when it can). Maker ≠ checker applies to paying a bill too. */
export function billPayProblem(
  bill: { status: string; byId: string; amount: number },
  actorId: string,
  account: string,
  balance: number,
): string | null {
  if (bill.status !== "Unpaid") return "Already paid";
  if (bill.byId === actorId) return "You entered this bill — another person must pay it";
  return outflowProblem(account, "out", bill.amount, balance);
}

export const KARZ_STEP_LIST = ["HR", "Manager", "Super Admin"] as const;
export type KarzStepName = (typeof KARZ_STEP_LIST)[number];

/** Why a Karz request cannot be recorded (null when it can). */
export function karzRequestProblem(
  input: { amount: number; months: number },
  hasOpenLoan: boolean,
): string | null {
  if (!Number.isFinite(input.amount) || input.amount < 1 || input.amount > 500000)
    return "Amount must be between ৳1 and ৳5,00,000";
  if (!Number.isInteger(input.months) || input.months < 1 || input.months > 36)
    return "Return period must be 1–36 months";
  if (hasOpenLoan) return "You already have an open Karz request or loan";
  return null;
}

/**
 * Only HR signs the HR step; the Chairman (super_admin) signs the Manager and Super Admin steps.
 * Nobody signs their own loan, HR does not sign a request it entered for somebody else, and one
 * person never signs two steps of the same loan.
 */
export function karzSignerProblem(input: {
  step: KarzStepName;
  role: string;
  requesterId: string;
  actorId: string;
  /** Who entered the request (the borrower, or somebody entering it for them). */
  enteredById?: string;
  alreadyDecided: boolean;
  earlierStepsApproved: boolean;
  /** True when this person has already signed a step of this loan. */
  signedAnotherStep?: boolean;
}): string | null {
  if (input.requesterId === input.actorId) return "You cannot approve your own request";
  const allowed = input.step === "HR" ? input.role === "hr_admin" : input.role === "super_admin";
  if (!allowed) return `You cannot sign the ${input.step} step`;
  if (input.step === "HR" && input.enteredById === input.actorId)
    return "You entered this request — another person must approve it";
  if (input.alreadyDecided) return "Already decided";
  if (input.signedAnotherStep)
    return "You already signed a step of this loan — another person must sign this one";
  if (!input.earlierStepsApproved) return "Earlier approvals are still pending";
  return null;
}

/** Why a loan cannot be paid out now (null when it can). Only the Chairman pays out, so no maker check here. */
export function karzDisburseProblem(
  input: { allApproved: boolean; alreadyPaid: boolean; amount: number; account: string },
  balance: number,
  today: string,
  latestClosedMonth: string | null,
): string | null {
  if (!input.allApproved) return "All three approvals are needed first";
  if (input.alreadyPaid) return "Already paid out";
  if (isDateLocked(today, latestClosedMonth)) return "This accounting period is closed";
  return outflowProblem(input.account, "out", input.amount, balance);
}

/** Why a repayment cannot be recorded now (null when it can). */
export function karzRepayProblem(
  input: { amount: number; paidOut: boolean; remaining: number },
  today: string,
  latestClosedMonth: string | null,
): string | null {
  if (!input.paidOut) return "Loan not paid out yet";
  if (isDateLocked(today, latestClosedMonth)) return "This accounting period is closed";
  if (!(input.amount > 0) || !Number.isFinite(input.amount)) return "Amount must be more than 0";
  if (round2(input.amount) > round2(input.remaining)) return "Amount is more than what remains";
  return null;
}

/** One approved movement as the cash book shows it. Every row comes from finance_ledger. */
export interface CashBookRow extends LedgerRow {
  sourceType: string;
  sourceId: string;
  head: string;
  postedBy: string;
  approvedBy: string | null;
}

/** Opening, cash in, cash out and closing of one account for a date range (inclusive). */
export function monthRollup(rows: readonly LedgerRow[], account: string, from: string, to: string) {
  const mine = rows.filter((r) => r.account === account);
  const signed = (r: LedgerRow) => (r.direction === "in" ? r.amount : -r.amount);
  const opening = round2(mine.filter((r) => r.day < from).reduce((b, r) => b + signed(r), 0));
  const inMonth = mine.filter((r) => r.day >= from && r.day <= to);
  const inAmt = round2(
    inMonth.filter((r) => r.direction === "in").reduce((b, r) => b + r.amount, 0),
  );
  const outAmt = round2(
    inMonth.filter((r) => r.direction === "out").reduce((b, r) => b + r.amount, 0),
  );
  return { account, opening, inAmt, outAmt, closing: round2(opening + inAmt - outAmt) };
}

/** The label a cash book row shows in its Source column, from the ledger's source type. */
export function cashSourceLabel(sourceType: string, direction: "in" | "out"): string {
  switch (sourceType) {
    case "fee":
      return "Fees";
    case "entry":
      return direction === "in" ? "Income" : "Expense";
    case "transfer":
      return "Transfer";
    case "petty":
    case "petty_settle":
      return "Petty cash";
    case "bill":
      return "Purchase bill";
    case "karz":
    case "karz_repay":
      return "Karz";
    case "opening":
      return "Opening balance";
    default:
      return sourceType;
  }
}

export interface FeeLinePoint {
  typeName: string | null;
  amount: number;
}

/**
 * Receipts and payments by head for the Summary report. Fee lines come from the approved receipt
 * lines; everything else comes from finance_ledger. Transfers and the opening balance are not
 * income or expense, so they are left out, as the browser summary always did.
 */
export function summaryByHead(fees: readonly FeeLinePoint[], rows: readonly CashBookRow[]) {
  const receipts = new Map<string, number>(),
    payments = new Map<string, number>();
  const add = (m: Map<string, number>, k: string, v: number) =>
    m.set(k, round2((m.get(k) ?? 0) + v));
  for (const f of fees) add(receipts, f.typeName || "Student fees", f.amount);
  const carried = ["Purchase bill", "Petty cash", "Karz"];
  for (const r of rows) {
    if (r.sourceType === "entry") {
      if (r.direction === "in") add(receipts, r.head, r.amount);
      else add(payments, r.head, r.amount);
      continue;
    }
    const label = cashSourceLabel(r.sourceType, r.direction);
    if (!carried.includes(label)) continue;
    if (r.direction === "out") add(payments, label, r.amount);
    else add(receipts, `${label} (returned)`, r.amount);
  }
  const total = (m: Map<string, number>) => round2([...m.values()].reduce((a, b) => a + b, 0));
  return { receipts, payments, totalReceipts: total(receipts), totalPayments: total(payments) };
}
