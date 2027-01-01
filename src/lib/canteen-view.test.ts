import { describe, it, expect } from "vitest";
import { canteenView, refundDrawerProblem, type CanteenData } from "./canteen-view";
import { shiftTotals, walletBalance } from "./canteen-store";

const shift = {
  id: "SHIFT-1",
  byId: "EMP-101",
  openedAt: "2026-12-01T04:00:00.000Z",
  opening: 100,
};

const sale = (id: string, byId: string, at: string, total: number, mode = "Cash") => ({
  id,
  day: "2026-12-01",
  personId: "",
  studentId: null,
  mode,
  total,
  tendered: total,
  change: 0,
  refunded: false,
  byId,
  at,
  lines: [],
});

const data: CanteenData = {
  ok: true,
  moneyView: true,
  serverNow: "2026-12-01T06:00:00.000Z",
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
    },
  ],
  sales: [
    sale("SALE-0", "EMP-101", "2026-12-01T03:00:00.000Z", 999),
    sale("SALE-1", "EMP-101", "2026-12-01T04:10:00.000Z", 80),
    sale("SALE-2", "EMP-102", "2026-12-01T04:11:00.000Z", 40),
    sale("SALE-3", "EMP-101", "2026-12-01T04:12:00.000Z", 20, "Wallet"),
  ],
  refunds: [],
};

describe("canteen server view", () => {
  it("places only this cashier's transactions made during the shift into it", () => {
    const s = canteenView(data, [shift], 0);
    // Opening 100 + cash sale 80 + top-up 200. The 03:00 sale, the other cashier and the wallet
    // sale are not in the drawer.
    expect(shiftTotals(s.shifts[0]!, s).expected).toBe(380);
    expect(walletBalance("EMP-014", s)).toBe(200);
    expect(s.sales.map((x) => x.id)).toEqual(["SALE-3", "SALE-2", "SALE-1", "SALE-0"]);
  });

  it("corrects for a browser clock that is ten minutes behind the server", () => {
    const behind = { ...shift, openedAt: "2026-12-01T04:05:00.000Z" };
    const s = canteenView(data, [behind], 10 * 60_000);
    // The shift really opened at 04:15 server time, so only the 04:20 top-up is in it.
    expect(shiftTotals(s.shifts[0]!, s).expected).toBe(300);
  });

  it("refuses a cash refund the drawer cannot pay, and one without a shift", () => {
    const s = canteenView(data, [shift], 0);
    expect(refundDrawerProblem(s, "SALE-1", "EMP-101")).toBeNull();
    expect(refundDrawerProblem(s, "SALE-0", "EMP-101")).toBe("Not enough cash in the refund shift");
    expect(refundDrawerProblem(s, "SALE-1", "EMP-102")).toBe("Open your shift to process a refund");
  });
});
