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
