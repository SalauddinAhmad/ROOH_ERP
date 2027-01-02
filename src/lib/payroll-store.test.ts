import { beforeEach, describe, expect, it, vi } from "vitest";
import { freshStorage } from "./test-helpers";
import { seedStaff, staffFixture } from "./test-fixtures";

beforeEach(() => void freshStorage());

describe("income tax", () => {
  it("is 719 a month on a gross salary of 65,000 for a man", async () => {
    const { aitOf } = await import("./payroll-store");
    expect(aitOf(65000, "Male")).toBe(719);
  });
});

describe("resignation", () => {
  it("is decided once by another person, then cleared, then settled once", async () => {
    await seedStaff([
      staffFixture("EMP-000", "super_admin"),
      staffFixture("EMP-002", "hr_admin"),
      staffFixture("EMP-014", "teacher"),
      staffFixture("EMP-T9", "teacher"),
    ]);
    const { payroll, getPayroll, CLEARANCE_DEPTS } = await import("./payroll-store");
    payroll.requestResign({
      empId: "EMP-T9",
      lastDay: "2026-12-31",
      reason: "Moving away",
      approverId: "EMP-000",
    });
    const { id } = getPayroll().resigns.find((r) => r.empId === "EMP-T9")!;
    expect(payroll.settle(id, 1000, 0, "", "EMP-002")).toMatch(/approved first/);
    expect(payroll.decideResign(id, "Approved", "EMP-T9")).toMatch(/your own/);
    expect(payroll.decideResign(id, "Approved", "EMP-000")).toBeNull();
    expect(payroll.decideResign(id, "Rejected", "EMP-000")).toMatch(/Already decided/);
    expect(payroll.settle(id, 1000, 0, "", "EMP-002")).toMatch(/clearance/);
    for (const dept of CLEARANCE_DEPTS) payroll.setClearance(id, dept, true);
    expect(payroll.settle(id, 1000, 0, "", "EMP-014")).toMatch(/permission/);
    expect(payroll.settle(id, 1000, 0, "", "EMP-002")).toBeNull();
    expect(payroll.settle(id, 2000, 0, "", "EMP-002")).toMatch(/already saved/);
    expect(getPayroll().resigns.find((r) => r.id === id)!.settlement?.payable).toBe(1000);
  });
});

/** Records that were already saved before the test. Call it before `setup()`. */
const savedBefore = async (data: object) => {
  const { hydratePayroll, emptyPayroll } = await import("./payroll-store");
  hydratePayroll({ ...emptyPayroll(), ...data });
};

const resignation = { empId: "EMP-T1", reason: "Moving away", approverId: "EMP-H2" };

/**
 * EMP-T1 joined in 2020 and has no salary yet; EMP-H1 and EMP-H2 work in HR. The tests use months in
 * 2024, where the demo data has no attendance.
 */
async function setup() {
  const { hr, getHR, getEmployee } = await import("./hr-store");
  const store = await import("./payroll-store");
  const { payroll, getPayroll, grossOf, payslipOf } = store;
  const base = staffFixture("EMP-T1", "teacher", {
    joined: "2020-01-01",
    workingHours: "08:00-16:00",
  });
  // EMP-000 is the Managing Director (Super Admin); EMP-002 has HR payroll access; EMP-014 has none.
  await seedStaff([
    staffFixture("EMP-000", "super_admin"),
    staffFixture("EMP-002", "hr_admin"),
    staffFixture("EMP-014", "teacher"),
  ]);
  hr.upsertEmployee({ ...base, id: "EMP-T1", role: "teacher" });
  hr.upsertEmployee({ ...base, id: "EMP-H1", role: "hr_admin" });
  hr.upsertEmployee({ ...base, id: "EMP-H2", role: "hr_admin" });
  /** Writes a change as EMP-H1 and returns its ID. */
  const write = (amount: number, month: string, empId = "EMP-T1") => {
    expect(payroll.addIncrement(empId, amount, month, "EMP-H1")).toBeNull();
    return getPayroll().increments[0]!.id;
  };
  return {
    ...store,
    hr,
    getHR,
    base,
    write,
    /** Writes a change as EMP-H1 and approves it as EMP-H2. */
    change: (amount: number, month: string, empId?: string) =>
      expect(payroll.decideIncrement(write(amount, month, empId), "Approved", "EMP-H2")).toBeNull(),
    /** Sends the salary sheet as EMP-H1 and approves it as the Managing Director. */
    submit: (month: string) => {
      expect(payroll.submitRun(month, "EMP-H1")).toBeNull();
      expect(payroll.approveRun(month, "EMP-000")).toBeNull();
    },
    gross: (month: string) => grossOf(getEmployee("EMP-T1")!, month),
    slip: (month: string, empId = "EMP-T1") => payslipOf(getEmployee(empId)!, month),
    paidRow: (month: string, empId = "EMP-T1") =>
      getPayroll().runs[month]!.rows.find((r) => r.empId === empId)!,
    newest: () => getPayroll().increments[0]!,
    /** EMP-T1 leaves: writes the resignation, approves it as EMP-H2 and returns its ID. */
    leave: (lastDay: string) => {
      expect(payroll.requestResign({ ...resignation, lastDay })).toBeNull();
      const { id } = getPayroll().resigns[0]!;
      expect(payroll.decideResign(id, "Approved", "EMP-H2")).toBeNull();
      return id;
    },
    /** What the salary sheets leave for the settlement of the newest resignation. */
    finalPay: () => store.finalPayOf(getPayroll().resigns[0]!)!,
    /** Gives every clearance and saves the settlement. */
    settle: (id: string, payable: number, deduction: number) => {
      for (const dept of store.CLEARANCE_DEPTS) payroll.setClearance(id, dept, true);
      expect(payroll.settle(id, payable, deduction, "", "EMP-H1")).toBeNull();
    },
    onSheet: (month: string) => store.salarySheet(month).some((r) => r.empId === "EMP-T1"),
  };
}

describe("who may change a salary", () => {
  it("needs a second person, once", async () => {
    const { payroll, write, gross, newest } = await setup();
    const id = write(32000, "2024-01");
    expect(payroll.decideIncrement(id, "Approved", "EMP-H1")).toMatch(/Another person/);
    expect(payroll.decideIncrement(id, "Approved", "EMP-T1")).toMatch(/permission/);
    expect(gross("2024-01")).toBe(0);
    expect(payroll.decideIncrement(id, "Approved", "EMP-H2")).toBeNull();
    expect(gross("2024-01")).toBe(32000);
    expect(newest()).toMatchObject({ createdBy: "EMP-H1", decidedBy: "EMP-H2" });
    expect(payroll.decideIncrement(id, "Rejected", "EMP-H2")).toMatch(/already decided/);
  });
  it("is never the person whose salary it is", async () => {
    const { payroll, write } = await setup();
    const id = write(50000, "2024-01", "EMP-H2");
    expect(payroll.decideIncrement(id, "Approved", "EMP-H2")).toMatch(/your own/);
    expect(payroll.decideIncrement(id, "Approved", "EMP-000")).toBeNull();
  });
  it("can be a Senior Head Accountant, but not an accountant", async () => {
    const { payroll, hr, base, write, gross } = await setup();
    hr.upsertEmployee({ ...base, id: "EMP-A1", role: "accountant" });
    hr.upsertEmployee({ ...base, id: "EMP-A2", role: "head_accountant" });
    const id = write(32000, "2024-03");
    expect(payroll.decideIncrement(id, "Approved", "EMP-A1")).toMatch(/permission/);
    expect(payroll.decideIncrement(id, "Approved", "EMP-A2")).toBeNull();
    expect(gross("2024-03")).toBe(32000);
  });
  it("changes nothing when it is rejected", async () => {
    const { payroll, change, write, gross } = await setup();
    change(32000, "2024-01");
    expect(payroll.decideIncrement(write(2000, "2024-03"), "Rejected", "EMP-H2")).toBeNull();
    expect(gross("2024-03")).toBe(32000);
  });
  it("needs permission, a real amount, a month and a known employee", async () => {
    const { payroll, change } = await setup();
    change(32000, "2024-01");
    const add = (amount: number, month: string, empId = "EMP-T1", byId = "EMP-H1") =>
      payroll.addIncrement(empId, amount, month, byId);
    expect(add(500, "2024-03", "EMP-T1", "EMP-T1")).toMatch(/permission/);
    expect(add(0, "2024-03")).toMatch(/valid amount/);
    expect(add(NaN, "2024-03")).toMatch(/valid amount/);
    expect(add(-32000, "2024-03")).toMatch(/valid amount/);
    expect(add(500, "")).toMatch(/Choose the month/);
    expect(add(500, "2024-13")).toMatch(/Choose the month/);
    expect(add(500, "2024-03", "EMP-X")).toMatch(/not in the staff list/);
  });
  it("lets only one change of an employee wait at a time", async () => {
    const { payroll, write } = await setup();
    write(32000, "2024-01");
    expect(payroll.addIncrement("EMP-T1", 40000, "2024-01", "EMP-H2")).toMatch(/already waiting/);
  });
  it("cannot be passed by through the pay details", async () => {
    const { payroll, change, gross, slip } = await setup();
    change(32000, "2024-01");
    const edit = { allowance: 1500, gross: 90000 };
    expect(payroll.saveProfile("EMP-T1", edit, "EMP-T1")).toMatch(/permission/);
    expect(payroll.saveProfile("EMP-T1", edit, "EMP-H1")).toBeNull();
    expect(gross("2024-01")).toBe(32000);
    expect(gross("2023-12")).toBe(0);
    expect(slip("2024-01").totalEarning).toBe(33500);
  });
  it("does not approve an old entry without a known maker or with another starting salary", async () => {
    const waiting = { increment: 2000, next: 34000, month: "2024-03", status: "Pending" };
    await savedBefore({
      increments: [
        { ...waiting, id: "IC-1", empId: "EMP-T1", previous: 32000, createdBy: "EMP-H1" },
        { ...waiting, id: "IC-2", empId: "EMP-H1", previous: 0 },
      ],
    });
    const { payroll } = await setup();
    expect(payroll.decideIncrement("IC-1", "Approved", "EMP-H2")).toMatch(/out of date/);
    expect(payroll.decideIncrement("IC-2", "Approved", "EMP-H2")).toMatch(/out of date/);
    expect(payroll.decideIncrement("IC-1", "Rejected", "EMP-H2")).toBeNull();
  });
});

describe("when a new salary starts", () => {
  it("starts in the written month and not before", async () => {
    const { change, slip } = await setup();
    change(32000, "2024-01");
    change(1500.5, "2024-03");
    const months = ["2023-12", "2024-01", "2024-02", "2024-03", "2024-04"];
    expect(months.map((m) => slip(m).gross)).toEqual([0, 32000, 32000, 33500.5, 33500.5]);
  });
  it("cannot start before the joining month or before a change that is already approved", async () => {
    const { payroll, change } = await setup();
    const add = (month: string) => payroll.addIncrement("EMP-T1", 500, month, "EMP-H1");
    expect(add("2019-12")).toMatch(/joining month/);
    change(32000, "2024-03");
    expect(add("2024-02")).toMatch(/already changes in Mar 2024/);
    expect(add("2024-03")).toBeNull();
  });
  it("can be lower only after the last submitted month", async () => {
    const { payroll, change, write, submit, gross } = await setup();
    change(32000, "2024-01");
    const id = write(-2000, "2024-03");
    submit("2024-03");
    expect(payroll.decideIncrement(id, "Approved", "EMP-H2")).toMatch(
      /Mar 2024 is already submitted/,
    );
    expect(payroll.decideIncrement(id, "Rejected", "EMP-H2")).toBeNull();
    expect(payroll.addIncrement("EMP-T1", -2000, "2024-02", "EMP-H1")).toMatch(/only start after/);
    change(-2000, "2024-04");
    expect([gross("2024-03"), gross("2024-04")]).toEqual([32000, 30000]);
  });
  it("is not counted twice for an increment approved by the old rule", async () => {
    const old = { id: "IC-1", empId: "EMP-T1", previous: 32000, increment: 2000, next: 34000 };
    await savedBefore({
      increments: [{ ...old, month: "2024-03", status: "Approved", decidedBy: "EMP-H2" }],
      profiles: { "EMP-T1": { gross: 34000, basicPct: 60 } },
    });
    const { change, gross } = await setup();
    expect([gross("2024-02"), gross("2024-03")]).toEqual([34000, 34000]);
    change(1000, "2024-05");
    expect([gross("2024-04"), gross("2024-05")]).toEqual([34000, 35000]);
  });
});

describe("arrears of a month that is already submitted", () => {
  it("are paid once, with the next salary", async () => {
    const { payroll, change, write, submit, slip, paidRow, newest } = await setup();
    change(32000, "2024-01");
    const id = write(2000, "2024-03");
    submit("2024-03");
    expect(payroll.decideIncrement(id, "Approved", "EMP-H2")).toBeNull();
    expect(paidRow("2024-03").gross).toBe(32000);
    expect(newest().arrears).toEqual([{ month: "2024-03", pay: 2000, tax: 0 }]);
    expect(slip("2024-02").arrears).toBe(0);
    expect(slip("2024-04")).toMatchObject({ gross: 34000, arrears: 2000, totalEarning: 36000 });
    submit("2024-04");
    expect(paidRow("2024-04")).toMatchObject({ arrears: 2000, arrearsMonths: ["2024-03"] });
    expect(newest().arrearsPaidIn).toBe("2024-04");
    expect(slip("2024-05")).toMatchObject({ gross: 34000, arrears: 0, totalEarning: 34000 });
  });
  it("cover every submitted month and go to the first salary submitted after them", async () => {
    const { change, submit, slip, paidRow } = await setup();
    change(32000, "2024-01");
    submit("2024-02");
    submit("2024-03");
    submit("2024-04");
    change(2000, "2024-03");
    expect(slip("2024-05").arrearsMonths).toEqual(["2024-03", "2024-04"]);
    submit("2024-06");
    expect(paidRow("2024-06").arrears).toBe(4000);
    expect(slip("2024-05").arrears).toBe(0);
  });
  it("leave out the days that were not paid", async () => {
    const { payroll, hr, base, change, submit, newest } = await setup();
    hr.upsertEmployee({ ...base, id: "EMP-T1", role: "teacher", joined: "2024-03-16" });
    change(32000, "2024-03");
    payroll.setManual("EMP-T1", "2024-04-02", { inTime: "", outTime: "" }, "EMP-H1");
    submit("2024-03");
    submit("2024-04");
    change(2000, "2024-03");
    // A day costs 1,067 of 32,000 and 1,133 of 34,000: 15 days before joining in March, 1 absence in April.
    expect(newest().arrears).toEqual([
      { month: "2024-03", pay: 17005 - 15995, tax: 0 },
      { month: "2024-04", pay: 32867 - 30933, tax: 0 },
    ]);
  });
  it("carry the income tax that goes with them", async () => {
    const { change, submit, slip } = await setup();
    change(65000, "2024-01");
    submit("2024-03");
    change(5000, "2024-03");
    expect(slip("2024-04")).toMatchObject({ arrears: 5000, ait: 887, arrearsAit: 887 - 719 });
  });
  it("are taxed on the new step only, also when the tax rate changed in between", async () => {
    const { payroll, getPayroll, change, submit, newest } = await setup();
    change(65000, "2024-01");
    submit("2024-03");
    change(5000, "2024-03");
    const { ait, otRate, lateRule } = getPayroll();
    payroll.saveAit({ ...ait, ratePct: 10 }, otRate, lateRule, "EMP-H1");
    change(1000, "2024-03");
    // At 10% the tax is 1,773 on 70,000 and 1,840 on 71,000.
    expect(newest().arrears).toEqual([{ month: "2024-03", pay: 1000, tax: 67 }]);
  });
  it("leave out the deductions that the month's pay was too small for", async () => {
    const { payroll, change, submit, paidRow, newest } = await setup();
    payroll.saveProfile("EMP-T1", { loan: 2000, lunch: 700 }, "EMP-H1");
    submit("2024-03");
    expect(paidRow("2024-03")).toMatchObject({ gross: 0, totalDeduction: 2700, net: 0 });
    change(2000, "2024-03");
    expect(newest().arrears).toEqual([]);
    change(30000, "2024-03");
    expect(newest().arrears).toEqual([{ month: "2024-03", pay: 29300, tax: 0 }]);
    submit("2024-04");
    // The same as two months of 32,000 - 2,700.
    expect(paidRow("2024-04").net).toBe(58600);
  });
  it("count only the difference for a second raise in the same month", async () => {
    const { change, submit, slip, newest } = await setup();
    change(32000, "2024-01");
    submit("2024-03");
    change(2000, "2024-03");
    change(1000, "2024-03");
    expect(newest().arrears).toEqual([{ month: "2024-03", pay: 1000, tax: 0 }]);
    expect(slip("2024-04")).toMatchObject({ arrears: 3000, arrearsMonths: ["2024-03"] });
  });
  it("are the whole salary when nothing was paid for the month", async () => {
    const { hr, base, change, submit, paidRow, slip } = await setup();
    submit("2024-03");
    expect(paidRow("2024-03").net).toBe(0);
    change(32000, "2024-03");
    expect(slip("2024-04").arrears).toBe(32000);
    hr.upsertEmployee({ ...base, id: "EMP-T2", role: "teacher" });
    change(25000, "2024-03", "EMP-T2");
    expect(slip("2024-04", "EMP-T2").arrears).toBe(25000);
  });
  it("pay an approved salary for a month that was submitted without the person, once", async () => {
    const { payroll, hr, base, change, submit, newest, slip } = await setup();
    const joins = (joined: string) =>
      hr.upsertEmployee({ ...base, id: "EMP-T1", role: "teacher", joined });
    joins("2024-06-10");
    change(30000, "2024-06");
    // June is submitted while the joining date is wrong.
    joins("2024-07-01");
    submit("2024-06");
    joins("2024-06-10");
    change(0, "2024-06");
    expect(newest().arrears).toEqual([{ month: "2024-06", pay: 21000, tax: 0 }]);
    expect(slip("2024-07")).toMatchObject({ arrears: 21000, net: 51000 });
    expect(payroll.addIncrement("EMP-T1", 0, "2024-06", "EMP-H1")).toMatch(/valid amount/);
  });
  it("compare with what was really paid, not with the salary on file", async () => {
    const paid = {
      empId: "EMP-T1",
      gross: 32000,
      workingDays: 21,
      unauthorised: 0,
      payableDays: 21,
      totalEarning: 32000,
      absentDeduction: 0,
      lateDeduction: 0,
      totalDeduction: 0,
      net: 32000,
    };
    await savedBefore({ runs: { "2024-03": { month: "2024-03", submitted: true, rows: [paid] } } });
    const { change, newest } = await setup();
    change(32000, "2024-03");
    expect(newest().arrears).toEqual([]);
  });
});

describe("salaries that nobody approved", () => {
  it("are listed for everyone who already worked here in that month", async () => {
    const oldRaise = { id: "IC-1", empId: "EMP-T2", next: 30000, month: "2024-01" };
    await savedBefore({
      profiles: { "EMP-T1": { gross: 32000 }, "EMP-T2": { gross: 30000 } },
      increments: [{ ...oldRaise, previous: 28000, increment: 2000, status: "Approved" }],
    });
    const { hr, base, change, withoutApprovedSalary } = await setup();
    hr.upsertEmployee({ ...base, id: "EMP-T2", role: "teacher" });
    hr.upsertEmployee({ ...base, id: "EMP-T3", role: "teacher" });
    hr.upsertEmployee({ ...base, id: "EMP-T4", role: "teacher", joined: "2024-04-10" });
    const listed = (month: string) =>
      withoutApprovedSalary(month)
        .map((e) => e.id)
        .filter((id) => id.startsWith("EMP-T")) // only the teachers this test creates; EMP-H and the seeded managers are not listed
        .sort();
    // EMP-T1's salary was typed in, EMP-T2's was approved by the old rule, EMP-T3 has none.
    expect(listed("2024-03")).toEqual(["EMP-T1", "EMP-T3"]);
    expect(listed("2024-04")).toEqual(["EMP-T1", "EMP-T3", "EMP-T4"]);
    change(25000, "2024-05", "EMP-T3");
    expect(listed("2024-03")).toEqual(["EMP-T1"]);
  });
  it("can be approved as they are, with an amount of 0", async () => {
    await savedBefore({ profiles: { "EMP-T1": { gross: 32000 } } });
    const { payroll, change, gross, hasApprovedSalary, base } = await setup();
    expect(hasApprovedSalary({ ...base, id: "EMP-T1" })).toBe(false);
    change(0, "2024-03");
    expect(hasApprovedSalary({ ...base, id: "EMP-T1" })).toBe(true);
    expect(gross("2024-03")).toBe(32000);
    expect(payroll.addIncrement("EMP-T1", 0, "2024-04", "EMP-H1")).toMatch(/valid amount/);
  });
});

describe("salary sheet", () => {
  it("is sent by HR and approved by the Managing Director, each once", async () => {
    const { payroll, getPayroll, sheetStatus, monthsWithSheet } = await setup();
    const { today } = await import("./dates");
    expect(payroll.submitRun("2024-03", "EMP-T1")).toMatch(/permission/);
    expect(payroll.submitRun("2024-03", "EMP-000")).toMatch(/HR prepares/);
    expect(payroll.approveRun("2024-03", "EMP-000")).toMatch(/not waiting/);
    expect(sheetStatus("2024-03")).toBe("Draft");
    expect(payroll.submitRun("2024-03", "EMP-H1")).toBeNull();
    expect(payroll.submitRun("2024-03", "EMP-H2")).toMatch(/already sent/);
    expect(sheetStatus("2024-03")).toBe("Waiting for approval");
    expect(monthsWithSheet("Waiting for approval")).toEqual(["2024-03"]);
    expect(payroll.approveRun("2024-03", "EMP-000")).toBeNull();
    expect(sheetStatus("2024-03")).toBe("Approved");
    expect(monthsWithSheet("Waiting for approval")).toEqual([]);
    expect(getPayroll().runs["2024-03"]).toMatchObject({
      submitted: true,
      submittedBy: "EMP-H1",
      approvedBy: "EMP-000",
      approvedOn: today(),
    });
    expect(payroll.approveRun("2024-03", "EMP-000")).toMatch(/not waiting/);
    expect(payroll.submitRun("2024-03", "EMP-H2")).toMatch(/already approved/);
  });
  it("is never decided by HR, an accountant or a closed login", async () => {
    const { payroll, hr, base, sheetStatus } = await setup();
    hr.upsertEmployee({ ...base, id: "EMP-A2", role: "head_accountant" });
    hr.upsertEmployee({ ...base, id: "EMP-S2", role: "super_admin", loginActive: false });
    expect(payroll.submitRun("2024-03", "EMP-H1")).toBeNull();
    for (const id of ["EMP-H1", "EMP-H2", "EMP-A2", "EMP-S2", "EMP-T1"]) {
      expect(payroll.approveRun("2024-03", id)).toMatch(/Only the Managing Director/);
      expect(payroll.returnRun("2024-03", "Wrong", id)).toMatch(/Only the Managing Director/);
    }
    expect(sheetStatus("2024-03")).toBe("Waiting for approval");
  });
  it("is not decided by its sender, also when they became Managing Director later", async () => {
    const { payroll, hr, base } = await setup();
    expect(payroll.submitRun("2024-03", "EMP-H1")).toBeNull();
    hr.upsertEmployee({ ...base, id: "EMP-H1", role: "super_admin" });
    expect(payroll.approveRun("2024-03", "EMP-H1")).toMatch(/Another person/);
  });
  it("goes back to HR with a reason, and can be corrected and sent again", async () => {
    const { payroll, getPayroll, change, paidRow, sheetStatus, monthsWithSheet } = await setup();
    change(32000, "2024-01");
    const adjust = (add: number) =>
      payroll.setAdjustment("EMP-T1", "2024-03", { add, deduct: 0, note: "" }, "EMP-H1");
    expect(adjust(5000)).toBeNull();
    payroll.submitRun("2024-03", "EMP-H1");
    expect(payroll.returnRun("2024-03", "  ", "EMP-000")).toMatch(/Write what/);
    expect(payroll.returnRun("2024-03", "Bonus is 500", "EMP-000")).toBeNull();
    expect(sheetStatus("2024-03")).toBe("Returned");
    expect(monthsWithSheet("Returned")).toEqual(["2024-03"]);
    expect(payroll.approveRun("2024-03", "EMP-000")).toMatch(/not waiting/);
    expect(adjust(500)).toBeNull();
    expect(payroll.submitRun("2024-03", "EMP-H1")).toBeNull();
    expect(payroll.approveRun("2024-03", "EMP-000")).toBeNull();
    expect(paidRow("2024-03").net).toBe(32500);
    expect(getPayroll().runs["2024-03"]!.returns).toMatchObject([
      { by: "EMP-000", reason: "Bonus is 500" },
    ]);
  });
  it("locks the amounts of the month while it waits and after it is approved", async () => {
    const { payroll, change, slip } = await setup();
    change(32000, "2024-01");
    const attempts = (month: string) => [
      payroll.setOvertime("EMP-T1", month, 4, "EMP-H1"),
      payroll.setFestival("EMP-T1", month, 1000, "EMP-H1"),
      payroll.setAdjustment("EMP-T1", month, { add: 1, deduct: 0, note: "" }, "EMP-H1"),
    ];
    const absent = () =>
      payroll.setManual("EMP-T1", "2024-03-05", { inTime: "", outTime: "" }, "EMP-H1");
    payroll.submitRun("2024-03", "EMP-H1");
    for (const answer of [...attempts("2024-03"), absent()]) expect(answer).toMatch(/is waiting/);
    expect(slip("2024-03").net).toBe(32000);
    payroll.approveRun("2024-03", "EMP-000");
    for (const answer of attempts("2024-03")) expect(answer).toMatch(/already approved/);
    // Attendance is a record of its own. The approved sheet keeps the days it was sent with.
    expect(absent()).toBeNull();
    expect(attempts("2024-04")).toEqual([null, null, null]);
  });
  it("cannot be approved when a salary, a leaver or a rule changed after it was sent", async () => {
    const { payroll, getPayroll, change, leave, sheetStatus } = await setup();
    change(32000, "2024-01");
    const { ait, otRate } = getPayroll();
    const changes = [
      () => change(2000, "2024-03"),
      () => payroll.saveProfile("EMP-T1", { loan: 500 }, "EMP-H1"),
      () => payroll.saveAit({ ...ait, ratePct: 10 }, otRate, 5, "EMP-H1"),
      () => leave("2024-03-20"),
    ];
    for (const changeSomething of changes) {
      expect(payroll.submitRun("2024-03", "EMP-H1")).toBeNull();
      changeSomething();
      expect(payroll.approveRun("2024-03", "EMP-000")).toMatch(/changed after it was sent/);
      expect(sheetStatus("2024-03")).toBe("Waiting for approval");
      expect(payroll.returnRun("2024-03", "Send again", "EMP-000")).toBeNull();
    }
    expect(payroll.submitRun("2024-03", "EMP-H1")).toBeNull();
    expect(payroll.approveRun("2024-03", "EMP-000")).toBeNull();
  });
  it("can still be approved when a new attendance day came in after it was sent", async () => {
    vi.useFakeTimers({ now: new Date("2026-06-10T09:30:00+06:00"), toFake: ["Date"] });
    try {
      const { payroll, getPayroll, hydratePayroll, getHR, change, paidRow, payslipOf } =
        await setup();
      change(32000, "2024-01");
      expect(payroll.submitRun("2026-06", "EMP-H1")).toBeNull();
      const sent = paidRow("2026-06");
      // A check-in that came in after the sheet was sent.
      const checkins = { "EMP-T1": [{ date: "2026-06-10", inTime: "09:30" }] };
      hydratePayroll({ ...getPayroll(), people: { ...getHR(), checkins } });
      const teacher = getHR().employees.find((e) => e.id === "EMP-T1")!;
      expect(payslipOf(teacher, "2026-06").record).not.toEqual(sent.record);
      expect(payroll.approveRun("2026-06", "EMP-000")).toBeNull();
      expect(paidRow("2026-06")).toEqual(sent);
    } finally {
      vi.useRealTimers();
    }
  });
  it("counts arrears as paid only when it is approved, and in one month only", async () => {
    const { payroll, change, submit, newest, slip } = await setup();
    change(32000, "2024-01");
    submit("2024-03");
    change(2000, "2024-03");
    payroll.submitRun("2024-04", "EMP-H1");
    payroll.submitRun("2024-05", "EMP-H1");
    expect(newest().arrearsPaidIn).toBeUndefined();
    expect(payroll.approveRun("2024-04", "EMP-000")).toBeNull();
    expect(newest().arrearsPaidIn).toBe("2024-04");
    // The sheet of May was sent with the same 2,000 on it.
    expect(payroll.approveRun("2024-05", "EMP-000")).toMatch(/changed after it was sent/);
    payroll.returnRun("2024-05", "Arrears are paid in April", "EMP-000");
    submit("2024-05");
    expect([slip("2024-04").arrears, slip("2024-05").arrears]).toEqual([2000, 0]);
  });
  it("stays final when it was submitted before approvals existed", async () => {
    await savedBefore({ runs: { "2024-03": { month: "2024-03", submitted: true, rows: [] } } });
    const { payroll, sheetStatus, salarySheet } = await setup();
    expect(sheetStatus("2024-03")).toBe("Approved");
    expect(salarySheet("2024-03")).toEqual([]);
    expect(payroll.submitRun("2024-03", "EMP-H1")).toMatch(/already approved/);
  });
  it("needs permission for every amount and rule behind it", async () => {
    const { payroll, getPayroll } = await setup();
    const { ait } = getPayroll();
    const before = JSON.stringify(getPayroll());
    const day = { inTime: "08:00", outTime: "16:00" };
    for (const answer of [
      payroll.setOvertime("EMP-T1", "2024-03", 4, "EMP-T1"),
      payroll.setFestival("EMP-T1", "2024-03", 1000, "EMP-T1"),
      payroll.setAdjustment("EMP-T1", "2024-03", { add: 1, deduct: 0, note: "" }, "EMP-T1"),
      payroll.setManual("EMP-T1", "2024-03-05", day, "EMP-T1"),
      payroll.saveAit(ait, 500, 3, "EMP-T1"),
    ])
      expect(answer).toMatch(/permission/);
    expect(JSON.stringify(getPayroll())).toBe(before);
  });
  it("can be submitted for this month, but not for a month that has not started", async () => {
    const { payroll, getPayroll } = await setup();
    const { addMonths, thisMonth } = await import("./dates");
    const next = addMonths(thisMonth(), 1);
    expect(payroll.submitRun(next, "EMP-H1")).toMatch(/has not started yet/);
    expect(getPayroll().runs[next]).toBeUndefined();
    expect(payroll.submitRun(thisMonth(), "EMP-H1")).toBeNull();
  });
  it("stays as it was submitted", async () => {
    const { payroll, change, submit, salarySheet } = await setup();
    change(32000, "2024-01");
    submit("2024-03");
    payroll.saveProfile("EMP-T1", { allowance: 1500 }, "EMP-H1");
    const earned = (month: string) =>
      salarySheet(month).find((r) => r.empId === "EMP-T1")!.totalEarning;
    expect([earned("2024-03"), earned("2024-04")]).toEqual([32000, 33500]);
  });
});

describe("payslip", () => {
  it("leaves out the days before joining", async () => {
    const { hr, base, change, slip } = await setup();
    hr.upsertEmployee({ ...base, id: "EMP-T1", role: "teacher", joined: "2024-03-16" });
    change(32000, "2024-03");
    expect(slip("2024-03")).toMatchObject({ preJoinDays: 15, joinDeduction: 16005, net: 15995 });
    expect(slip("2024-04")).toMatchObject({ preJoinDays: 0, joinDeduction: 0, net: 32000 });
  });
  it("has lines that add up to its totals", async () => {
    const { payroll, change, submit, slip, payslipLines } = await setup();
    change(65000.5, "2024-01");
    submit("2024-03");
    change(5000.25, "2024-03");
    const month = "2024-04";
    payroll.saveProfile(
      "EMP-T1",
      { allowance: 1500, lunch: 700, loan: 2000, otherDeduction: 100 },
      "EMP-H1",
    );
    payroll.setOvertime("EMP-T1", month, 4, "EMP-H1");
    payroll.setFestival("EMP-T1", month, 10000, "EMP-H1");
    payroll.setAdjustment("EMP-T1", month, { add: 300, deduct: 50, note: "" }, "EMP-H1");
    payroll.setManual("EMP-T1", `${month}-01`, { inTime: "", outTime: "" }, "EMP-H1");
    payroll.setManual("EMP-T1", `${month}-02`, { inTime: "08:00", outTime: "10:00" }, "EMP-H1");
    for (const day of ["03", "04", "07"])
      payroll.setManual(
        "EMP-T1",
        `${month}-${day}`,
        { inTime: "09:00", outTime: "16:00" },
        "EMP-H1",
      );
    const row = slip(month);
    const { earnings, deductions } = payslipLines(row);
    expect(earnings.map((l) => l.label)).toEqual([
      "Gross salary",
      "Additional allowance",
      "Overtime",
      "Festival bonus",
      "Adjustment",
      "Arrears (Mar 2024)",
    ]);
    expect(deductions.map((l) => l.label)).toEqual([
      "Absent deduction",
      "Late deduction",
      "Half-day deduction",
      "Lunch",
      "Loan adjustment",
      "AIT (income tax)",
      "AIT on arrears",
      "Other deduction",
    ]);
    const sum = (lines: { amount: number }[]) => lines.reduce((total, l) => total + l.amount, 0);
    expect(sum(earnings)).toBeCloseTo(row.totalEarning, 2);
    expect(sum(deductions)).toBeCloseTo(row.totalDeduction, 2);
    expect(row.net).toBeCloseTo(row.totalEarning - row.totalDeduction, 2);
  });
});

describe("salary between joining and leaving", () => {
  it("does not exist before the joining month", async () => {
    const { hr, base, onSheet } = await setup();
    hr.upsertEmployee({ ...base, id: "EMP-T1", role: "teacher", joined: "2024-03-16" });
    expect(["2024-02", "2024-03", "2024-04"].map(onSheet)).toEqual([false, true, true]);
  });
  it("is paid until the last working day, and never again after that month", async () => {
    const { change, leave, slip, onSheet, submit, paidRow } = await setup();
    change(30000, "2024-01");
    leave("2024-03-10");
    expect(slip("2024-02")).toMatchObject({ postExitDays: 0, exitDeduction: 0, net: 30000 });
    expect(slip("2024-03")).toMatchObject({ postExitDays: 20, exitDeduction: 20000, net: 10000 });
    expect(["2024-02", "2024-03", "2024-04"].map(onSheet)).toEqual([true, true, false]);
    submit("2024-03");
    submit("2024-04");
    expect(paidRow("2024-03").net).toBe(10000);
    expect(onSheet("2024-04")).toBe(false);
  });
  it.each(["2024-02-29", "2024-03-30", "2024-03-31", "2024-04-30"])(
    "is whole when the last working day is %s",
    async (lastDay) => {
      const { change, leave, slip } = await setup();
      change(30000, "2024-01");
      leave(lastDay);
      expect(slip(lastDay.slice(0, 7))).toMatchObject({ postExitDays: 0, net: 30000 });
    },
  );
  it("covers the days between both dates when they are in one month", async () => {
    const { hr, base, change, leave, slip } = await setup();
    hr.upsertEmployee({ ...base, id: "EMP-T1", role: "teacher", joined: "2024-03-06" });
    change(30000, "2024-03");
    leave("2024-03-20");
    expect(slip("2024-03")).toMatchObject({ preJoinDays: 5, postExitDays: 10, net: 15000 });
  });
  it("does not change for a resignation that is waiting or rejected", async () => {
    const { payroll, getPayroll, change, slip, onSheet } = await setup();
    change(30000, "2024-01");
    payroll.requestResign({ ...resignation, lastDay: "2024-03-10" });
    expect([slip("2024-03").net, onSheet("2024-04")]).toEqual([30000, true]);
    payroll.decideResign(getPayroll().resigns[0]!.id, "Rejected", "EMP-H2");
    expect([slip("2024-03").net, onSheet("2024-04")]).toEqual([30000, true]);
  });
  it("starts again for someone who is employed again", async () => {
    const { payroll, hr, base, leave, onSheet } = await setup();
    leave("2024-03-10");
    hr.upsertEmployee({ ...base, id: "EMP-T1", role: "teacher", joined: "2024-06-01" });
    expect(["2024-05", "2024-06", "2024-07"].map(onSheet)).toEqual([false, true, true]);
    expect(payroll.requestResign({ ...resignation, lastDay: "2024-08-31" })).toBeNull();
  });
  it("counts working days and absences only while employed", async () => {
    const { payroll, change, leave, slip } = await setup();
    change(30000, "2024-01");
    payroll.setManual("EMP-T1", "2024-03-05", { inTime: "", outTime: "" }, "EMP-H1");
    payroll.setManual("EMP-T1", "2024-03-12", { inTime: "", outTime: "" }, "EMP-H1");
    expect(slip("2024-03")).toMatchObject({ workingDays: 21, unauthorised: 2, net: 28000 });
    leave("2024-03-10");
    expect(slip("2024-03")).toMatchObject({ workingDays: 6, unauthorised: 1, net: 9000 });
  });
  it("has a payslip that adds up in the last month", async () => {
    const { payroll, change, leave, slip, payslipLines } = await setup();
    change(65000.5, "2024-01");
    payroll.saveProfile("EMP-T1", { lunch: 700, loan: 2000 }, "EMP-H1");
    leave("2024-03-10");
    const { deductions } = payslipLines(slip("2024-03"));
    expect(deductions).toContainEqual({ label: "Days after the last working day", amount: 43340 });
    expect(deductions.reduce((total, l) => total + l.amount, 0)).toBeCloseTo(
      slip("2024-03").totalDeduction,
      2,
    );
  });
  it("does not count an absence from before the joining date", async () => {
    const { payroll, hr, base, change, slip } = await setup();
    hr.upsertEmployee({ ...base, id: "EMP-T1", role: "teacher", joined: "2024-03-16" });
    change(30000, "2024-03");
    payroll.setManual("EMP-T1", "2024-03-05", { inTime: "", outTime: "" }, "EMP-H1");
    expect(slip("2024-03")).toMatchObject({ unauthorised: 0, preJoinDays: 15, net: 15000 });
  });
  it("ends once: a second resignation is refused", async () => {
    const { payroll, getPayroll } = await setup();
    const ask = () => payroll.requestResign({ ...resignation, lastDay: "2024-03-10" });
    expect(ask()).toBeNull();
    expect(ask()).toMatch(/already exists/);
    payroll.decideResign(getPayroll().resigns[0]!.id, "Approved", "EMP-H2");
    expect(ask()).toMatch(/already exists/);
  });
  it("cannot end before the joining date", async () => {
    const { payroll } = await setup();
    expect(payroll.requestResign({ ...resignation, lastDay: "2019-12-31" })).toMatch(
      /before the joining date/,
    );
  });
});

describe("a joining date after the last working day", () => {
  it("needs the old job to be finished first", async () => {
    const { change, leave, submit, settle, joiningDateProblem } = await setup();
    change(30000, "2024-01");
    const id = leave("2024-03-10");
    const again = () => joiningDateProblem("EMP-T1", "2024-06-01");
    expect(again()).toMatch(/salary of Mar 2024 must be submitted and approved/);
    submit("2024-03");
    expect(again()).toMatch(/final settlement/);
    settle(id, 0, 0);
    expect(again()).toBeNull();
    expect(joiningDateProblem("EMP-T1", "2024-03-20")).toMatch(/month after/);
  });
  it("cannot be in a month that is submitted with the old job on it", async () => {
    const { change, leave, submit, settle, joiningDateProblem } = await setup();
    change(30000, "2024-01");
    submit("2024-03");
    submit("2024-04");
    settle(leave("2024-03-20"), 0, 40000);
    expect(joiningDateProblem("EMP-T1", "2024-04-15")).toMatch(/salary of Apr 2024 is already/);
    expect(joiningDateProblem("EMP-T1", "2024-05-01")).toBeNull();
  });
  it("waits for the decision on a resignation", async () => {
    const { payroll, joiningDateProblem } = await setup();
    payroll.requestResign({ ...resignation, lastDay: "2024-03-10" });
    expect(joiningDateProblem("EMP-T1", "2024-06-01")).toMatch(/waiting for a decision/);
  });
  it("is no matter for anybody else, or for a date within the job", async () => {
    const { leave, joiningDateProblem } = await setup();
    leave("2024-03-10");
    expect(joiningDateProblem("EMP-T1", "2021-01-01")).toBeNull();
    expect(joiningDateProblem("EMP-H1", "2024-06-01")).toBeNull();
    expect(joiningDateProblem("EMP-X", "2024-06-01")).toBeNull();
  });
  it("leaves nothing to suggest for the old job", async () => {
    const { hr, base, leave, finalPay } = await setup();
    leave("2024-03-10");
    hr.upsertEmployee({ ...base, id: "EMP-T1", role: "teacher", joined: "2024-06-01" });
    expect(finalPay()).toBeNull();
  });
});

describe("leave and absence", () => {
  it("share out a leave over two months by its own days in each", async () => {
    const { payroll, getPayroll, hydratePayroll, getHR, change, slip } = await setup();
    change(30000, "2024-01");
    const leave = {
      id: "L-1",
      empId: "EMP-T1",
      type: "Special" as const,
      from: "2024-03-30",
      to: "2024-04-02",
      days: 4,
      reason: "Family",
      contact: "",
      status: "Approved" as const,
      appliedOn: "2024-03-01",
    };
    hydratePayroll({ ...getPayroll(), people: { ...getHR(), leaves: [leave] } });
    for (const day of ["01", "02", "03", "04"])
      payroll.setManual("EMP-T1", `2024-04-${day}`, { inTime: "", outTime: "" }, "EMP-H1");
    expect(["2024-02", "2024-03", "2024-04"].map((m) => slip(m).specialLeave)).toEqual([0, 2, 2]);
    // Four absences in April, two of them on leave.
    expect(slip("2024-04")).toMatchObject({ absent: 4, unauthorised: 2, net: 28000 });
  });
  it("count the months in the middle of a long leave", async () => {
    const { slip, payroll } = await setup();
    const { getHR } = await import("./hr-store");
    getHR().leaves.push({
      id: "L-LONG",
      empId: "EMP-T1",
      type: "Special",
      from: "2024-01-30",
      to: "2024-03-02",
      days: 33,
      reason: "Illness",
      contact: "",
      status: "Approved",
      appliedOn: "2024-01-01",
    });
    payroll.setManual("EMP-T1", "2024-02-05", { inTime: "", outTime: "" }, "EMP-H1");
    expect(["2024-01", "2024-02", "2024-03"].map((m) => slip(m).specialLeave)).toEqual([2, 29, 2]);
    expect(slip("2024-02")).toMatchObject({ absent: 1, unauthorised: 0 });
  });
});

describe("final settlement", () => {
  it("leaves the last salary to the salary sheet", async () => {
    const { change, leave, finalPay, submit } = await setup();
    change(30000, "2024-01");
    leave("2024-03-10");
    const final = { month: "2024-03", missing: false, salary: 10000, arrears: 0, overpaid: 0 };
    expect(finalPay()).toEqual({ ...final, submitted: false });
    submit("2024-03");
    expect(finalPay()).toEqual({ ...final, submitted: true });
  });
  it("takes back what was paid for days after the last working day", async () => {
    const { change, leave, finalPay, submit } = await setup();
    change(30000, "2024-01");
    submit("2024-03");
    submit("2024-04");
    leave("2024-03-10");
    // 20 days of March and all of April.
    expect(finalPay()).toMatchObject({ salary: 30000, arrears: 0, overpaid: 50000 });
  });
  it("does not take back an absence after the last working day twice", async () => {
    const { payroll, change, leave, finalPay, submit } = await setup();
    change(30000, "2024-01");
    for (const day of ["05", "12", "13"])
      payroll.setManual("EMP-T1", `2024-03-${day}`, { inTime: "", outTime: "" }, "EMP-H1");
    submit("2024-03");
    leave("2024-03-10");
    // Paid 27,000; earned nine days, 9,000.
    expect(finalPay()).toMatchObject({ salary: 27000, overpaid: 18000 });
  });
  it("pays back an absence after the last working day in a month of 31 days", async () => {
    const { payroll, change, leave, submit, paidRow, finalPay } = await setup();
    change(30000, "2024-01");
    for (const date of ["2024-08-31", "2024-10-30", "2024-10-31"])
      payroll.setManual("EMP-T1", date, { inTime: "", outTime: "" }, "EMP-H1");
    submit("2024-08");
    submit("2024-10");
    expect(paidRow("2024-08").net).toBe(29000);
    expect(paidRow("2024-10").net).toBe(28000);
    leave("2024-10-29");
    // Earned 29 days, 29,000.
    expect(finalPay()).toMatchObject({ salary: 28000, arrears: 1000, overpaid: 0 });
    // A change of 0 may pay the same day. It is still owed only once.
    change(0, "2024-10");
    expect(finalPay()).toMatchObject({ arrears: 1000, overpaid: 0 });
  });
  it("pays that day at the new salary when a raise was approved before the resignation", async () => {
    const { payroll, change, leave, submit, finalPay } = await setup();
    change(30000, "2024-01");
    payroll.setManual("EMP-T1", "2024-10-31", { inTime: "", outTime: "" }, "EMP-H1");
    submit("2024-10");
    change(3000, "2024-10");
    leave("2024-10-30");
    // Earned 33,000 and paid 29,000.
    expect(finalPay()).toMatchObject({ salary: 29000, arrears: 4000, overpaid: 0 });
  });
  it("pays the arrears that no salary sheet pays any more, once", async () => {
    const { payroll, hr, base, change, leave, finalPay, submit, settle, newest, slip } =
      await setup();
    change(30000, "2024-01");
    const id = leave("2024-03-10");
    submit("2024-03");
    change(3000, "2024-03");
    // A third of the month: 11,000 instead of 10,000.
    expect(finalPay()).toMatchObject({ arrears: 1000, overpaid: 0 });
    settle(id, 1000, 0);
    expect(newest().arrearsSettled).toBe(true);
    expect(finalPay().arrears).toBe(0);
    hr.upsertEmployee({ ...base, id: "EMP-T1", role: "teacher", joined: "2024-06-01" });
    expect(slip("2024-06").arrears).toBe(0);
    expect(payroll.addIncrement("EMP-T1", 500, "2024-06", "EMP-H1")).toBeNull();
  });
  it("leaves arrears to the last salary sheet when that one is still to come", async () => {
    const { change, leave, finalPay, submit, settle, slip, newest } = await setup();
    change(30000, "2024-01");
    submit("2024-02");
    change(3000, "2024-02");
    const id = leave("2024-03-10");
    expect(slip("2024-03")).toMatchObject({ arrears: 3000, net: 14000 });
    expect(finalPay()).toMatchObject({ salary: 14000, arrears: 0, overpaid: 0 });
    settle(id, 0, 0);
    expect(newest().arrearsSettled).toBeUndefined();
    expect(slip("2024-03").net).toBe(14000);
  });
  it("counts arrears only up to the last working day when the resignation came later", async () => {
    const { change, leave, finalPay, submit } = await setup();
    change(30000, "2024-01");
    submit("2024-03");
    submit("2024-04");
    change(3000, "2024-03");
    leave("2024-03-10");
    // Earned 11,000 for March, paid 60,000. Of the arrears 1,000 is right, so 49,000 is too much.
    expect(finalPay()).toMatchObject({ arrears: 1000, overpaid: 50000 });
  });
  it("takes back arrears already paid for days after the last working day", async () => {
    const { change, leave, finalPay, submit, paidRow } = await setup();
    change(30000, "2024-01");
    submit("2024-03");
    change(3000, "2024-03");
    submit("2024-04");
    expect(paidRow("2024-04").net).toBe(36000);
    leave("2024-03-10");
    // Paid 30,000 + 36,000 in all; earned 11,000.
    expect(finalPay()).toMatchObject({ arrears: 0, overpaid: 55000 });
  });
  it("adds no arrears for the months after the last one", async () => {
    const { change, leave, submit, newest } = await setup();
    change(30000, "2024-01");
    leave("2024-03-10");
    submit("2024-03");
    submit("2024-04");
    change(3000, "2024-03");
    expect(newest().arrears).toEqual([{ month: "2024-03", pay: 1000, tax: 0 }]);
  });
  it("owes the same whether the raise or the resignation was approved first", async () => {
    const { change, leave, submit, finalPay } = await setup();
    change(30000, "2024-01");
    submit("2024-03");
    change(3000, "2024-03");
    leave("2024-03-10");
    expect(finalPay()).toMatchObject({ missing: false, arrears: 1000, overpaid: 20000 });
    change(3000, "2024-03");
    // A third of 36,000 is 12,000: paid 30,000, 20,000 back, 2,000 more.
    expect(finalPay()).toMatchObject({ arrears: 2000, overpaid: 20000 });
  });
  it("owes the earned days once to someone who was not on the last sheet", async () => {
    const { hr, base, change, leave, submit, finalPay } = await setup();
    submit("2024-03");
    hr.upsertEmployee({ ...base, id: "EMP-T1", role: "teacher", joined: "2024-03-01" });
    change(30000, "2024-03");
    change(6000, "2024-03");
    leave("2024-03-10");
    expect(finalPay()).toMatchObject({ arrears: 12000, overpaid: 0 });
  });
  it("says when the last month was submitted without the employee", async () => {
    const { hr, base, change, leave, submit, finalPay } = await setup();
    const joins = (joined: string) =>
      hr.upsertEmployee({ ...base, id: "EMP-T1", role: "teacher", joined });
    change(30000, "2024-03");
    // March is submitted while the joining date is wrong.
    joins("2024-04-01");
    submit("2024-03");
    joins("2024-03-01");
    leave("2024-03-10");
    expect(finalPay()).toMatchObject({ missing: true, salary: 0, arrears: 0 });
    change(0, "2024-03");
    expect(finalPay()).toMatchObject({ missing: true, arrears: 10000, overpaid: 0 });
  });
  it("takes a deduction that the last salary was too small for from the arrears", async () => {
    const { payroll, change, leave, submit, finalPay } = await setup();
    payroll.saveProfile("EMP-T1", { lunch: 3000 }, "EMP-H1");
    submit("2024-03");
    change(30000, "2024-03");
    leave("2024-03-10");
    expect(finalPay()).toMatchObject({ arrears: 7000, overpaid: 0 });
  });
  it("owes nothing when a loan is larger than the raise", async () => {
    const { payroll, change, leave, submit, paidRow, newest } = await setup();
    change(30000, "2024-01");
    payroll.saveProfile("EMP-T1", { loan: 12000 }, "EMP-H1");
    leave("2024-03-10");
    submit("2024-03");
    expect(paidRow("2024-03").net).toBe(0);
    change(3000, "2024-03");
    expect(newest().arrears).toEqual([]);
  });
  it("keeps the late rule and the attendance of the submitted sheet", async () => {
    const { payroll, getPayroll, change, leave, submit, finalPay, paidRow } = await setup();
    change(30000, "2024-01");
    for (const day of ["03", "04", "05"])
      payroll.setManual(
        "EMP-T1",
        `2024-03-${day}`,
        { inTime: "09:00", outTime: "16:00" },
        "EMP-H1",
      );
    submit("2024-03");
    expect(paidRow("2024-03").net).toBe(29000);
    leave("2024-03-20");
    // Earned 20 days less one for the lates: 19,000.
    expect(finalPay().overpaid).toBe(10000);
    payroll.saveAit(getPayroll().ait, 150, 0, "EMP-H1");
    payroll.setManual("EMP-T1", "2024-03-06", { inTime: "", outTime: "" }, "EMP-H1");
    expect(finalPay().overpaid).toBe(10000);
  });
  it("settles only the arrears of the person who leaves", async () => {
    const { payroll, getPayroll, hr, base, change, leave, submit, settle, finalPayOf } =
      await setup();
    hr.upsertEmployee({ ...base, id: "EMP-T2", role: "teacher" });
    change(30000, "2024-01");
    change(30000, "2024-01", "EMP-T2");
    const id = leave("2024-03-10");
    payroll.requestResign({ ...resignation, empId: "EMP-T2", lastDay: "2024-03-10" });
    const other = getPayroll().resigns[0]!;
    payroll.decideResign(other.id, "Approved", "EMP-H2");
    submit("2024-03");
    change(3000, "2024-03");
    change(6000, "2024-03", "EMP-T2");
    settle(id, 1000, 0);
    expect(finalPayOf({ ...other, status: "Approved" })).toMatchObject({ arrears: 2000 });
  });
  it("closes the salary of the employee", async () => {
    const { payroll, change, leave, settle, write } = await setup();
    change(30000, "2024-01");
    const waiting = write(1000, "2024-03");
    const id = leave("2024-03-10");
    settle(id, 0, 0);
    expect(payroll.decideIncrement(waiting, "Approved", "EMP-H2")).toMatch(/already saved/);
    expect(payroll.decideIncrement(waiting, "Rejected", "EMP-H2")).toBeNull();
    expect(payroll.addIncrement("EMP-T1", 1000, "2024-03", "EMP-H1")).toMatch(/already saved/);
  });
  it("allows no salary change that starts after the last month", async () => {
    const { payroll, change, leave } = await setup();
    change(30000, "2024-01");
    leave("2024-03-10");
    expect(payroll.addIncrement("EMP-T1", 1000, "2024-04", "EMP-H1")).toMatch(/leaves in Mar 2024/);
    expect(payroll.addIncrement("EMP-T1", 1000, "2024-03", "EMP-H1")).toBeNull();
  });
});
