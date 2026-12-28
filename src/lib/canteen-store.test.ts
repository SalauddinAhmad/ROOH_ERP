import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { seedStaff, staffFixture } from "./test-fixtures";
const memory = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => memory.set(k, v),
    removeItem: (k: string) => memory.delete(k),
  },
});
const { canteen, getCanteen, walletBalance, __resetCanteen, shiftTotals } =
  await import("./canteen-store");
const { hr, __resetHR, getEmployee } = await import("./hr-store");
const cashier = "EMP-014",
  boss = "EMP-000",
  student = "RIS-2026-001";
beforeAll(async () => {
  // Student records are not reset between tests, so the one student is admitted once.
  const { students } = await import("./student-store");
  const error = students.admit({
    id: student,
    firstName: "Test",
    lastName: "Student",
    branchId: "BR-1",
    buildingId: "BL-1",
    session: "2026-2027",
    className: "Class 4",
    section: "A",
    house: "Al-Fajr",
    hand: "Right Hand",
    dob: "2016-01-01",
    gender: "Female",
    nationality: "Bangladeshi",
    religion: "Islam",
    birthCert: "",
    fatherName: "Test Father",
    fatherPhone: "01711111111",
    motherName: "Test Mother",
    motherPhone: "01722222222",
    address: "Uttara, Dhaka",
    status: "Active",
    admittedOn: "2026-01-05",
  });
  if (error) throw new Error(error);
});
beforeEach(async () => {
  memory.clear();
  __resetHR();
  __resetCanteen();
  await seedStaff([
    staffFixture(boss, "super_admin"),
    staffFixture("EMP-001", "teacher"),
    staffFixture(cashier, "accountant"),
  ]);
  for (const p of [
    "module.canteen",
    "canteen.sell",
    "canteen.wallet",
    "canteen.stock",
    "canteen.reports",
  ] as const)
    hr.setRolePerm("accountant", p, true);
  // Stock starts at zero, so each menu item gets 30 units through the store's own receipt move.
  for (const item of getCanteen().items)
    expect(canteen.move(item.id, "Receive", 30, "STORE-OPENING", boss).ok).toBe(true);
});
afterEach(() => vi.useRealTimers());
function setup() {
  expect(canteen.open(cashier, 100).ok).toBe(true);
}
describe("Hybrid cash and ID-wallet live POS", () => {
  it("cash sale deducts exact finished-food stock and returns change", () => {
    setup();
    expect(canteen.checkout([{ itemId: "FOOD-001", qty: 2 }], "Cash", "", 200, cashier).ok).toBe(
      true,
    );
    expect(getCanteen().items[0]?.stock).toBe(28);
    expect(getCanteen().sales[0]?.total).toBe(160);
    expect(getCanteen().sales[0]?.change).toBe(40);
  });
  it("student wallet recharge and purchase stay keyed by Student ID", () => {
    setup();
    canteen.recharge(student, 200, "R-1", cashier);
    expect(
      canteen.checkout([{ itemId: "FOOD-001", qty: 1 }], "Wallet", student, 0, cashier).ok,
    ).toBe(true);
    expect(walletBalance(student)).toBe(120);
    expect(getCanteen().sales[0]?.studentId).toBe(student);
    expect(getCanteen().entries[0]?.studentId).toBe(student);
  });
  it("Employee ID wallet is separate from student identity", () => {
    setup();
    canteen.recharge(cashier, 100, "E-1", cashier);
    expect(
      canteen.checkout([{ itemId: "FOOD-004", qty: 1 }], "Wallet", cashier, 0, cashier).ok,
    ).toBe(true);
    expect(walletBalance(cashier)).toBe(80);
    expect(getCanteen().sales[0]?.studentId).toBeUndefined();
  });
  it("insufficient wallet leaves stock, sales and balance unchanged", () => {
    setup();
    const before = JSON.stringify(getCanteen());
    expect(
      canteen.checkout([{ itemId: "FOOD-002", qty: 1 }], "Wallet", student, 0, cashier).ok,
    ).toBe(false);
    expect(JSON.stringify(getCanteen())).toBe(before);
  });
  it("no overselling finished-food stock", () => {
    setup();
    expect(canteen.checkout([{ itemId: "FOOD-001", qty: 31 }], "Cash", "", 3000, cashier).ok).toBe(
      false,
    );
    expect(getCanteen().items[0]?.stock).toBe(30);
  });
  it("duplicate cart rows cannot bypass available stock", () => {
    setup();
    expect(
      canteen.checkout(
        [
          { itemId: "FOOD-001", qty: 20 },
          { itemId: "FOOD-001", qty: 20 },
        ],
        "Cash",
        "",
        4000,
        cashier,
      ).ok,
    ).toBe(false);
  });
  it("recharge receipt references are unique", () => {
    setup();
    canteen.recharge(student, 100, "TOP-1", cashier);
    expect(canteen.recharge(student, 100, "top-1", cashier).ok).toBe(false);
    expect(walletBalance(student)).toBe(100);
  });
  it("cash shift is required before live counter sale", () => {
    expect(canteen.checkout([{ itemId: "FOOD-001", qty: 1 }], "Cash", "", 80, cashier).ok).toBe(
      false,
    );
  });
  it("wallet freeze blocks deductions", () => {
    setup();
    canteen.recharge(student, 200, "R-2", cashier);
    canteen.control(student, true, 0, [], cashier);
    expect(
      canteen.checkout([{ itemId: "FOOD-001", qty: 1 }], "Wallet", student, 0, cashier).ok,
    ).toBe(false);
    expect(walletBalance(student)).toBe(200);
  });
  it.each([
    ["in the afternoon", "2026-12-26T09:00:00Z"],
    ["after midnight in Dhaka", "2026-12-26T19:05:00Z"],
  ])("daily limit rejects spending above that exact limit %s", (_, now) => {
    vi.useFakeTimers({ now: new Date(now) });
    setup();
    canteen.recharge(student, 200, "R-3", cashier);
    canteen.control(student, false, 100, [], cashier);
    canteen.checkout([{ itemId: "FOOD-001", qty: 1 }], "Wallet", student, 0, cashier);
    expect(
      canteen.checkout([{ itemId: "FOOD-003", qty: 1 }], "Wallet", student, 0, cashier).ok,
    ).toBe(false);
    expect(walletBalance(student)).toBe(120);
  });
  it("blocked menu items apply even to identified cash purchases", () => {
    setup();
    canteen.control(student, false, 0, ["FOOD-001"], cashier);
    expect(
      canteen.checkout([{ itemId: "FOOD-001", qty: 1 }], "Cash", student, 80, cashier).ok,
    ).toBe(false);
  });
  it("cash received must cover total", () => {
    setup();
    expect(canteen.checkout([{ itemId: "FOOD-001", qty: 1 }], "Cash", "", 79, cashier).ok).toBe(
      false,
    );
  });
});
describe("Inventory and controlled reversals", () => {
  it("standard receipts, waste and physical counts update stock", () => {
    canteen.move("FOOD-001", "Receive", 10, "STORE-1", cashier);
    expect(getCanteen().items[0]?.stock).toBe(40);
    canteen.move("FOOD-001", "Waste", 3, "Expired", cashier);
    expect(getCanteen().items[0]?.stock).toBe(37);
    canteen.move("FOOD-001", "Count", 12, "Physical count", cashier);
    expect(getCanteen().items[0]?.stock).toBe(12);
    expect(getCanteen().moves[0]?.qty).toBe(-25);
  });
  it("waste cannot make stock negative", () => {
    expect(canteen.move("FOOD-001", "Waste", 31, "Expired", cashier).ok).toBe(false);
    expect(getCanteen().items[0]?.stock).toBe(30);
  });
  it("the collector cannot approve their own refund", () => {
    setup();
    const sale = canteen.checkout([{ itemId: "FOOD-001", qty: 1 }], "Cash", "", 80, cashier);
    if (!sale.ok || !sale.id) throw new Error("sale missing");
    canteen.requestRefund(sale.id, "Wrong item", true, cashier);
    hr.setRolePerm("accountant", "canteen.refund", true);
    expect(canteen.decideRefund(getCanteen().refunds[0]?.id ?? "", true, cashier).ok).toBe(false);
    expect(getCanteen().sales[0]?.refunded).toBe(false);
  });
  it("independent approval reverses wallet exactly once and optionally restocks", () => {
    setup();
    canteen.open(boss, 0);
    canteen.recharge(student, 100, "R-4", cashier);
    const sale = canteen.checkout([{ itemId: "FOOD-001", qty: 1 }], "Wallet", student, 0, cashier);
    if (!sale.ok || !sale.id) throw new Error("sale missing");
    canteen.requestRefund(sale.id, "Wrong item", true, cashier);
    const id = getCanteen().refunds[0]?.id ?? "";
    expect(canteen.decideRefund(id, true, boss).ok).toBe(true);
    expect(walletBalance(student)).toBe(100);
    expect(getCanteen().items[0]?.stock).toBe(30);
    expect(canteen.decideRefund(id, true, boss).ok).toBe(false);
    expect(walletBalance(student)).toBe(100);
  });
  it("cash reconciliation separates opening float, wallet deposits and sales", () => {
    setup();
    canteen.recharge(student, 200, "R-5", cashier);
    canteen.checkout([{ itemId: "FOOD-001", qty: 1 }], "Cash", "", 100, cashier);
    canteen.checkout([{ itemId: "FOOD-001", qty: 1 }], "Wallet", student, 0, cashier);
    const shift = getCanteen().shifts[0];
    if (!shift) throw new Error("shift missing");
    expect(shiftTotals(shift)).toEqual({
      cashSales: 80,
      recharges: 200,
      refunds: 0,
      expected: 380,
      net: 280,
    });
    expect(canteen.close(cashier, 379, "").ok).toBe(false);
    expect(canteen.close(cashier, 380, "").ok).toBe(true);
  });
  it("role permissions are checked at store mutations", () => {
    const teacher = getEmployee("EMP-001");
    expect(teacher?.role).toBe("teacher");
    expect(canteen.open("EMP-001", 0).ok).toBe(false);
    expect(canteen.move("FOOD-001", "Receive", 1, "STORE-2", "EMP-001").ok).toBe(false);
  });
});
