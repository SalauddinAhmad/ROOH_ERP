import { describe, expect, it, vi } from "vitest";

// How the store screens talk to the server. The server itself is tested in ops.server.test.ts.
// All values are made up.
const server = vi.hoisted(() => ({
  opsDataFn: vi.fn(async () => null),
  recordDealFn: vi.fn(),
  recordDealPaymentFn: vi.fn(),
}));
vi.mock("./ops.functions", () => server);

const { trade } = await import("./ops-client");

const sale = {
  kind: "Sale" as const,
  partyId: "CU-10001",
  day: "2026-06-10",
  lines: [{ productId: "PR-10001", description: "", qty: 2, price: 50, discount: 0 }],
  extraDiscount: 0,
  discType: "৳" as const,
  paid: 100,
  account: "Cash" as const,
};

describe("store client", () => {
  it("retries an unconfirmed sale with the same key and reports success only after ok", async () => {
    server.recordDealFn.mockRejectedValueOnce(new Error("offline"));
    expect(await trade.saveDeal(sale)).toEqual({ error: expect.stringMatching(/did not confirm/) });
    server.recordDealFn.mockResolvedValueOnce({ ok: true, id: "SL-10001" });
    expect(await trade.saveDeal(sale)).toEqual({ id: "SL-10001" });
    const [first, second] = server.recordDealFn.mock.calls.map((c) => c[0].data.idempotencyKey);
    expect(second).toBe(first);
    // The screen is read again after each attempt, saved or not.
    expect(server.opsDataFn).toHaveBeenCalledTimes(2);
  });

  it("shows the server's refusal and never calls the server for an impossible bill", async () => {
    server.recordDealFn.mockClear();
    server.recordDealFn.mockResolvedValueOnce({ ok: false, message: "Not enough stock" });
    expect(await trade.saveDeal(sale)).toEqual({ error: "Not enough stock" });
    // 2 × ৳50 = ৳100, so ৳101 paid is refused before anything is sent.
    expect(await trade.saveDeal({ ...sale, paid: 101 })).toEqual({
      error: "Paid amount must be between 0 and the total",
    });
    expect(server.recordDealFn).toHaveBeenCalledTimes(1);
  });

  it("says a replayed payment was already recorded, not that it was paid again", async () => {
    server.recordDealPaymentFn.mockRejectedValueOnce(new Error("offline"));
    await trade.payDeal("SL-10001", 40, "Cash");
    server.recordDealPaymentFn.mockResolvedValueOnce({ ok: true, id: "DP-1", replayed: true });
    expect(await trade.payDeal("SL-10001", 40, "Cash")).toMatch(/already saved earlier/);
    const [first, second] = server.recordDealPaymentFn.mock.calls.map(
      (c) => c[0].data.idempotencyKey,
    );
    expect(second).toBe(first);
  });
});
