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
vi.mock("./finance-entries.functions", () => ({
  createMoneyEntryFn: server("money-create"),
  decideMoneyEntryFn: server("money-decide"),
  listMoneyEntriesFn: async () => [],
  listTransfersFn: async () => [],
}));
vi.mock("./finance-state.functions", () => ({
  saveBudgetFn: async (args: { data: { idempotencyKey?: string } }) => ({
    ...(await server("budget-save")(args)),
    id: "BG-1",
  }),
  submitBudgetFn: server("budget-submit"),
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

  it("an income retry after a dropped connection reuses the key, so one row is written", async () => {
    const { submitServerIncome } = await import("./finance-store");
    const income = {
      date: "2026-02-01",
      account: "Cash" as const,
      head: "Tuition",
      studentId: "S-100",
      note: "Feb tuition",
      amount: 1200,
      qty: 1,
      campus: "Uttara",
      receivedBy: "emp-3",
    };
    state.next = [{ ok: true, message: "throw" }];
    const first = await submitServerIncome(income as never);
    expect(first.ok).toBe(false);
    const retry = await submitServerIncome(income as never);
    expect(retry.ok).toBe(true);
    expect(calls.filter((c) => c.fn === "money-create")).toHaveLength(2);
    expect(calls[0]!.key).toMatch(/^[0-9a-f]{32}$/);
    expect(calls[1]!.key).toBe(calls[0]!.key);
  });

  it("a finished income entry frees its key, so the next identical entry is a new row", async () => {
    const { submitServerExpense } = await import("./finance-store");
    const expense = {
      date: "2026-02-02",
      account: "Cash" as const,
      head: "Utilities",
      subHead: "Electricity",
      description: "Feb bill",
      to: "DESCO",
      type: "Operating" as const,
      amount: 900,
      campus: "Uttara",
    };
    await submitServerExpense(expense as never);
    await submitServerExpense(expense as never);
    expect(calls.filter((c) => c.fn === "money-create")).toHaveLength(2);
    expect(calls[0]!.key).not.toBe(calls[1]!.key);
  });

  it("a budget keeps its key until it is both saved and sent", async () => {
    const { saveBudget } = await import("./finance-store");
    const budget = {
      program: "Sports day",
      guests: 5,
      campus: "Uttara",
      date: "2026-02-01",
      lines: [{ purpose: "Food", unit: 100, qty: 5, details: "", remark: "" }],
      submit: true,
    };
    state.next = [{ ok: true }, { ok: true, message: "throw" }];
    expect((await saveBudget(budget)).ok).toBe(false);
    expect((await saveBudget(budget)).ok).toBe(true);
    const saves = calls.filter((c) => c.fn === "budget-save");
    expect(saves[1]!.key).toBe(saves[0]!.key);
    expect(saves[0]!.key).toMatch(/^[0-9a-f]{32}$/);
    await saveBudget(budget);
    expect(calls.filter((c) => c.fn === "budget-save")[2]!.key).not.toBe(saves[0]!.key);
  });
});
