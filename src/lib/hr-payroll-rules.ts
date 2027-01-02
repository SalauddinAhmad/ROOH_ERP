// Pure rules for HR and payroll on the server (Batch 1). Each returns a message to show, or null.
// The database checks in schema.ts repeat the important ones, so a bad write fails even if this
// file is bypassed. Maker and checker must always be different people.

export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A salary cannot go below 0 and the increment is a plain taka amount (can be negative for a cut). */
export function nextSalaryProblem(previous: number, increment: number): string | null {
  if (!Number.isFinite(previous) || !Number.isFinite(increment)) return "Enter a valid amount.";
  if (previous < 0) return "The current salary is invalid.";
  if (previous + increment < 0) return "The new salary cannot be below 0.";
  if (Math.abs(increment) > 10_000_000) return "The change is too large.";
  return null;
}

/** Inclusive number of days between two YYYY-MM-DD dates, or a problem. */
export function leaveDaysOf(from: string, to: string): { days: number } | { problem: string } {
  if (!DAY_RE.test(from) || !DAY_RE.test(to)) return { problem: "Pick valid dates." };
  const a = Date.parse(from);
  const b = Date.parse(to);
  if (Number.isNaN(a) || Number.isNaN(b)) return { problem: "Pick valid dates." };
  if (b < a) return { problem: "The last day is before the first day." };
  return { days: Math.round((b - a) / 86_400_000) + 1 };
}

export const MAX_OVERTIME_HOURS = 120;
export const LETTER_KINDS: readonly string[] = [
  "Show cause",
  "Appointment",
  "Confirmation",
  "Warning",
  "Terminate",
  "NOC General",
  "NOC Medical Purpose",
  "NOC Abroad",
  "Experience Certificate",
];

const amount = (n: number) => Number.isFinite(n) && n >= 0 && n <= 10_000_000;

/** Overtime is at most 120 hours a month; no amount is negative. */
export function monthInputsProblem(input: {
  overtimeHours?: number | undefined;
  festival?: number | undefined;
  adjustment?: { add: number; deduct: number; note: string } | undefined;
}): string | null {
  const h = input.overtimeHours;
  if (h !== undefined && !(Number.isFinite(h) && h >= 0))
    return "Overtime hours cannot be negative";
  if (h !== undefined && h > MAX_OVERTIME_HOURS)
    return "Overtime cannot be more than 120 hours a month";
  const money = [input.festival ?? 0, input.adjustment?.add ?? 0, input.adjustment?.deduct ?? 0];
  return money.every(amount) ? null : "Amounts cannot be negative or too large";
}

export function settingsProblem(
  ait: { exemptPct: number; maleThreshold: number; femaleThreshold: number; ratePct: number },
  otRate: number,
  lateRule: number,
): string | null {
  if (!amount(ait.exemptPct) || !amount(ait.ratePct) || ait.exemptPct > 100 || ait.ratePct > 50)
    return "Percentages look wrong";
  if (![ait.maleThreshold, ait.femaleThreshold, otRate].every(amount))
    return "Amounts cannot be negative or too large";
  return Number.isInteger(lateRule) && lateRule >= 1 && lateRule <= 10
    ? null
    : "Late rule must be between 1 and 10";
}

/** Checks only what is being changed in the pay details. */
export function accountProblem(
  edit: {
    basicPct?: number;
    allowance?: number;
    lunch?: number;
    loan?: number;
    otherDeduction?: number;
    accountNo?: string;
  },
  payType: string,
): string | null {
  const pct = edit.basicPct;
  if (pct !== undefined && !(Number.isInteger(pct) && pct >= 0 && pct <= 100))
    return "Basic must be a whole percentage from 0 to 100";
  const money = [edit.allowance, edit.lunch, edit.loan, edit.otherDeduction];
  if (!money.every((n) => n === undefined || amount(n)))
    return "Amounts cannot be negative or too large";
  if (edit.accountNo && payType === "Bank Account" && !/^[0-9-]{6,24}$/.test(edit.accountNo))
    return "Enter a valid account number";
  return null;
}

export function settlementProblem(payable: number, deduction: number): string | null {
  return amount(payable) && amount(deduction) ? null : "Enter valid amounts";
}

export function ratingProblem(rating: number): string | null {
  return Number.isInteger(rating) && rating >= 1 && rating <= 5 ? null : "Rating is 1 to 5.";
}
