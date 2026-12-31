import { describe, expect, it } from "vitest";
import {
  decisionProblem,
  leaveDaysOf,
  nextSalaryProblem,
  overtimeProblem,
  ratingProblem,
  timeProblem,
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

describe("maker and checker", () => {
  it("lets another person decide a pending item", () => {
    expect(decisionProblem("EMP-002", "EMP-014", "Pending")).toBeNull();
  });
  it("refuses the maker and a decided item", () => {
    expect(decisionProblem("EMP-014", "EMP-014", "Pending")).toBe(
      "You cannot approve your own request.",
    );
    expect(decisionProblem("EMP-002", "EMP-014", "Approved")).toBe("This is already decided.");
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

describe("attendance and other inputs", () => {
  it("checks HH:MM and that check-out is not before check-in", () => {
    expect(timeProblem("08:05", "16:00")).toBeNull();
    expect(timeProblem("8:05", null)).toBe("Use the time as HH:MM.");
    expect(timeProblem("16:00", "08:00")).toBe("Check-out is before check-in.");
  });
  it("bounds overtime hours and the exit rating", () => {
    expect(overtimeProblem(300)).toBeNull();
    expect(overtimeProblem(301)).toBe("Overtime is 0 to 300 hours.");
    expect(ratingProblem(5)).toBeNull();
    expect(ratingProblem(0)).toBe("Rating is 1 to 5.");
    expect(ratingProblem(3.5)).toBe("Rating is 1 to 5.");
  });
});
