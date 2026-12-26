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

describe("salary increment", () => {
  async function setup() {
    const { hr, getHR, getEmployee } = await import("./hr-store");
    const { payroll, getPayroll, profileOf } = await import("./payroll-store");
    const base = getHR().employees[0]!;
    hr.upsertEmployee({ ...base, id: "EMP-T1", role: "teacher" });
    hr.upsertEmployee({ ...base, id: "EMP-H1", role: "hr_admin" });
    hr.upsertEmployee({ ...base, id: "EMP-H2", role: "hr_admin" });
    const gross = (id: string) => profileOf(getEmployee(id)!).gross;
    /** Creates an increment of 1,500.50 as EMP-H1 and returns its ID. */
    const create = (empId: string) => {
      expect(payroll.addIncrement(empId, gross(empId), 1500.5, "2026-12", "EMP-H1")).toBeNull();
      return getPayroll().increments[0]!.id;
    };
    return { payroll, getPayroll, gross, create };
  }

  it("is approved once, by someone other than the maker", async () => {
    const { payroll, getPayroll, gross, create } = await setup();
    const before = gross("EMP-T1");
    const id = create("EMP-T1");
    expect(payroll.decideIncrement(id, "Approved", "EMP-H1")).toMatch(/Another person/);
    expect(payroll.decideIncrement(id, "Approved", "EMP-T1")).toMatch(/permission/);
    expect(gross("EMP-T1")).toBe(before);
    expect(payroll.decideIncrement(id, "Approved", "EMP-H2")).toBeNull();
    expect(gross("EMP-T1")).toBe(before + 1500.5);
    expect(getPayroll().increments[0]!.decidedBy).toBe("EMP-H2");
    expect(payroll.decideIncrement(id, "Rejected", "EMP-H2")).toMatch(/already decided/);
  });
  it("is never decided by the person whose salary it is", async () => {
    const { payroll, create } = await setup();
    expect(payroll.decideIncrement(create("EMP-H2"), "Approved", "EMP-H2")).toMatch(/your own/);
  });
  it("cannot be made without permission or with an empty amount", async () => {
    const { payroll } = await setup();
    const add = (amount: number, by: string) =>
      payroll.addIncrement("EMP-T1", 32000, amount, "2026-12", by);
    expect(add(500, "EMP-T1")).toMatch(/permission/);
    expect(add(0, "EMP-H1")).toMatch(/valid/);
    expect(add(-32000, "EMP-H1")).toMatch(/valid/);
  });
});

describe("payslip in the joining month", () => {
  it("does not pay the days before the joining date", async () => {
    const { getHR } = await import("./hr-store");
    const { payslipOf, profileOf } = await import("./payroll-store");
    const e = { ...getHR().employees[0]!, id: "EMP-T2", joined: "2026-12-16" };
    const { gross } = profileOf(e);
    expect(payslipOf(e, "2026-12").joinDeduction).toBe(15 * Math.round(gross / 30));
  });
});
