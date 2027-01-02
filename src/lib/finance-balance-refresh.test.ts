import { beforeEach, describe, expect, it, vi } from "vitest";
import { freshStorage } from "./test-helpers";

// The balance cards read the cash book again whenever the store says a write may have moved money.
const write = vi.fn(async () => ({ ok: true }));
vi.mock("./finance-entries.functions", () => ({
  createTransferFn: write,
  createMoneyEntryFn: write,
  decideMoneyEntryFn: write,
  listMoneyEntriesFn: async () => [],
  listTransfersFn: async () => [],
}));
vi.mock("./finance-petty-bills.functions", () => ({ settlePettyFn: write }));
vi.mock("./finance-state.functions", () => ({
  loadFinanceStateFn: async () => ({
    opening: { Cash: 0, Bank: 0, Other: 0 },
    petty: [],
    bills: [],
    karz: [],
    budgets: [],
  }),
}));

beforeEach(() => void freshStorage());

describe("balances after a write", () => {
  it("a transfer, an approval and a petty cash settlement each ask for a new read", async () => {
    const store = await import("./finance-store");
    const heard = vi.fn();
    store.ledgerWrites.subscribe(heard);
    await store.submitServerTransfer({
      date: "2026-02-01",
      from: "Cash",
      to: "Bank",
      amount: 10,
      note: "",
    });
    expect(store.ledgerWrites.count()).toBe(1);
    await store.decideServerEntry("IN-1", "Approved");
    await store.settlePetty("PA-1");
    write.mockRejectedValueOnce(new Error("connection dropped"));
    await store.settlePetty("PA-1");
    expect(store.ledgerWrites.count()).toBe(4);
    expect(heard).toHaveBeenCalledTimes(4);
  });
});
