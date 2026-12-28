import { describe, expect, it } from "vitest";
import {
  decideEntryProblem,
  entryProblem,
  ledgerBalance,
  type LedgerRow,
  MAX_ENTRY_AMOUNT,
  outflowProblem,
  reconciliationDifference,
  reconciliationProblem,
  transferProblem,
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

describe("entryProblem", () => {
  it("accepts a past, open day with a positive amount", () => {
    expect(entryProblem({ day: "2026-12-20", amount: 250 }, "2026-12-28", "2026-10")).toBeNull();
  });

  it("refuses a future day, a closed day and an amount over the cap", () => {
    expect(entryProblem({ day: "2026-12-29", amount: 1 }, "2026-12-28", null)).toBe(
      "Choose a valid date, not in the future",
    );
    expect(entryProblem({ day: "2026-10-05", amount: 1 }, "2026-12-28", "2026-10")).toBe(
      "This accounting period is closed",
    );
    expect(
      entryProblem({ day: "2026-12-20", amount: MAX_ENTRY_AMOUNT + 1 }, "2026-12-28", null),
    ).toBe("Amount is too large");
  });
});

describe("decideEntryProblem", () => {
  const expense = {
    kind: "expense" as const,
    status: "Pending",
    byId: "EMP-2",
    account: "Cash",
    amount: 500,
    day: "2026-12-20",
  };

  it("lets a different person approve an expense the account can cover", () => {
    expect(decideEntryProblem(expense, "EMP-7", null, 500, "2026-10")).toBeNull();
  });

  it("refuses self-approval, decided rows, locked days and approval over the limit", () => {
    expect(decideEntryProblem(expense, "EMP-2", null, 500, null)).toBe(
      "You entered this — another person must approve it",
    );
    expect(decideEntryProblem({ ...expense, status: "Approved" }, "EMP-7", null, 500, null)).toBe(
      "Already decided",
    );
    expect(
      decideEntryProblem({ ...expense, day: "2026-10-05" }, "EMP-7", null, 500, "2026-10"),
    ).toBe("This accounting period is closed");
    expect(
      decideEntryProblem(
        expense,
        "EMP-7",
        "Above your approval limit (৳25,000) — Chairman must approve",
        500,
        null,
      ),
    ).toBe("Above your approval limit (৳25,000) — Chairman must approve");
  });

  it("refuses an expense the account cannot cover, but not an income", () => {
    expect(decideEntryProblem(expense, "EMP-7", null, 300, null)).toBe("Only ৳300 is in Cash");
    expect(
      decideEntryProblem({ ...expense, kind: "income" }, "EMP-7", null, null, null),
    ).toBeNull();
  });
});

describe("transferProblem", () => {
  const move = { from: "Bank", to: "Cash", day: "2026-12-20", amount: 1000 };

  it("allows a transfer the source account can cover", () => {
    expect(transferProblem(move, 1000, "2026-12-28", null)).toBeNull();
  });

  it("refuses the same account, an overdraw and a closed day", () => {
    expect(transferProblem({ ...move, to: "Bank" }, 5000, "2026-12-28", null)).toBe(
      "Choose two different accounts",
    );
    expect(transferProblem(move, 999, "2026-12-28", null)).toBe("Only ৳999 is in Bank");
    expect(transferProblem({ ...move, day: "2026-10-05" }, 5000, "2026-12-28", "2026-10")).toBe(
      "This accounting period is closed",
    );
  });
});
