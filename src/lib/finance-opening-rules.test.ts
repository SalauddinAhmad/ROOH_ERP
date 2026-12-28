import { describe, expect, it } from "vitest";
import { openingProblem } from "./finance-opening-rules";

const base = {
  account: "Cash",
  amount: 1000,
  asOf: "2026-01-01",
  isChairman: true,
  alreadySet: false,
  firstActivityDay: null,
  latestClosedMonth: null,
};

describe("openingProblem", () => {
  it("accepts ৳1,000 cash as of 1 Jan 2026 with no earlier activity", () => {
    expect(openingProblem(base)).toBeNull();
  });

  it("refuses anyone but the Chairman", () => {
    expect(openingProblem({ ...base, isChairman: false })).toBe(
      "Only the Chairman may set an opening balance",
    );
  });

  it("refuses an unknown account, zero, a negative amount and a bad date", () => {
    expect(openingProblem({ ...base, account: "Wallet" })).toBe("Choose a valid account");
    expect(openingProblem({ ...base, amount: 0 })).toBe("Enter an opening amount above zero");
    expect(openingProblem({ ...base, amount: -50 })).toBe("Enter an opening amount above zero");
    expect(openingProblem({ ...base, asOf: "01/01/2026" })).toBe("Choose a valid date");
  });

  it("refuses a second opening for the same account", () => {
    expect(openingProblem({ ...base, alreadySet: true })).toBe(
      "Opening balance is already set for this account",
    );
  });

  it("refuses an opening dated on or after the first entry on the account", () => {
    expect(openingProblem({ ...base, firstActivityDay: "2026-01-01" })).toBe(
      "The opening must be dated before the first entry on this account",
    );
    expect(openingProblem({ ...base, firstActivityDay: "2026-02-10" })).toBeNull();
  });

  it("refuses a date inside a closed month", () => {
    expect(openingProblem({ ...base, asOf: "2026-01-01", latestClosedMonth: "2026-01" })).toBe(
      "This accounting period is closed",
    );
  });
});
