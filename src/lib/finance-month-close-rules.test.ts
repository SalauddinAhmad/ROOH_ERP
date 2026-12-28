import { describe, expect, it } from "vitest";
import { monthCloseChecksProblem, type MonthEndCheck } from "./finance-month-close-rules";

const clean: MonthEndCheck[] = [
  { account: "Cash", found: true, difference: 0, book: 1500, ledgerBalance: 1500 },
  { account: "Bank", found: true, difference: 0, book: 20000, ledgerBalance: 20000 },
  { account: "Other", found: true, difference: 0, book: 0, ledgerBalance: 0 },
];

const base = { canClose: true, pendingCount: 0, checks: clean };

describe("monthCloseChecksProblem", () => {
  it("passes when nothing is pending and all three accounts reconcile to zero at month end", () => {
    expect(monthCloseChecksProblem(base)).toBeNull();
  });

  it("refuses a caller without finance.close", () => {
    expect(monthCloseChecksProblem({ ...base, canClose: false })).toBe(
      "You do not have closing permission",
    );
  });

  it("refuses while any income, expense or fee receipt is still Pending", () => {
    expect(monthCloseChecksProblem({ ...base, pendingCount: 2 })).toBe(
      "Resolve pending income, expenses and fee payments first",
    );
  });

  it("refuses when an account has no month-end reconciliation", () => {
    const checks = clean.map((c) => (c.account === "Bank" ? { ...c, found: false } : c));
    expect(monthCloseChecksProblem({ ...base, checks })).toBe(
      "Reconcile Bank at month-end with zero difference first",
    );
  });

  it("refuses a non-zero difference", () => {
    const checks = clean.map((c) => (c.account === "Cash" ? { ...c, difference: 50 } : c));
    expect(monthCloseChecksProblem({ ...base, checks })).toBe(
      "Reconcile Cash at month-end with zero difference first",
    );
  });

  it("refuses when the book balance has moved since the reconciliation", () => {
    const checks = clean.map((c) => (c.account === "Other" ? { ...c, ledgerBalance: 300 } : c));
    expect(monthCloseChecksProblem({ ...base, checks })).toBe(
      "Reconcile Other at month-end with zero difference first",
    );
  });
});
