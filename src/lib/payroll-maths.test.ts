import { beforeEach, describe, expect, it } from "vitest";
import { freshStorage } from "./test-helpers";
import { aitOfPure, payslipTotals, DEFAULT_AIT } from "./payroll-maths";

beforeEach(() => void freshStorage());

const none = { unauthorised: 0, lateDays: 0, halfDay: 0, preJoinDays: 0, postExitDays: 0 };
const base = {
  gross: 30000,
  allowance: 2000,
  lunch: 300,
  loan: 1000,
  otherDeduction: 200,
  gender: "Male",
  overtimeHours: 10,
  otRate: 150,
  festival: 0,
  adjustmentAdd: 500,
  adjustmentDeduct: 100,
  arrears: 0,
  arrearsAit: 0,
  days: none,
};

describe("income tax on the server matches the browser store", () => {
  it("gives the same tax as payroll-store aitOf for the same salaries", async () => {
    const { aitOf } = await import("./payroll-store");
    for (const [gross, gender] of [
      [65000, "Male"],
      [65000, "Female"],
      [20000, "Male"],
      [500000, "Female"],
      [1234567, "Male"],
    ] as const) {
      expect(aitOfPure(gross, gender, DEFAULT_AIT)).toBe(aitOf(gross, gender));
    }
  });
  it("is 719 for 65,000 a month for a man, and 0 below the threshold", () => {
    expect(aitOfPure(65000, "Male")).toBe(719);
    expect(aitOfPure(20000, "Male")).toBe(0);
  });
});

describe("payslip totals", () => {
  it("adds earnings, takes deductions and nets the pay (hand-worked)", () => {
    const t = payslipTotals({ ...base, days: { ...none, unauthorised: 1 } });
    // overtime 10 × 150 = 1500; earnings 30000 + 2000 + 1500 + 500 = 34000
    expect(t.overtime).toBe(1500);
    expect(t.totalEarning).toBe(34000);
    // a day is 30000 ÷ 30 = 1000; one unauthorised day = 1000
    // deductions: absent 1000 + lunch 300 + other 200 + adjust 100 + loan 1000 + tax 0 = 2600
    expect(t.absentDeduction).toBe(1000);
    expect(t.ait).toBe(0);
    expect(t.totalDeduction).toBe(2600);
    expect(t.net).toBe(31400);
  });
  it("a half day costs half a day, and a late count costs whole days", () => {
    const t = payslipTotals({ ...base, days: { ...none, halfDay: 1, lateDays: 2 } });
    expect(t.halfDayDeduction).toBe(500);
    expect(t.lateDeduction).toBe(2000);
  });
  it("the net never goes below 0", () => {
    const t = payslipTotals({ ...base, gross: 1000, loan: 50000 });
    expect(t.net).toBe(0);
  });
  it("tax is taken from the gross, and arrears tax is added to deductions", () => {
    const t = payslipTotals({
      ...base,
      gross: 65000,
      gender: "Male",
      arrears: 2000,
      arrearsAit: 100,
      days: none,
      overtimeHours: 0,
      adjustmentAdd: 0,
      adjustmentDeduct: 0,
      allowance: 0,
      lunch: 0,
      loan: 0,
      otherDeduction: 0,
    });
    expect(t.ait).toBe(719);
    expect(t.totalDeduction).toBe(719 + 100);
    expect(t.totalEarning).toBe(67000);
  });
});
