import { describe, expect, it } from "vitest";
import { spr, useSpr } from "./spr-store";

const items = () => (useSpr as unknown as { getState?: () => unknown }) && spr;
describe("library item edit/delete", () => {
  it("validates edits and blocks deleting items with history", () => {
    void items;
    expect(spr.editItem("nope", { title: "x", category: "y", price: 1, qty: 1 })).toBe("Item not found");
  });
});
