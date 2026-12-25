import { describe, expect, it } from "vitest";
import { getSpr, outOnLoan, spr } from "./spr-store";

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
  it("blocks stock below copies on loan and deleting items with history", () => {
    const st = getSpr();
    const loaned = st.items.find((i) => outOnLoan(i.id) > 0);
    if (loaned) expect(spr.editItem(loaned.id, { ...loaned, qty: 0 })).toMatch(/on loan/);
    const used = st.items.find(
      (i) => st.issues.some((x) => x.itemId === i.id) || st.sales.some((x) => x.itemId === i.id),
    );
    if (used) expect(spr.removeItem(used.id)).toMatch(/history/);
    const free = st.items.find(
      (i) => !st.issues.some((x) => x.itemId === i.id) && !st.sales.some((x) => x.itemId === i.id),
    );
    if (free) {
      expect(spr.removeItem(free.id)).toBeNull();
      expect(getSpr().items.some((i) => i.id === free.id)).toBe(false);
    }
    expect(spr.removeItem("nope")).toBe("Item not found");
  });
});
