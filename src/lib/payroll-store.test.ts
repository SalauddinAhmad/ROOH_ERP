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

/** Data that an earlier version of the app left in the browser. Call it before `setup()`. */
const savedBefore = (data: object) =>
  localStorage.setItem("rooh-payroll-store-v1", JSON.stringify(data));

/**
 * EMP-T1 joined in 2020 and has no salary yet; EMP-H1 and EMP-H2 work in HR. The tests use months in
 * 2024, where the demo data has no attendance.
 */
async function setup() {
  const { hr, getHR, getEmployee } = await import("./hr-store");
  const store = await import("./payroll-store");
  const { payroll, getPayroll, grossOf, payslipOf } = store;
  const base = {
    ...getHR().employees[0]!,
    joined: "2020-01-01",
    workingHours: "08:00-16:00",
  };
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
    base,
    write,
    /** Writes a change as EMP-H1 and approves it as EMP-H2. */
    change: (amount: number, month: string, empId?: string) =>
      expect(payroll.decideIncrement(write(amount, month, empId), "Approved", "EMP-H2")).toBeNull(),
    submit: (month: string) => expect(payroll.submitRun(month, "EMP-H1")).toBeNull(),
    gross: (month: string) => grossOf(getEmployee("EMP-T1")!, month),
    slip: (month: string, empId = "EMP-T1") => payslipOf(getEmployee(empId)!, month),
    paidRow: (month: string, empId = "EMP-T1") =>
      getPayroll().runs[month]!.rows.find((r) => r.empId === empId)!,
    newest: () => getPayroll().increments[0]!,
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
    savedBefore({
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
    savedBefore({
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
    payroll.setManual("EMP-T1", "2024-04-02", { inTime: "", outTime: "" });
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
    payroll.saveAit({ ...ait, ratePct: 10 }, otRate, lateRule);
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
    };
    savedBefore({ runs: { "2024-03": { month: "2024-03", submitted: true, rows: [paid] } } });
    const { change, newest } = await setup();
    change(32000, "2024-03");
    expect(newest().arrears).toEqual([]);
  });
});

describe("salaries that nobody approved", () => {
  it("are listed for everyone who already worked here in that month", async () => {
    const oldRaise = { id: "IC-1", empId: "EMP-T2", next: 30000, month: "2024-01" };
    savedBefore({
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
        .filter((id) => !id.startsWith("EMP-H"))
        .sort();
    // EMP-T1's salary was typed in, EMP-T2's was approved by the old rule, EMP-T3 has none.
    expect(listed("2024-03")).toEqual(["EMP-T1", "EMP-T3"]);
    expect(listed("2024-04")).toEqual(["EMP-T1", "EMP-T3", "EMP-T4"]);
    change(25000, "2024-05", "EMP-T3");
    expect(listed("2024-03")).toEqual(["EMP-T1"]);
  });
  it("can be approved as they are, with an amount of 0", async () => {
    savedBefore({ profiles: { "EMP-T1": { gross: 32000 } } });
    const { payroll, change, gross, hasApprovedSalary, base } = await setup();
    expect(hasApprovedSalary({ ...base, id: "EMP-T1" })).toBe(false);
    change(0, "2024-03");
    expect(hasApprovedSalary({ ...base, id: "EMP-T1" })).toBe(true);
    expect(gross("2024-03")).toBe(32000);
    expect(payroll.addIncrement("EMP-T1", 0, "2024-04", "EMP-H1")).toMatch(/valid amount/);
  });
});

describe("salary sheet", () => {
  it("is submitted once, by someone who may manage salaries", async () => {
    const { payroll, getPayroll, submit } = await setup();
    expect(payroll.submitRun("2024-03", "EMP-T1")).toMatch(/permission/);
    expect(getPayroll().runs["2024-03"]).toBeUndefined();
    submit("2024-03");
    expect(getPayroll().runs["2024-03"]).toMatchObject({ submitted: true, submittedBy: "EMP-H1" });
    expect(payroll.submitRun("2024-03", "EMP-H2")).toMatch(/already submitted/);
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
    payroll.setOvertime("EMP-T1", month, 4);
    payroll.setFestival("EMP-T1", month, 10000);
    payroll.setAdjustment("EMP-T1", month, { add: 300, deduct: 50, note: "" });
    payroll.setManual("EMP-T1", `${month}-01`, { inTime: "", outTime: "" });
    payroll.setManual("EMP-T1", `${month}-02`, { inTime: "08:00", outTime: "10:00" });
    for (const day of ["03", "04", "07"])
      payroll.setManual("EMP-T1", `${month}-${day}`, { inTime: "09:00", outTime: "16:00" });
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
