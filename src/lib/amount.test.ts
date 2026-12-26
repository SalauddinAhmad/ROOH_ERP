import { describe, expect, it } from "vitest";
import { amountOf, cleanAmount } from "./amount";

describe("cleanAmount", () => {
  it.each([
    ["1500.50", "1500.50"],
    ["1,500.50", "1500.50"],
    ["৳ 1500", "1500"],
    ["7.5", "7.5"],
    ["7.", "7."],
    ["1500.505", "1500.50"],
    ["1.2.3", "1.23"],
    ["-500", "500"],
    ["05", "5"],
    ["0.5", "0.5"],
    ["", ""],
  ])("reads %s as %s", (typed, kept) => expect(cleanAmount(typed)).toBe(kept));

  it("keeps a minus sign only where a decrease is allowed", () => {
    expect(cleanAmount("-500.25", { negative: true })).toBe("-500.25");
  });
  it("cuts the decimals off where only whole numbers count", () => {
    expect(cleanAmount("3.5", { decimals: 0 })).toBe("3");
  });
});

describe("amountOf", () => {
  it.each([
    ["1500.50", 1500.5],
    ["7.", 7],
    ["", 0],
    ["-", 0],
    [".", 0],
  ])("turns %s into %d", (text, value) => expect(amountOf(text)).toBe(value));
});
