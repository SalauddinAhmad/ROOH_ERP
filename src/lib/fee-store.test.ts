import { beforeEach, describe, expect, it, vi } from "vitest";
import { closeJanuary2020 } from "./test-helpers";
import { seedStaff, staffFixture } from "./test-fixtures";

// The server keeps the real fee rules (tested against PostgreSQL in the finance-fees server tests).
// Here the server is an in-memory stand-in, so the browser store's own rules are what gets checked.
vi.mock("./finance-fees.functions", async () =>
  (await import("./test-fee-server")).feeServerMock(),
);

const memory = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, value),
    removeItem: (key: string) => void memory.delete(key),
  },
});
const { fees, getFees, balanceOf, discountOn, portalFeeItems, __resetFees } =
  await import("./fee-store");
const { __resetHR, getEmployee, hr } = await import("./hr-store");
const { feeSummary } = await import("./portal-data");
type PortalStudent = Parameters<typeof feeSummary>[0];

// Test-only portal student: fee lock rules read the id, fees and grace days.
const STUDENT: PortalStudent = {
  id: "RIS-2026-001",
  name: "Test Student",
  className: "Class 4",
  section: "A",
  roll: 1,
  session: "S-2026",
  campus: "BR-1",
  house: "Al-Fajr",
  dob: "2016-01-01",
  gender: "Female",
  bloodGroup: "",
  father: "",
  fatherPhone: "",
  mother: "",
  motherPhone: "",
  address: "",
  classTeacher: "",
  attendance: { present: 0, absent: 0, late: 0 },
  fees: [],
};

beforeEach(async () => {
  memory.clear();
  __resetHR();
  __resetFees();
  // Chairman (approves everything), and two accountants: one collects, one has no approval rights.
  await seedStaff([
    staffFixture("EMP-000", "super_admin", { name: "Test Chairman" }),
    staffFixture("EMP-002", "accountant", { name: "Test Accountant Two" }),
    staffFixture("EMP-014", "accountant", { name: "Test Accountant" }),
  ]);
});

async function invoice() {
  await fees.forward([
    {
      studentId: "RIS-2026-001",
      month: "2026-01",
      typeName: "Test Fee",
      description: "Approval test",
      amount: 1000,
      dueDate: "2026-01-01",
      kind: "Extra",
    },
  ]);
  const row = getFees().invoices.find((i) => i.description === "Approval test");
  if (!row) throw new Error("Invoice missing");
  return row;
}
function collect(invoiceId: string, amount = 1000, by = "EMP-014") {
  return fees.collect({
    studentId: "RIS-2026-001",
    date: "2026-10-17",
    mode: "Cash",
    reference: "",
    note: "",
    collectedBy: "Untrusted display name",
    collectedById: by,
    lines: [{ invoiceId, amount }],
  });
}
async function paymentId(pending: ReturnType<typeof collect>) {
  const result = await pending;
  if (!result.payment) throw new Error(result.error ?? "Payment missing");
  return result.payment.id;
}

describe("approved fee balances and independent approval", () => {
  it("pending 1,000 does not reduce the 1,000 due or unlock the guardian", async () => {
    const inv = await invoice();
    await collect(inv.id);
    expect(balanceOf(inv)).toMatchObject({ paid: 0, due: 1000, pending: 1000, collectible: 0 });
    const item = portalFeeItems(inv.studentId).find((f) => f.id === inv.id);
    expect(item).toMatchObject({ status: "due", amount: 1000, pendingAmount: 1000 });
    expect(item?.receiptNo).toBeUndefined();
    if (!item) throw new Error("Portal fixture missing");
    expect(feeSummary({ ...STUDENT, fees: [item], graceDays: 5 }).locked).toBe(true);
  });
  it("approved 1,000 reduces due to zero and records the independent approver", async () => {
    const inv = await invoice();
    const id = await paymentId(collect(inv.id));
    expect(await fees.decidePayment(id, "Approved", "EMP-000")).toBeNull();
    expect(balanceOf(inv)).toMatchObject({ paid: 1000, due: 0, pending: 0 });
    expect(getFees().payments.find((p) => p.id === id)?.decidedBy).toBe("EMP-000");
    expect(portalFeeItems(inv.studentId).find((f) => f.id === inv.id)?.status).toBe("paid");
  });
  it("partial approved payments contribute to paid session totals", async () => {
    const inv = await invoice();
    const id = await paymentId(collect(inv.id, 400));
    await fees.decidePayment(id, "Approved", "EMP-000");
    const item = portalFeeItems(inv.studentId).find((f) => f.id === inv.id);
    if (!item) throw new Error("Portal fixture missing");
    expect(feeSummary({ ...STUDENT, fees: [item] })).toMatchObject({ total: 600, paidTotal: 400 });
  });
  it("pending reservations prevent a second collection exceeding remaining 600", async () => {
    const inv = await invoice();
    await collect(inv.id, 400);
    expect((await collect(inv.id, 601)).error).toMatch(/pending/);
    expect((await collect(inv.id, 600)).payment?.total).toBe(600);
  });
  it("rejection restores collection availability without marking the invoice paid", async () => {
    const inv = await invoice();
    const id = await paymentId(collect(inv.id));
    expect(await fees.decidePayment(id, "Rejected", "EMP-000")).toBeNull();
    expect(balanceOf(inv)).toMatchObject({ paid: 0, due: 1000, pending: 0, collectible: 1000 });
  });
  it("Accountant cannot approve even another employee's collection", async () => {
    const inv = await invoice();
    const id = await paymentId(collect(inv.id, 1000, "EMP-000"));
    expect(await fees.decidePayment(id, "Approved", "EMP-014")).toMatch(/permission/);
    expect(getFees().payments.find((p) => p.id === id)?.status).toBe("Pending");
  });
  it("Chairman cannot approve or reject their own collection", async () => {
    const inv = await invoice();
    const id = await paymentId(collect(inv.id, 1000, "EMP-000"));
    expect(await fees.decidePayment(id, "Approved", "EMP-000")).toMatch(/Another approver/);
    expect(await fees.decidePayment(id, "Rejected", "EMP-000")).toMatch(/Another approver/);
  });
  it("does not allow a decided payment to be changed", async () => {
    const id = await paymentId(collect((await invoice()).id));
    await fees.decidePayment(id, "Approved", "EMP-000");
    expect(await fees.decidePayment(id, "Rejected", "EMP-000")).toMatch(/already decided/);
    expect(getFees().payments.find((p) => p.id === id)?.status).toBe("Approved");
  });
  it("requires an identified permitted collector and ignores forged display names", async () => {
    const inv = await invoice();
    expect((await collect(inv.id, 1000, "missing")).error).toMatch(/permission/);
    const payment = (await collect(inv.id)).payment;
    expect(payment?.collectedById).toBe("EMP-014");
    expect(payment?.collectedBy).toBe(getEmployee("EMP-014")?.name);
  });
  it("prevents duplicate lines and non-finite collection amounts", async () => {
    const inv = await invoice();
    expect((await collect(inv.id, Number.NaN)).error).toMatch(/valid/);
    expect(
      (
        await fees.collect({
          studentId: inv.studentId,
          date: "2026-10-17",
          mode: "Cash",
          reference: "",
          note: "",
          collectedBy: "",
          collectedById: "EMP-014",
          lines: [
            { invoiceId: inv.id, amount: 600 },
            { invoiceId: inv.id, amount: 600 },
          ],
        })
      ).error,
    ).toMatch(/Duplicate/);
  });
  it("cannot delete an invoice with pending collected money", async () => {
    const inv = await invoice();
    await collect(inv.id);
    expect(fees.removeInvoice(inv.id, "EMP-000")).toMatch(/already collected/);
  });
  it("uses the Chairman-set approval limit for Senior Head Accountant", async () => {
    const base = getEmployee("EMP-002");
    if (!base) throw new Error("Employee missing");
    hr.upsertEmployee({ ...base, role: "head_accountant" });
    hr.setFinanceLimit(999);
    const id = await paymentId(collect((await invoice()).id));
    expect(await fees.decidePayment(id, "Approved", "EMP-002")).toMatch(/Chairman/);
    hr.setFinanceLimit(1000);
    expect(await fees.decidePayment(id, "Approved", "EMP-002")).toBeNull();
  });
});

describe("prices and closed months", () => {
  const bus = { name: "River bus", amount: 1500, recurring: true, active: true };
  const saved = () => getFees().facilities.find((f) => f.name === bus.name)!;

  it("another person with approval rights approves a price, also after it changes", () => {
    const base = getEmployee("EMP-014")!;
    hr.upsertEmployee({ ...base, id: "EMP-HEAD", role: "head_accountant" });
    expect(fees.saveFacility(bus, "EMP-HEAD")).toBeNull();
    expect(saved().approved).toBe(false);
    expect(fees.approveFacility(saved().id, "EMP-HEAD")).toMatch(/You added this/);
    expect(fees.approveFacility(saved().id, "EMP-014")).not.toBeNull();
    expect(fees.approveFacility(saved().id, "EMP-000")).toBeNull();
    expect(fees.approveFacility(saved().id, "EMP-000")).toMatch(/Already approved/);

    fees.saveFacility({ ...bus, id: saved().id, active: false }, "EMP-000");
    expect(saved().approved).toBe(true);
    fees.saveFacility({ ...bus, id: saved().id, amount: 1800 }, "EMP-000");
    expect(saved()).toMatchObject({ approved: false, amount: 1800, addedBy: "EMP-000" });
  });
  it("bills one fee type once per student and month, whatever the description, and names who was skipped", async () => {
    const tuition = {
      studentId: "RIS-2026-001",
      month: "2026-01",
      typeName: "Tuition Fee",
      description: "Monthly tuition",
      amount: 5000,
      dueDate: "2026-01-10",
      kind: "Regular" as const,
    };
    expect(await fees.forward([tuition])).toEqual({ added: 1, skipped: [] });
    expect(await fees.forward([{ ...tuition, description: "Tuition January" }])).toEqual({
      added: 0,
      skipped: ["RIS-2026-001"],
    });
    expect(await fees.forward([{ ...tuition, kind: "Dues" as const }])).toEqual({
      added: 0,
      skipped: ["RIS-2026-001"],
    });
    expect(await fees.forward([{ ...tuition, typeName: "Session Fee" }])).toEqual({
      added: 1,
      skipped: [],
    });
    expect(await fees.forward([{ ...tuition, month: "2026-02" }])).toEqual({
      added: 1,
      skipped: [],
    });
    const billed = getFees().invoices.filter(
      (i) =>
        i.studentId === "RIS-2026-001" && i.month === "2026-01" && i.typeName === "Tuition Fee",
    );
    expect(billed).toHaveLength(1);
  });
  it("an approved discount applies only to bills made on or after the approval day", () => {
    const fee = (createdOn: string) => ({
      id: `IN-${createdOn}`,
      studentId: "RIS-2026-002",
      month: "2026-02",
      typeName: "Tuition Fee",
      description: "Monthly tuition",
      amount: 5000,
      dueDate: "2026-02-10",
      kind: "Regular" as const,
      createdOn,
    });
    const old = fee("2026-01-05");
    const later = fee("2026-03-01");
    const discount = {
      id: "DS-TEST",
      studentId: "RIS-2026-002",
      typeName: "Special Discount",
      applicableFor: "Tuition Fee",
      mode: "%" as const,
      value: 10,
      status: "Approved" as const,
      createdOn: "2026-01-01",
      decidedOn: "2026-02-15",
    };
    const s = { ...getFees(), discounts: [discount] };
    expect(discountOn(old, s)).toBe(0);
    expect(balanceOf(old, s)).toMatchObject({ net: 5000, due: 5000, discount: 0 });
    expect(discountOn(later, s)).toBe(500);
    expect(balanceOf(later, s)).toMatchObject({ net: 4500, due: 4500, discount: 500 });
  });
  it("does not bill a month that accounts already closed", async () => {
    const bill = { studentId: "RIS-2026-001", typeName: "Test Fee", description: "Closed month" };
    const row = { ...bill, amount: 100, dueDate: "2020-01-10", kind: "Extra" as const };
    await closeJanuary2020();
    expect((await fees.forward([{ ...row, month: "2020-01" }])).added).toBe(0);
    expect((await fees.forward([{ ...row, month: "2020-02" }])).added).toBe(1);
  });
});
