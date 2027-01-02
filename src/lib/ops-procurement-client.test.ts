import { describe, expect, it, vi } from "vitest";

// How the procurement screens talk to the server. The server itself is tested in
// ops.server.test.ts. All values are made up.
const server = vi.hoisted(() => ({
  procurementDataFn: vi.fn(async () => null),
  createCsFn: vi.fn(),
  createPoFn: vi.fn(),
  decideFrFn: vi.fn(),
}));
vi.mock("./ops-procurement.functions", () => server);

const { procurement } = await import("./ops-procurement-client");

const quote = (supplierId: string, price: number) => ({
  supplierId,
  price,
  brand: "",
  delivery: "",
});
const item = { item: "Chalk", description: "", qty: 2, unit: "Box", chosenSupplierId: "SU-1" };

describe("procurement client", () => {
  it("leaves blank quote boxes out and needs three suppliers before sending", async () => {
    server.createCsFn.mockResolvedValue({ ok: true, id: "CS-10001" });
    const two = [quote("SU-1", 10), quote("SU-2", 11), quote("", 0)];
    expect(await procurement.addCs({ reqId: "MR-1", items: [{ ...item, quotes: two }] })).toBe(
      "Chalk needs at least 3 supplier quotes",
    );
    expect(server.createCsFn).not.toHaveBeenCalled();
    const three = [...two, quote("SU-3", 12)];
    expect(
      await procurement.addCs({ reqId: "MR-1", items: [{ ...item, quotes: three }] }),
    ).toBeNull();
    expect(server.createCsFn.mock.calls[0]![0].data.items[0].quotes).toHaveLength(3);
  });

  it("retries an unconfirmed order with the same key and never reports it early", async () => {
    const order = {
      csId: "CS-10001",
      type: "Purchase Order" as const,
      supplierId: "SU-1",
      location: "",
      startDate: "2027-01-05",
      endDate: "2027-01-06",
      vatPct: 0,
      taxPct: 0,
      terms: "",
    };
    server.createPoFn.mockRejectedValueOnce(new Error("offline"));
    expect(await procurement.issueOrder(order)).toMatch(/did not confirm/);
    server.createPoFn.mockResolvedValueOnce({ ok: true, id: "PO-10001" });
    expect(await procurement.issueOrder(order)).toBeNull();
    const [first, second] = server.createPoFn.mock.calls.map((c) => c[0].data.idempotencyKey);
    expect(second).toBe(first);
  });

  it("shows the server's refusal of an approval", async () => {
    server.decideFrFn.mockResolvedValueOnce({
      ok: false,
      message: "Above your approval limit (৳25,000) — Chairman must approve",
    });
    expect(await procurement.decideFr("SP-10001", "Approved")).toMatch(/approval limit/);
  });
});
