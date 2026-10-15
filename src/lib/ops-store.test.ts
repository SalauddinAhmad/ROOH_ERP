import { describe, expect, it } from "vitest";

const mem = new Map<string, string>();
Object.assign(globalThis, { window: globalThis, localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) } });
const { ops, getOps } = await import("./ops-store");

const v = { name: "Shop A", address: "Dhaka", deliveryAddress: "", mobile: "01712345678", whatsapp: "", district: "", email: "a@b.co", policeStation: "", notes: "" };

describe("Vendors & suppliers edit/delete", () => {
  it("edits a vendor without duplicate mobile clash and deletes unused", () => {
    const r = ops.addParty("vendors", v); expect(r.ok).toBe(true);
    const id = (r as { id: string }).id;
    expect(ops.addParty("vendors", { ...v, name: "Shop B" }, id).ok).toBe(true);
    expect(getOps().vendors.find((x) => x.id === id)!.name).toBe("Shop B");
    expect(ops.addParty("vendors", { ...v, mobile: "01712345679" }).ok).toBe(true);
    expect(ops.addParty("vendors", v, "nope").ok).toBe(false);
    expect(ops.removeParty("vendors", id).ok).toBe(true);
    expect(getOps().vendors.some((x) => x.id === id)).toBe(false);
  });
  it("edits a supplier, blocks name clash", () => {
    const s = getOps().suppliers[0]!; const { id, ...rest } = s;
    expect(ops.addSupplier({ ...rest, location: "Banani" }, id).ok).toBe(true);
    expect(getOps().suppliers.find((x) => x.id === id)!.location).toBe("Banani");
    expect(ops.addSupplier({ ...rest, name: getOps().suppliers[1]!.name }, id).ok).toBe(false);
    expect(ops.removeSupplier(id).ok).toBe(true);
  });
});
