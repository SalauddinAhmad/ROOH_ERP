import { beforeEach, describe, expect, it } from "vitest";
import { freshStorage } from "./test-helpers";

beforeEach(() => void freshStorage());

describe("income tax", () => {
  it("is 719 a month on a gross salary of 65,000 for a man", async () => {
    const { aitOf } = await import("./payroll-store");
    expect(aitOf(65000, "Male")).toBe(719);
  });
});

describe("resignation", () => {
  it("is decided once by another person, then cleared, then settled once", async () => {
    const { payroll, getPayroll, CLEARANCE_DEPTS } = await import("./payroll-store");
    payroll.requestResign({
      empId: "EMP-T9",
      lastDay: "2026-12-31",
      reason: "Moving away",
      approverId: "EMP-000",
    });
    const { id } = getPayroll().resigns.find((r) => r.empId === "EMP-T9")!;
    expect(payroll.settle(id, 1000, 0, "")).toMatch(/approved first/);
    expect(payroll.decideResign(id, "Approved", "EMP-T9")).toMatch(/your own/);
    expect(payroll.decideResign(id, "Approved", "EMP-000")).toBeNull();
    expect(payroll.decideResign(id, "Rejected", "EMP-000")).toMatch(/Already decided/);
    expect(payroll.settle(id, 1000, 0, "")).toMatch(/clearance/);
    for (const dept of CLEARANCE_DEPTS) payroll.setClearance(id, dept, true);
    expect(payroll.settle(id, 1000, 0, "")).toBeNull();
    expect(payroll.settle(id, 2000, 0, "")).toMatch(/already saved/);
    expect(getPayroll().resigns.find((r) => r.id === id)!.settlement?.payable).toBe(1000);
  });
});
