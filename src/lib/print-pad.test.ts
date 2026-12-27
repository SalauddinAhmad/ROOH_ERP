import { describe, expect, test } from "vitest";
import { amountInWords } from "./print-pad";

describe("amountInWords", () => {
  test.each([
    [0, "Zero Taka Only"],
    [0.5, "Fifty Paisa Only"],
    [1250.75, "One Thousand Two Hundred Fifty Taka and Seventy Five Paisa Only"],
    [99.999, "One Hundred Taka Only"],
    [100000, "One Lakh Taka Only"],
    [125000, "One Lakh Twenty Five Thousand Taka Only"],
    [12500000, "One Crore Twenty Five Lakh Taka Only"],
    [1500000000, "One Hundred Fifty Crore Taka Only"],
  ])("%d", (amount, words) => {
    expect(amountInWords(amount)).toBe(words);
  });
});
