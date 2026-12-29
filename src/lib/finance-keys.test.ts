import { describe, it, expect, vi, beforeEach } from "vitest";

// The store sends one idempotency key per identical pending request. These tests stub the server
// calls and check the key a retry sends, and that a finished request frees its key.
const calls: Array<{ fn: string; key: string | undefined; ok: boolean }> = [];
const state = { next: [] as Array<{ ok: boolean; message?: string }> };

function server(fn: string) {
  return async (args: { data: { idempotencyKey?: string } }) => {
    const r = state.next.shift() ?? { ok: true };
    calls.push({ fn, key: args.data.idempotencyKey, ok: r.ok });
    if (r.message === "throw") throw new Error("connection dropped");
    return r;
  };
}

vi.mock("./finance-petty-bills.functions", () => ({
  assignPettyFn: server("assign"),
  addPettyLineFn: server("line"),
  settlePettyFn: server("settle"),
  addBillFn: server("bill"),
  payBillFn: server("pay"),
}));
vi.mock("./finance-karz.functions", () => ({
  requestKarzFn: server("karz-request"),
  signKarzFn: server("karz-sign"),
  disburseKarzFn: server("karz-disburse"),
  repayKarzFn: server("karz-repay"),
}));
vi.mock("./finance-state.functions", () => ({
  loadFinanceStateFn: async () => ({
    opening: { Cash: 0, Bank: 0, Other: 0 },
    petty: [],
    bills: [],
    karz: [],
    budgets: [],
  }),
}));

const assignInput = { empId: "emp-3", date: "2026-02-01", assigned: 500 };

describe("finance store idempotency keys", () => {
  beforeEach(() => {
    calls.length = 0;
    state.next = [];
  });

  it("a retry after a dropped connection sends the same key", async () => {
    const { assignPetty } = await import("./finance-store");
    state.next = [{ ok: true, message: "throw" }];
    const first = await assignPetty(assignInput);
    expect(first.ok).toBe(false);
    const retry = await assignPetty(assignInput);
    expect(retry.ok).toBe(true);
    expect(calls.map((c) => c.key)).toHaveLength(2);
    expect(calls[0]!.key).toMatch(/^[0-9a-f]{32}$/);
    expect(calls[1]!.key).toBe(calls[0]!.key);
  });

  it("a finished request frees its key, so the same amount again is a new payment", async () => {
    const { assignPetty } = await import("./finance-store");
    await assignPetty(assignInput);
    await assignPetty(assignInput);
    expect(calls).toHaveLength(2);
    expect(calls[0]!.key).not.toBe(calls[1]!.key);
  });

  it("a changed amount never reuses the old key", async () => {
    const { assignPetty } = await import("./finance-store");
    state.next = [{ ok: false, message: "refused" }];
    await assignPetty(assignInput);
    await assignPetty({ ...assignInput, assigned: 600 });
    expect(calls[0]!.key).not.toBe(calls[1]!.key);
  });
});
