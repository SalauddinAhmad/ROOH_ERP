// Pure finance-control rules for the server. No database here, so they are tested directly.
// The same rules as the browser's approvalCheck and setFinanceLimit (hr-store.ts), applied to the
// limit the server holds. Keep the two in step until the browser copy is removed.
import type { Permission } from "./hr-store";

/** Starting limit (৳) when the school has not set one yet. Matches the browser default. */
export const DEFAULT_APPROVAL_LIMIT = 25000;

/** The largest value the finance_settings column can hold (numeric(14,2), whole taka here). */
export const APPROVAL_LIMIT_MAX = 999_999_999_999;

/** A limit is a whole number of taka, zero or more, within the column's range. */
export function approvalLimitProblem(input: unknown): string | null {
  if (typeof input !== "number" || !Number.isFinite(input)) return "Enter a valid amount";
  if (!Number.isInteger(input)) return "Enter whole taka only";
  if (input < 0) return "The limit cannot be negative";
  if (input > APPROVAL_LIMIT_MAX) return "The limit is too large";
  return null;
}

const MONTH_RE = /^[0-9]{4}-(0[1-9]|1[0-2])$/;

/** The last calendar day of a YYYY-MM month, as YYYY-MM-DD. */
export function monthEnd(month: string): string | null {
  if (!MONTH_RE.test(month)) return null;
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

/**
 * A date is locked when its month is on or before the latest closed month. Closing is always
 * in order, so the latest closed month covers every earlier one.
 */
export function isDateLocked(date: string, latestClosedMonth: string | null): boolean {
  return latestClosedMonth !== null && date.slice(0, 7) <= latestClosedMonth;
}

/**
 * Whether a month may be closed today. It must be a valid month that has fully ended, and no later
 * month may already be closed (closes go in order, never back-dated).
 */
export function closeMonthProblem(
  month: string,
  today: string,
  latestClosedMonth: string | null,
): string | null {
  const end = monthEnd(month);
  if (!end) return "Enter a valid month (YYYY-MM)";
  if (end >= today) return "Only a completed month can be closed";
  if (latestClosedMonth !== null && month <= latestClosedMonth)
    return "This period is already closed";
  return null;
}

/**
 * Whether a person may approve a payment of `amount`. Accountants never approve. Anyone else needs
 * finance.approve. Super Admin has no limit; others are capped at the school's limit.
 */
export function approvalProblem(
  actor: { role: string; perms: readonly Permission[] },
  amount: number,
  limit: number,
): string | null {
  if (actor.role === "accountant" || !actor.perms.includes("finance.approve"))
    return "You do not have approval permission";
  if (actor.role !== "super_admin" && amount > limit)
    return `Above your approval limit (৳${limit.toLocaleString("en-IN")}) — Chairman must approve`;
  return null;
}
