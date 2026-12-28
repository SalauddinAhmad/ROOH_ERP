import { describe, expect, it } from "vitest";
import {
  APPROVAL_LIMIT_MAX,
  approvalLimitProblem,
  approvalProblem,
  closeMonthProblem,
  DEFAULT_APPROVAL_LIMIT,
  isDateLocked,
  monthEnd,
} from "./finance-controls-rules";
import type { Permission } from "./hr-store";

const APPROVE: Permission[] = ["finance.approve"];
const NONE: Permission[] = [];

describe("approvalLimitProblem", () => {
  it("starts at ৳25,000", () => {
    expect(DEFAULT_APPROVAL_LIMIT).toBe(25000);
  });

  it("accepts whole taka, including zero", () => {
    expect(approvalLimitProblem(0)).toBeNull();
    expect(approvalLimitProblem(25000)).toBeNull();
    expect(approvalLimitProblem(APPROVAL_LIMIT_MAX)).toBeNull();
  });

  it("refuses negative, fractional, too large and non-numbers", () => {
    expect(approvalLimitProblem(-1)).toBe("The limit cannot be negative");
    expect(approvalLimitProblem(2500.5)).toBe("Enter whole taka only");
    expect(approvalLimitProblem(APPROVAL_LIMIT_MAX + 1)).toBe("The limit is too large");
    expect(approvalLimitProblem(Number.NaN)).toBe("Enter a valid amount");
    expect(approvalLimitProblem("25000")).toBe("Enter a valid amount");
    expect(approvalLimitProblem(undefined)).toBe("Enter a valid amount");
  });
});

describe("approvalProblem", () => {
  it("lets a head accountant approve up to the limit", () => {
    const actor = { role: "head_accountant", perms: APPROVE };
    expect(approvalProblem(actor, 25000, 25000)).toBeNull();
    expect(approvalProblem(actor, 1, 25000)).toBeNull();
  });

  it("sends anything above the limit to the Chairman", () => {
    const actor = { role: "head_accountant", perms: APPROVE };
    expect(approvalProblem(actor, 25001, 25000)).toBe(
      "Above your approval limit (৳25,000) — Chairman must approve",
    );
  });

  it("never lets an accountant approve, whatever the amount", () => {
    const actor = { role: "accountant", perms: APPROVE };
    expect(approvalProblem(actor, 1, 25000)).toBe("You do not have approval permission");
  });

  it("refuses anyone without finance.approve", () => {
    const actor = { role: "head_accountant", perms: NONE };
    expect(approvalProblem(actor, 100, 25000)).toBe("You do not have approval permission");
  });

  it("gives Super Admin no limit", () => {
    const actor = { role: "super_admin", perms: APPROVE };
    expect(approvalProblem(actor, 5_000_000, 25000)).toBeNull();
  });
});

describe("closed periods", () => {
  it("gives the last day of a month, including leap February", () => {
    expect(monthEnd("2026-02")).toBe("2026-02-28");
    expect(monthEnd("2028-02")).toBe("2028-02-29");
    expect(monthEnd("2026-12")).toBe("2026-12-31");
    expect(monthEnd("2026-13")).toBeNull();
    expect(monthEnd("26-01")).toBeNull();
  });

  it("locks every date on or before the latest closed month", () => {
    expect(isDateLocked("2026-03-31", "2026-03")).toBe(true);
    expect(isDateLocked("2026-02-14", "2026-03")).toBe(true);
    expect(isDateLocked("2026-04-01", "2026-03")).toBe(false);
    expect(isDateLocked("2026-01-05", null)).toBe(false);
  });

  it("allows closing only a fully ended month, in order", () => {
    // Today is 28 Dec 2026, so November is complete and December is not.
    expect(closeMonthProblem("2026-11", "2026-12-28", null)).toBeNull();
    expect(closeMonthProblem("2026-12", "2026-12-28", null)).toBe(
      "Only a completed month can be closed",
    );
    expect(closeMonthProblem("2026-10", "2026-12-28", "2026-10")).toBe(
      "This period is already closed",
    );
    expect(closeMonthProblem("2026-09", "2026-12-28", "2026-10")).toBe(
      "This period is already closed",
    );
    expect(closeMonthProblem("2026-11", "2026-12-28", "2026-10")).toBeNull();
    expect(closeMonthProblem("2026-7", "2026-12-28", null)).toBe("Enter a valid month (YYYY-MM)");
  });
});
