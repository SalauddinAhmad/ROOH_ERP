import { describe, expect, it } from "vitest";
import { seedStaff, staffFixture } from "./test-fixtures";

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
// The super admin posts and deletes records in these tests; the app ships with no staff.
await seedStaff([staffFixture("EMP-000", "super_admin")]);

describe("Routes", () => {
  it("blocks deleting a route with riders", () => {
    expect(
      ops.saveRoute(
        {
          name: "Route 1 Uttara",
          description: "Morning run",
          start: "Uttara Sector 7",
          end: "School Campus",
          pickup: "07:00",
          drop: "14:30",
          supervisorId: "EMP-000",
          checkpoints: ["Azampur"],
          capacity: 30,
        },
        "EMP-000",
      ).ok,
    ).toBe(true);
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

describe("totals", () => {
  it("adds VAT and tax to an order", async () => {
    const { poTotal } = await import("./ops-store");
    const order = { lines: [{ amount: 1000 }], vatPct: 15, taxPct: 5 };
    expect(poTotal(order as Parameters<typeof poTotal>[0])).toBe(1200);
  });
});
