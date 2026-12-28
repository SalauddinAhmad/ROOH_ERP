import { describe, expect, it } from "vitest";
import {
  ledgerBalance,
  type LedgerRow,
  outflowProblem,
  reconciliationDifference,
  reconciliationProblem,
} from "./finance-ledger-rules";

const rows: LedgerRow[] = [
  { account: "Cash", day: "2026-11-02", direction: "in", amount: 1500 },
  { account: "Cash", day: "2026-11-10", direction: "out", amount: 400.5 },
  { account: "Bank", day: "2026-11-10", direction: "in", amount: 9000 },
  { account: "Cash", day: "2026-12-01", direction: "in", amount: 250 },
];

const ok = {
  account: "Cash",
  day: "2026-11-30",
  statement: 1099.5,
  adjustment: 0,
  note: "Cash count 30 Nov",
};

describe("ledgerBalance", () => {
  it("adds money in and takes money out, on or before the date", () => {
    expect(ledgerBalance(rows, "Cash", "2026-11-30")).toBe(1099.5);
    expect(ledgerBalance(rows, "Cash", "2026-11-09")).toBe(1500);
  });

  it("starts from the opening balance", () => {
    expect(ledgerBalance(rows, "Cash", "2026-11-30", 1000)).toBe(2099.5);
  });

  it("keeps accounts apart and ignores later rows", () => {
    expect(ledgerBalance(rows, "Bank", "2026-12-31")).toBe(9000);
    expect(ledgerBalance(rows, "Other", "2026-12-31")).toBe(0);
  });
});

describe("reconciliationDifference", () => {
  it("is zero when the statement plus adjustment matches the book", () => {
    expect(reconciliationDifference(1099.5, 0, 1099.5)).toBe(0);
    expect(reconciliationDifference(1000, 99.5, 1099.5)).toBe(0);
  });

  it("reports the gap in taka and paisa", () => {
    expect(reconciliationDifference(1050, 0, 1099.5)).toBe(-49.5);
  });
});

describe("reconciliationProblem", () => {
  it("accepts a valid reconciliation on a past, open day", () => {
    expect(reconciliationProblem(ok, "2026-12-28", "2026-10")).toBeNull();
  });

  it("refuses a future day and a closed period", () => {
    expect(reconciliationProblem({ ...ok, day: "2026-12-29" }, "2026-12-28", null)).toBe(
      "Choose a valid date, not in the future",
    );
    expect(reconciliationProblem(ok, "2026-12-28", "2026-11")).toBe(
      "This accounting period is closed",
    );
  });

  it("refuses an unknown account, a negative statement and a blank note", () => {
    expect(reconciliationProblem({ ...ok, account: "Petty" }, "2026-12-28", null)).toBe(
      "Choose an account",
    );
    expect(reconciliationProblem({ ...ok, statement: -1 }, "2026-12-28", null)).toBe(
      "Enter a valid statement balance",
    );
    expect(reconciliationProblem({ ...ok, note: "  " }, "2026-12-28", null)).toBe(
      "Statement reference or cash-count note is required",
    );
  });
});

describe("outflowProblem", () => {
  it("never lets money leave an account below zero", () => {
    expect(outflowProblem("Cash", "out", 1099.5, 1099.5)).toBeNull();
    expect(outflowProblem("Cash", "out", 1099.51, 1099.5)).toBe("Only ৳1,099.5 is in Cash");
  });

  it("always allows money coming in, and refuses zero or negative amounts", () => {
    expect(outflowProblem("Bank", "in", 500, 0)).toBeNull();
    expect(outflowProblem("Bank", "in", 0, 0)).toBe("Amount must be more than 0");
  });
});
