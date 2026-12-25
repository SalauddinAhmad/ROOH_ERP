import { describe, expect, it } from "vitest";
import { closeJanuary2020 } from "./test-helpers";

const mem = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  },
});
const { ops, getOps } = await import("./ops-store");

const v = {
  name: "Shop A",
  address: "Dhaka",
  deliveryAddress: "",
  mobile: "01712345678",
  whatsapp: "",
  district: "",
  email: "a@b.co",
  policeStation: "",
  notes: "",
};

describe("Vendors & suppliers edit/delete", () => {
  it("edits a vendor without duplicate mobile clash and deletes unused", () => {
    const r = ops.addParty("vendors", v);
    expect(r.ok).toBe(true);
    const id = (r as { id: string }).id;
    expect(ops.addParty("vendors", { ...v, name: "Shop B" }, id).ok).toBe(true);
    expect(getOps().vendors.find((x) => x.id === id)!.name).toBe("Shop B");
    expect(ops.addParty("vendors", { ...v, mobile: "01712345679" }).ok).toBe(true);
    expect(ops.addParty("vendors", v, "nope").ok).toBe(false);
    expect(ops.removeParty("vendors", id, "EMP-000").ok).toBe(true);
    expect(getOps().vendors.some((x) => x.id === id)).toBe(false);
  });
  it("edits a supplier, blocks name clash", () => {
    const s = getOps().suppliers[0]!;
    const { id, ...rest } = s;
    expect(ops.addSupplier({ ...rest, location: "Banani" }, id).ok).toBe(true);
    expect(getOps().suppliers.find((x) => x.id === id)!.location).toBe("Banani");
    expect(ops.addSupplier({ ...rest, name: getOps().suppliers[1]!.name }, id).ok).toBe(false);
    expect(ops.removeSupplier(id, "EMP-000").ok).toBe(true);
  });
});

describe("Products & routes edit/delete", () => {
  it("edits a product, blocks duplicate name, deletes only unused empty products", () => {
    const [a, b] = getOps().products;
    expect(
      ops.editProduct(a!.id, { name: "A4 Paper", description: "80gsm", sell: 500, reorder: 5 }).ok,
    ).toBe(true);
    expect(getOps().products.find((x) => x.id === a!.id)!.sell).toBe(500);
    expect(ops.editProduct(a!.id, { name: b!.name, description: "", sell: 1, reorder: 1 }).ok).toBe(
      false,
    );
    expect(ops.removeProduct(a!.id, "EMP-000").ok).toBe(false); // has stock
    expect(ops.addProduct({ name: "Glue", description: "", buy: 0, sell: 20, reorder: 1 }).ok).toBe(
      true,
    );
    const g = getOps().products.find((x) => x.name === "Glue")!;
    expect(ops.removeProduct(g.id, "EMP-000").ok).toBe(true);
  });
  it("blocks deleting a route with riders", () => {
    const r = getOps().routes[0]!;
    getOps().members.push({
      routeId: r.id,
      kind: "Student",
      personId: "RIS-2026-001",
      checkpoint: "",
      since: "2026-10-01",
    });
    expect(ops.removeRoute(r.id, "EMP-000").ok).toBe(false);
    getOps().members.length = 0;
    expect(ops.removeRoute(r.id, "EMP-000").ok).toBe(true);
  });
});

describe("totals and closed months", () => {
  it("takes the discount from a deal and adds VAT and tax to an order", async () => {
    const { dealTotal, poTotal } = await import("./ops-store");
    const line = { productId: "P", description: "", qty: 2, price: 480, discount: 0 };
    expect(dealTotal({ lines: [line], extraDiscount: 10, discType: "%" })).toBe(864);
    const order = { lines: [{ amount: 1000 }], vatPct: 15, taxPct: 5 };
    expect(poTotal(order as Parameters<typeof poTotal>[0])).toBe(1200);
  });
  it("refuses a purchase in a month that accounts already closed", async () => {
    await closeJanuary2020();
    const line = { productId: "P", description: "", qty: 1, price: 100, discount: 0 };
    const deal = {
      kind: "Purchase" as const,
      partyId: "V",
      lines: [line],
      extraDiscount: 0,
      discType: "%" as const,
      paid: 100,
      account: "Cash" as const,
      byId: "EMP-000",
    };
    const before = getOps().deals.length;
    expect(ops.saveDeal({ ...deal, date: "2020-01-15" }).ok).toBe(false);
    expect(getOps().deals).toHaveLength(before);
  });
});
