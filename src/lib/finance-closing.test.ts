import { beforeEach, describe, expect, test, vi } from "vitest";
import { seedStaff, staffFixture } from "./test-fixtures";

vi.mock("./finance-fees.functions", async () =>
  (await import("./test-fee-server")).feeServerMock(),
);
const memory = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => {
      memory.set(key, value);
    },
    removeItem: (key: string) => {
      memory.delete(key);
    },
  },
});
beforeEach(() => {
  memory.clear();
  // Opening balances are demo-free now, so this test writes its own: Cash 50,000 and Bank 250,000.
  memory.set(
    "rooh-finance-store-v1",
    JSON.stringify({ opening: { Cash: 50000, Bank: 250000, Other: 0 } }),
  );
  vi.resetModules();
});

async function setup() {
  const hr = await import("./hr-store");
  await seedStaff([
    staffFixture("EMP-HEAD", "head_accountant"),
    staffFixture("EMP-014", "accountant"),
  ]);
  const store = await import("./finance-store");
  return { ...store, ...hr };
}

describe("accounting controls", () => {
  test("Accountant cannot approve even if approval permission is enabled", async () => {
    const { hr, approvalCheck, getEmployee } = await setup();
    hr.setRolePerm("accountant", "finance.approve", true);
    const employee = getEmployee("EMP-014");
    if (!employee) throw new Error("Missing accountant");
    expect(approvalCheck(employee, 100)).not.toBeNull();
  });
  test("Accountant cannot delete even if delete permission is granted", async () => {
    const { deletionCheck, hr } = await setup();
    hr.setRolePerm("accountant", "finance.delete", true);
    expect(deletionCheck("EMP-014")).not.toBeNull();
  });
  test("Accountant cannot delete suppliers", async () => {
    await setup();
    const { ops, getOps } = await import("./ops-store");
    expect(
      ops.addSupplier({
        category: "Stationery",
        name: "Pen House",
        phone: "01812345678",
        email: "pen@house.test",
        location: "Dhaka",
        poc: "",
        pocPhone: "",
      }).ok,
    ).toBe(true);
    const supplierId = getOps().suppliers[0]?.id ?? "";
    expect(ops.removeSupplier(supplierId, "EMP-014").ok).toBe(false);
    expect(getOps().suppliers.some((s) => s.id === supplierId)).toBe(true);
  });
  test("Accountant cannot close the month", async () => {
    const { finance } = await setup();
    expect(finance.closeMonth("2020-01", "EMP-014").ok).toBe(false);
  });
  test("reconciliation preserves discrepancy and ledger balance", async () => {
    const { finance, getFinance } = await setup();
    expect(
      finance.reconcile({
        account: "Cash",
        date: "2020-01-31",
        statement: 49900,
        adjustment: 0,
        note: "Cash count",
        byId: "EMP-HEAD",
      }).ok,
    ).toBe(true);
    expect(getFinance().reconciliations[0]?.difference).toBe(-100);
    expect(getFinance().opening.Cash).toBe(50000);
    expect(finance.closeMonth("2020-01", "EMP-HEAD").ok).toBe(false);
  });
  test("month closing requires all accounts then saves balances and locks backdated entries", async () => {
    const { finance, getFinance, monthSummary } = await setup();
    expect(finance.closeMonth("2020-01", "EMP-HEAD").ok).toBe(false);
    for (const r of monthSummary("2020-01"))
      expect(
        finance.reconcile({
          account: r.account,
          date: "2020-01-31",
          statement: r.closing,
          adjustment: 0,
          note: "Statement",
          byId: "EMP-HEAD",
        }).ok,
      ).toBe(true);
    expect(finance.closeMonth("2020-01", "EMP-HEAD").ok).toBe(true);
    expect(getFinance().closes[0]?.accounts.find((a) => a.account === "Bank")?.closing).toBe(
      250000,
    );
    expect(
      finance.addIncome({
        kind: "General",
        date: "2020-01-15",
        head: "Donation",
        studentId: "",
        qty: 1,
        amount: 100,
        account: "Cash",
        campus: "Main",
        note: "",
        receivedBy: "Office",
        byId: "EMP-014",
      }).ok,
    ).toBe(false);
    expect(finance.closeMonth("2020-01", "EMP-HEAD").ok).toBe(false);
  });
});
