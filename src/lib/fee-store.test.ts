import { beforeEach, describe, expect, it } from "vitest";

const memory = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, value),
    removeItem: (key: string) => void memory.delete(key),
  },
});
const { fees, getFees, balanceOf, portalFeeItems, __resetFees } = await import("./fee-store");
const { __resetHR, getEmployee, hr } = await import("./hr-store");
const { feeSummary, STUDENTS } = await import("./portal-data");

beforeEach(() => {
  memory.clear();
  __resetHR();
  __resetFees();
});
function invoice() {
  fees.forward([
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
function paymentId(result: ReturnType<typeof collect>) {
  if (!result.payment) throw new Error(result.error ?? "Payment missing");
  return result.payment.id;
}
describe("approved fee balances and independent approval", () => {
  it("pending 1,000 does not reduce the 1,000 due or unlock the guardian", () => {
    const inv = invoice();
    collect(inv.id);
    expect(balanceOf(inv)).toMatchObject({ paid: 0, due: 1000, pending: 1000, collectible: 0 });
    const item = portalFeeItems(inv.studentId).find((f) => f.id === inv.id);
    expect(item).toMatchObject({ status: "due", amount: 1000, pendingAmount: 1000 });
    expect(item?.receiptNo).toBeUndefined();
    const student = STUDENTS[0];
    if (!student || !item) throw new Error("Portal fixture missing");
    expect(feeSummary({ ...student, fees: [item], graceDays: 5 }).locked).toBe(true);
  });
  it("approved 1,000 reduces due to zero and records the independent approver", () => {
    const inv = invoice(),
      id = paymentId(collect(inv.id));
    expect(fees.decidePayment(id, "Approved", "EMP-000")).toBeNull();
    expect(balanceOf(inv)).toMatchObject({ paid: 1000, due: 0, pending: 0 });
    expect(getFees().payments.find((p) => p.id === id)?.decidedBy).toBe("EMP-000");
    expect(portalFeeItems(inv.studentId).find((f) => f.id === inv.id)?.status).toBe("paid");
  });
  it("partial approved payments contribute to paid session totals", () => {
    const inv = invoice(),
      id = paymentId(collect(inv.id, 400));
    fees.decidePayment(id, "Approved", "EMP-000");
    const item = portalFeeItems(inv.studentId).find((f) => f.id === inv.id),
      student = STUDENTS[0];
    if (!item || !student) throw new Error("Portal fixture missing");
    expect(feeSummary({ ...student, fees: [item] })).toMatchObject({ total: 600, paidTotal: 400 });
  });
  it("pending reservations prevent a second collection exceeding remaining 600", () => {
    const inv = invoice();
    collect(inv.id, 400);
    expect(collect(inv.id, 601).error).toMatch(/pending/);
    expect(collect(inv.id, 600).payment?.total).toBe(600);
  });
  it("rejection restores collection availability without marking the invoice paid", () => {
    const inv = invoice(),
      id = paymentId(collect(inv.id));
    expect(fees.decidePayment(id, "Rejected", "EMP-000")).toBeNull();
    expect(balanceOf(inv)).toMatchObject({ paid: 0, due: 1000, pending: 0, collectible: 1000 });
  });
  it("Accountant cannot approve even another employee's collection", () => {
    const inv = invoice(),
      id = paymentId(collect(inv.id, 1000, "EMP-000"));
    expect(fees.decidePayment(id, "Approved", "EMP-014")).toMatch(/permission/);
    expect(getFees().payments.find((p) => p.id === id)?.status).toBe("Pending");
  });
  it("Chairman cannot approve or reject their own collection", () => {
    const inv = invoice(),
      id = paymentId(collect(inv.id, 1000, "EMP-000"));
    expect(fees.decidePayment(id, "Approved", "EMP-000")).toMatch(/Another approver/);
    expect(fees.decidePayment(id, "Rejected", "EMP-000")).toMatch(/Another approver/);
  });
  it("does not allow a decided payment to be changed", () => {
    const id = paymentId(collect(invoice().id));
    fees.decidePayment(id, "Approved", "EMP-000");
    expect(fees.decidePayment(id, "Rejected", "EMP-000")).toMatch(/already decided/);
    expect(getFees().payments.find((p) => p.id === id)?.status).toBe("Approved");
  });
  it("requires an identified permitted collector and ignores forged display names", () => {
    const inv = invoice();
    expect(collect(inv.id, 1000, "missing").error).toMatch(/permission/);
    const payment = collect(inv.id).payment;
    expect(payment?.collectedById).toBe("EMP-014");
    expect(payment?.collectedBy).toBe(getEmployee("EMP-014")?.name);
  });
  it("prevents duplicate lines and non-finite collection amounts", () => {
    const inv = invoice();
    expect(collect(inv.id, Number.NaN).error).toMatch(/valid/);
    expect(
      fees.collect({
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
      }).error,
    ).toMatch(/Duplicate/);
  });
  it("cannot delete an invoice with pending collected money", () => {
    const inv = invoice();
    collect(inv.id);
    expect(fees.removeInvoice(inv.id, "EMP-000")).toMatch(/already collected/);
  });
  it("uses the Chairman-set approval limit for Senior Head Accountant", () => {
    const base = getEmployee("EMP-002");
    if (!base) throw new Error("Employee missing");
    hr.upsertEmployee({ ...base, role: "head_accountant" });
    hr.setFinanceLimit(999);
    const id = paymentId(collect(invoice().id));
    expect(fees.decidePayment(id, "Approved", "EMP-002")).toMatch(/Chairman/);
    hr.setFinanceLimit(1000);
    expect(fees.decidePayment(id, "Approved", "EMP-002")).toBeNull();
  });
});
