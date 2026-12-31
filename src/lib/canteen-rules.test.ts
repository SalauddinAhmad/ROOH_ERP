import { describe, it, expect } from "vitest";
import {
  cartProblem,
  dailyLimitProblem,
  blockedItemProblem,
  money,
  refundDecisionProblem,
  stockDelta,
  topUpProblem,
  walletProblem,
} from "./canteen-rules";

describe("canteen rules", () => {
  it("rounds money to paisa so sums stay exact", () => {
    expect(money(0.1 + 0.2)).toBe(0.3);
    expect(money(160)).toBe(160);
  });

  it("needs at least one menu item, each item once, quantity 1 to 1000", () => {
    expect(cartProblem([])).toBe("Choose at least one menu item");
    expect(
      cartProblem([
        { itemId: "FOOD-001", qty: 1 },
        { itemId: "FOOD-001", qty: 2 },
      ]),
    ).toBe("Choose each menu item once");
    expect(cartProblem([{ itemId: "FOOD-001", qty: 0 }])).toBe(
      "Quantity must be a whole number from 1 to 1000",
    );
    expect(cartProblem([{ itemId: "FOOD-001", qty: 1001 }])).toBe(
      "Quantity must be a whole number from 1 to 1000",
    );
    expect(cartProblem([{ itemId: "FOOD-001", qty: 2 }])).toBeNull();
  });

  it("a top-up needs a positive amount up to 10,000,000 and a receipt reference", () => {
    expect(topUpProblem(0, "RCPT-1")).toBe("Enter a positive amount up to ৳10,000,000");
    expect(topUpProblem(10_000_001, "RCPT-1")).toBe("Enter a positive amount up to ৳10,000,000");
    expect(topUpProblem(100, "   ")).toBe("A receipt reference is required");
    expect(topUpProblem(100, "RCPT-1")).toBeNull();
  });

  it("a frozen wallet or one short of the total is refused", () => {
    expect(walletProblem(100, 80, true)).toBe("This wallet is frozen");
    expect(walletProblem(79.99, 80, false)).toBe(
      "Insufficient wallet balance — recharge or use cash",
    );
    expect(walletProblem(80, 80, false)).toBeNull();
  });

  it("a daily limit of 0 means no limit; otherwise today's spend plus this sale must fit", () => {
    expect(dailyLimitProblem(900, 500, 0)).toBeNull();
    expect(dailyLimitProblem(80, 20, 100)).toBeNull();
    expect(dailyLimitProblem(80, 20.01, 100)).toBe(
      "This purchase exceeds the customer's daily spending limit",
    );
  });

  it("a blocked item in the cart is refused", () => {
    expect(blockedItemProblem(["FOOD-002"], ["FOOD-001", "FOOD-002"])).toBe(
      "This customer has a blocked food item",
    );
    expect(blockedItemProblem(["FOOD-002"], ["FOOD-001"])).toBeNull();
  });

  it("receive adds, waste takes away, count sets the stock to the counted figure", () => {
    expect(stockDelta(5, "Receive", 3)).toEqual({ delta: 3 });
    expect(stockDelta(5, "Waste", 2)).toEqual({ delta: -2 });
    expect(stockDelta(5, "Count", 3)).toEqual({ delta: -2 });
    expect(stockDelta(5, "Waste", 6)).toEqual({ problem: "Stock cannot become negative" });
    expect(stockDelta(5, "Receive", 0)).toEqual({ problem: "Enter a quantity above zero" });
    expect(stockDelta(5, "Count", 0)).toEqual({ delta: -5 });
  });

  it("the person who requested or made a sale cannot decide its refund", () => {
    expect(refundDecisionProblem("EMP-101", "EMP-101", "EMP-101")).toBe(
      "Another authorised employee must decide this refund",
    );
    expect(refundDecisionProblem("EMP-101", "EMP-103", "EMP-103")).toBe(
      "Another authorised employee must decide this refund",
    );
    expect(refundDecisionProblem("EMP-101", "EMP-103", "EMP-102")).toBeNull();
  });
});
