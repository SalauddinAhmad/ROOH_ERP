import { describe, it, expect } from "vitest";
import { canteenView, customerOf, type CanteenData } from "./canteen-view";
import { shiftTotals, walletBalance } from "./canteen-store";

const sale = (id: string, shiftId: string | null, total: number, mode = "Cash") => ({
  id,
  day: "2026-12-01",
  personId: "",
  studentId: null,
  mode,
  total,
  tendered: total,
  change: 0,
  refunded: false,
  byId: "EMP-101",
  at: "2026-12-01T04:10:00.000Z",
  shiftId,
  lines: [],
});

const data: CanteenData = {
  ok: true,
  moneyView: true,
  customers: [{ id: "STU-001", name: "Amina", kind: "Student" }],
  shifts: [
    {
      id: "SHIFT-1",
      cashierId: "EMP-101",
      opening: 100,
      openedAt: "2026-12-01T04:00:00.000Z",
      closedAt: null,
      counted: null,
      expected: null,
      difference: null,
      note: "",
      settlementStatus: "None",
      settlementRef: null,
    },
  ],
  items: [],
  moves: [],
  wallets: [],
  entries: [
    {
      id: "TOPUP-1",
      personId: "EMP-014",
      kind: "Recharge",
      amount: 200,
      ref: "R-1",
      byId: "EMP-101",
      at: "2026-12-01T04:20:00.000Z",
      shiftId: "SHIFT-1",
    },
  ],
  sales: [
    sale("SALE-0", null, 999),
    sale("SALE-1", "SHIFT-1", 80),
    sale("SALE-2", "SHIFT-2", 40),
    sale("SALE-3", "SHIFT-1", 20, "Wallet"),
  ],
  refunds: [],
};

describe("canteen server view", () => {
  it("finds a counter customer by ID in any case, and nobody for an unknown ID", () => {
    expect(customerOf(data.customers, " stu-001 ")?.name).toBe("Amina");
    expect(customerOf(data.customers, "STU-002")).toBeNull();
    expect(customerOf(data.customers, "")).toBeNull();
  });

  it("counts only the rows the server wrote against the shift", () => {
    const s = canteenView(data);
    // Opening 100 + cash sale 80 + top-up 200. The sale without a shift, the other shift's sale and
    // the wallet sale are not in this drawer.
    expect(shiftTotals(s.shifts[0]!, s).expected).toBe(380);
    expect(walletBalance("EMP-014", s)).toBe(200);
    expect(s.sales.map((x) => x.id)).toEqual(["SALE-3", "SALE-2", "SALE-1", "SALE-0"]);
    expect(s.shifts[0]?.closedAt).toBeUndefined();
    expect(s.shifts[0]?.financeRef).toBeUndefined();
  });
});
