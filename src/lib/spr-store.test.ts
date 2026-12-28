import { describe, expect, it } from "vitest";

const memory = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, value),
    removeItem: (key: string) => void memory.delete(key),
  },
});
// The library has no add-item API yet (items come from approved receipts only), so the test
// writes its two library items into the store's saved copy before the store is first read.
memory.set(
  "rooh-spr-store-v1",
  JSON.stringify({
    items: [
      { id: "LI-001", title: "Qaida Book", category: "Books", qty: 5, price: 120 },
      { id: "LI-002", title: "Tajweed Chart", category: "Charts", qty: 4, price: 60 },
    ],
  }),
);
const { getSpr, outOnLoan, spr } = await import("./spr-store");

describe("library item edit/delete", () => {
  it("rejects bad edits and saves good ones", () => {
    const it0 = getSpr().items[0]!;
    expect(spr.editItem("nope", { title: "x", category: "y", price: 1, qty: 1 })).toBe(
      "Item not found",
    );
    expect(spr.editItem(it0.id, { title: " ", category: "y", price: 1, qty: 1 })).toMatch(/Title/);
    expect(spr.editItem(it0.id, { title: "x", category: "y", price: -1, qty: 1 })).toMatch(/Price/);
    expect(spr.editItem(it0.id, { title: "x", category: "y", price: 1, qty: 1.5 })).toMatch(
      /whole/,
    );
    expect(
      spr.editItem(it0.id, {
        title: "New title",
        category: "Books",
        price: 50,
        qty: Math.max(outOnLoan(it0.id), 3),
      }),
    ).toBeNull();
    expect(getSpr().items.find((i) => i.id === it0.id)?.title).toBe("New title");
  });
  it("copies on loan and history protect an item", () => {
    const [lent, unused] = getSpr().items.filter(
      (i) =>
        i.qty - outOnLoan(i.id) >= 2 &&
        !getSpr().issues.some((x) => x.itemId === i.id) &&
        !getSpr().sales.some((x) => x.itemId === i.id),
    );
    if (!lent || !unused) throw new Error("The demo data needs two unused items");
    const loan = {
      itemId: lent.id,
      kind: "Student" as const,
      personId: "RIS-2026-001",
      issueDate: "2026-10-01",
      dueDate: "2026-10-08",
    };
    expect(spr.issue({ ...loan, qty: 0 })).toMatch(/at least 1/);
    expect(spr.issue({ ...loan, qty: 1.5 })).toMatch(/at least 1/);
    expect(spr.issue({ ...loan, qty: 1 })).toBeNull();
    expect(spr.sell(lent.id, "RIS-2026-001", 0.5)).toMatch(/at least 1/);
    expect(spr.sell(lent.id, "RIS-2026-001", lent.qty)).toMatch(/in stock/);
    expect(spr.editItem(lent.id, { ...lent, qty: 0 })).toMatch(/on loan/);
    expect(spr.removeItem(lent.id)).toMatch(/history/);
    expect(spr.removeItem(unused.id)).toBeNull();
    expect(getSpr().items.some((i) => i.id === unused.id)).toBe(false);
    expect(spr.removeItem("nope")).toBe("Item not found");
  });
});

describe("clubs", () => {
  it("membership belongs to one session", () => {
    expect(spr.addClub("Quran Club")).toBeNull();
    const clubId = getSpr().clubs[0]!.id;
    const active = (session: string) =>
      getSpr().members.find(
        (m) => m.clubId === clubId && m.studentId === "RIS-T" && m.session === session,
      )?.active;
    spr.enroll(clubId, ["RIS-T"], "2026-2027");
    spr.enroll(clubId, ["RIS-T"], "2027-2028");
    spr.toggleMember(clubId, "RIS-T", "2026-2027");
    expect(active("2026-2027")).toBe(false);
    expect(active("2027-2028")).toBe(true);
  });
});
