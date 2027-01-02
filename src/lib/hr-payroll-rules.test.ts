import { describe, expect, it } from "vitest";
import {
  accountProblem,
  leaveDaysOf,
  monthInputsProblem,
  nextSalaryProblem,
  ratingProblem,
  settingsProblem,
  settlementProblem,
} from "./hr-payroll-rules";

describe("salary change arithmetic", () => {
  it("allows a raise, a cut to zero, and refuses below zero", () => {
    expect(nextSalaryProblem(30000, 5000)).toBeNull();
    expect(nextSalaryProblem(30000, -30000)).toBeNull();
    expect(nextSalaryProblem(30000, -30001)).toBe("The new salary cannot be below 0.");
  });
  it("refuses a change above 10,000,000 taka", () => {
    expect(nextSalaryProblem(0, 10_000_000)).toBeNull();
    expect(nextSalaryProblem(0, 10_000_001)).toBe("The change is too large.");
  });
});

describe("leave days", () => {
  it("counts both ends: 2026-03-01 to 2026-03-03 is 3 days", () => {
    expect(leaveDaysOf("2026-03-01", "2026-03-03")).toEqual({ days: 3 });
    expect(leaveDaysOf("2026-03-01", "2026-03-01")).toEqual({ days: 1 });
  });
  it("refuses a last day before the first day and bad dates", () => {
    expect(leaveDaysOf("2026-03-05", "2026-03-01")).toEqual({
      problem: "The last day is before the first day.",
    });
    expect(leaveDaysOf("2026-3-1", "2026-03-01")).toEqual({ problem: "Pick valid dates." });
  });
});

describe("month amounts and payroll rules", () => {
  it("allows 120 hours of overtime a month, not 121", () => {
    expect(monthInputsProblem({ overtimeHours: 120 })).toBeNull();
    expect(monthInputsProblem({ overtimeHours: 121 })).toBe(
      "Overtime cannot be more than 120 hours a month",
    );
    expect(monthInputsProblem({ festival: -1 })).toBe("Amounts cannot be negative or too large");
  });
  it("keeps the tax and late rules in range", () => {
    const ait = { exemptPct: 33, maleThreshold: 350000, femaleThreshold: 400000, ratePct: 5 };
    expect(settingsProblem(ait, 150, 3)).toBeNull();
    expect(settingsProblem({ ...ait, ratePct: 51 }, 150, 3)).toBe("Percentages look wrong");
    expect(settingsProblem(ait, 150, 11)).toBe("Late rule must be between 1 and 10");
  });
  it("checks pay details, settlement amounts and the exit rating", () => {
    expect(accountProblem({ accountNo: "123456" }, "Bank Account")).toBeNull();
    expect(accountProblem({ accountNo: "12345" }, "Bank Account")).toBe(
      "Enter a valid account number",
    );
    expect(accountProblem({ basicPct: 101 }, "Cash")).toBe(
      "Basic must be a whole percentage from 0 to 100",
    );
    expect(settlementProblem(1000, 0)).toBeNull();
    expect(settlementProblem(-1, 0)).toBe("Enter valid amounts");
    expect(ratingProblem(5)).toBeNull();
    expect(ratingProblem(3.5)).toBe("Rating is 1 to 5.");
  });
});
