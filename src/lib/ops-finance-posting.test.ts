import { beforeEach, describe, expect, it, vi } from "vitest";
import { freshStorage } from "./test-helpers";
import { today } from "./dates";

// The Finance server functions are replaced: these tests check the ops side only. Finance must accept
// a posting before the sale, purchase or payment is saved locally, and each posting carries a key.
const calls = vi.hoisted(() => ({
  create: vi.fn(),
  decide: vi.fn(),
  transfer: vi.fn(),
  list: vi.fn(),
  listTransfers: vi.fn(),
}));
vi.mock("./finance-entries.functions", () => ({
  createMoneyEntryFn: calls.create,
  decideMoneyEntryFn: calls.decide,
  createTransferFn: calls.transfer,
  listMoneyEntriesFn: calls.list,
  listTransfersFn: calls.listTransfers,
}));

beforeEach(() => {
  freshStorage();
  vi.clearAllMocks();
  calls.create.mockResolvedValue({ ok: true });
  calls.list.mockResolvedValue([]);
  calls.listTransfers.mockResolvedValue([]);
});

const party = {
  address: "Dhaka",
  deliveryAddress: "",
  mobile: "01712345678",
  whatsapp: "",
  district: "",
  email: "",
  policeStation: "",
  notes: "",
};

async function setup() {
  const { ops, getOps } = await import("./ops-store");
  const customer = ops.addParty("customers", { ...party, name: "Walk-in Shop" });
  const vendor = ops.addParty("vendors", {
    ...party,
    name: "Paper House",
    mobile: "01812345680",
    email: "paper@vendor.test",
  });
  ops.addProduct({ name: "A4 Paper", description: "80gsm", buy: 0, sell: 500, reorder: 1 });
  const product = getOps().products.find((p) => p.name === "A4 Paper")!;
  // Stock in: a purchase with nothing paid, so no Finance posting.
  const stock = await ops.saveDeal({
    kind: "Purchase",
    partyId: (vendor as { id: string }).id,
    date: today(),
    lines: [{ productId: product.id, description: "", qty: 5, price: 400, discount: 0 }],
    extraDiscount: 0,
    discType: "%",
    paid: 0,
    account: "Cash",
    byId: "EMP-000",
  });
  expect(stock.ok).toBe(true);
  return { ops, getOps, customerId: (customer as { id: string }).id, productId: product.id };
}

const sale = (customerId: string, productId: string, paid: number) => ({
  kind: "Sale" as const,
  partyId: customerId,
  date: today(),
  lines: [{ productId, description: "", qty: 2, price: 500, discount: 0 }],
  extraDiscount: 0,
  discType: "%" as const,
  paid,
  account: "Cash" as const,
  byId: "EMP-000",
});

describe("Ops postings go to Finance first", () => {
  it("a sale is not saved and no stock moves when Finance refuses the payment", async () => {
    const { ops, getOps, customerId, productId } = await setup();
    calls.create.mockResolvedValueOnce({ ok: false, message: "Account is closed" });
    const deals = getOps().deals.length;

    const r = await ops.saveDeal(sale(customerId, productId, 1000));

    expect(r).toEqual({ ok: false, error: "Account is closed" });
    expect(getOps().deals).toHaveLength(deals);
    expect(getOps().products.find((p) => p.id === productId)!.qty).toBe(5);
  });

  it("a paid sale posts once with the key it was given and then reduces stock", async () => {
    const { ops, getOps, customerId, productId } = await setup();

    const r = await ops.saveDeal(sale(customerId, productId, 1000), "KEY-SALE-1");

    expect(r.ok).toBe(true);
    expect(calls.create).toHaveBeenCalledTimes(1);
    const sent = calls.create.mock.calls[0]![0].data;
    expect(sent.idempotencyKey).toBe("KEY-SALE-1");
    expect(sent.kind).toBe("income");
    expect(sent.amount).toBe(1000);
    expect(getOps().products.find((p) => p.id === productId)!.qty).toBe(3);
  });

  it("a payment on a deal is keyed to the deal and how many payments it already has", async () => {
    const { ops, customerId, productId } = await setup();
    const unpaid = await ops.saveDeal(sale(customerId, productId, 0));
    const dealId = (unpaid as { id: string }).id;
    expect(calls.create).not.toHaveBeenCalled();

    const r = await ops.payDeal(dealId, 400, "EMP-000");

    expect(r.ok).toBe(true);
    expect(calls.create.mock.calls[0]![0].data.idempotencyKey).toBe(`pay:${dealId}:0`);
  });
});
