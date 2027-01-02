import { describe, expect, it } from "vitest";
import {
  type CashBookRow,
  cashSourceLabel,
  summaryByHead,
  monthRollup,
  decideEntryProblem,
  entryProblem,
  ledgerBalance,
  type LedgerRow,
  MAX_ENTRY_AMOUNT,
  billPayProblem,
  karzDisburseProblem,
  karzRepayProblem,
  karzRequestProblem,
  karzSignerProblem,
  outflowProblem,
  pettyAssignProblem,
  pettySettleProblem,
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

describe("pettyAssignProblem", () => {
  const input = { day: "2026-12-20", assigned: 2000 };

  it("gives cash when the person has no open advance and Cash covers it", () => {
    expect(pettyAssignProblem(input, false, 2000, "2026-12-28", null)).toBeNull();
  });

  it("refuses a second open advance, and an advance Cash cannot cover", () => {
    expect(pettyAssignProblem(input, true, 9999, "2026-12-28", null)).toBe(
      "This person must settle the previous petty cash first",
    );
    expect(pettyAssignProblem(input, false, 1999, "2026-12-28", null)).toBe(
      "Only ৳1,999 is in Cash",
    );
  });
});

describe("pettySettleProblem", () => {
  it("returns cash without any balance check", () => {
    expect(pettySettleProblem(1500, 2000, 0, null, "2026-12-28")).toBeNull();
  });

  it("reimburses the extra spending only when Cash covers it", () => {
    expect(pettySettleProblem(2300, 2000, 300, null, "2026-12-28")).toBeNull();
    expect(pettySettleProblem(2300, 2000, 299, null, "2026-12-28")).toBe(
      "Not enough cash in hand to reimburse the extra spending",
    );
  });

  it("refuses settling inside a closed period", () => {
    expect(pettySettleProblem(1500, 2000, 0, "2026-12", "2026-12-28")).toBe(
      "This accounting period is closed",
    );
  });
});

describe("billPayProblem", () => {
  const bill = { status: "Unpaid", byId: "EMP-2", amount: 5000 };

  it("lets another person pay an unpaid bill the account covers", () => {
    expect(billPayProblem(bill, "EMP-7", "Bank", 5000)).toBeNull();
  });

  it("refuses self-payment, a paid bill and an overdraw", () => {
    expect(billPayProblem(bill, "EMP-2", "Bank", 9999)).toBe(
      "You entered this bill — another person must pay it",
    );
    expect(billPayProblem({ ...bill, status: "Paid" }, "EMP-7", "Bank", 9999)).toBe("Already paid");
    expect(billPayProblem(bill, "EMP-7", "Bank", 4999)).toBe("Only ৳4,999 is in Bank");
  });
});

describe("karzRequestProblem", () => {
  it("accepts 50,000 over 12 months and refuses a second open loan", () => {
    expect(karzRequestProblem({ amount: 50000, months: 12 }, false)).toBeNull();
    expect(karzRequestProblem({ amount: 50000, months: 12 }, true)).toBe(
      "You already have an open Karz request or loan",
    );
  });

  it("refuses amounts over ৳5,00,000 and months outside 1–36", () => {
    expect(karzRequestProblem({ amount: 500001, months: 12 }, false)).toBe(
      "Amount must be between ৳1 and ৳5,00,000",
    );
    expect(karzRequestProblem({ amount: 1000, months: 37 }, false)).toBe(
      "Return period must be 1–36 months",
    );
  });
});

describe("karzSignerProblem", () => {
  const base = {
    step: "HR" as const,
    role: "hr_admin",
    requesterId: "EMP-2",
    actorId: "EMP-9",
    alreadyDecided: false,
    earlierStepsApproved: true,
  };

  it("lets HR sign the HR step, and the Chairman sign the Manager step after it", () => {
    expect(karzSignerProblem(base)).toBeNull();
    expect(
      karzSignerProblem({
        ...base,
        step: "Manager",
        role: "super_admin",
        earlierStepsApproved: true,
      }),
    ).toBeNull();
  });

  it("refuses self-approval, the wrong role, a repeat decision and skipped steps", () => {
    expect(karzSignerProblem({ ...base, actorId: "EMP-2" })).toBe(
      "You cannot approve your own request",
    );
    expect(karzSignerProblem({ ...base, role: "accountant" })).toBe("You cannot sign the HR step");
    expect(karzSignerProblem({ ...base, alreadyDecided: true })).toBe("Already decided");
    expect(karzSignerProblem({ ...base, earlierStepsApproved: false })).toBe(
      "Earlier approvals are still pending",
    );
  });

  it("refuses a second step of the same loan by the same person", () => {
    expect(
      karzSignerProblem({
        ...base,
        step: "Super Admin",
        role: "super_admin",
        signedAnotherStep: true,
      }),
    ).toBe("You already signed a step of this loan — another person must sign this one");
  });
});

describe("karzDisburseProblem", () => {
  const payout = { allApproved: true, alreadyPaid: false, amount: 50000, account: "Cash" };

  it("pays out an approved loan that Cash covers", () => {
    expect(karzDisburseProblem(payout, 50000, "2026-12-28", null)).toBeNull();
  });

  it("refuses an unapproved loan, a second payout and an overdraw", () => {
    expect(karzDisburseProblem({ ...payout, allApproved: false }, 99999, "2026-12-28", null)).toBe(
      "All three approvals are needed first",
    );
    expect(karzDisburseProblem({ ...payout, alreadyPaid: true }, 99999, "2026-12-28", null)).toBe(
      "Already paid out",
    );
    expect(karzDisburseProblem(payout, 49999, "2026-12-28", null)).toBe("Only ৳49,999 is in Cash");
  });
});

describe("karzRepayProblem", () => {
  it("accepts a repayment up to what remains", () => {
    expect(
      karzRepayProblem({ amount: 4000, paidOut: true, remaining: 4000 }, "2026-12-28", null),
    ).toBeNull();
  });

  it("refuses repayments before payout, over what remains, and in a closed period", () => {
    expect(
      karzRepayProblem({ amount: 100, paidOut: false, remaining: 4000 }, "2026-12-28", null),
    ).toBe("Loan not paid out yet");
    expect(
      karzRepayProblem({ amount: 4001, paidOut: true, remaining: 4000 }, "2026-12-28", null),
    ).toBe("Amount is more than what remains");
    expect(
      karzRepayProblem({ amount: 100, paidOut: true, remaining: 4000 }, "2026-12-28", "2026-12"),
    ).toBe("This accounting period is closed");
  });
});

describe("cash book rollup", () => {
  const rows: LedgerRow[] = [
    { account: "Cash", day: "2026-09-01", direction: "in", amount: 1000 }, // opening, before the month
    { account: "Cash", day: "2026-10-05", direction: "in", amount: 500 },
    { account: "Cash", day: "2026-10-20", direction: "out", amount: 200 },
    { account: "Cash", day: "2026-11-02", direction: "in", amount: 999 }, // after the month
    { account: "Bank", day: "2026-10-05", direction: "in", amount: 70 },
  ];
  it("gives opening, in, out and closing for one month with concrete numbers", () => {
    expect(monthRollup(rows, "Cash", "2026-10-01", "2026-10-31")).toEqual({
      account: "Cash",
      opening: 1000,
      inAmt: 500,
      outAmt: 200,
      closing: 1300,
    });
  });
  it("includes the last day of the month and keeps accounts apart", () => {
    const withEnd: LedgerRow[] = [
      ...rows,
      { account: "Cash", day: "2026-10-31", direction: "out", amount: 50 },
    ];
    const r = monthRollup(withEnd, "Cash", "2026-10-01", "2026-10-31");
    expect(r.outAmt).toBe(250);
    expect(r.closing).toBe(1250);
    expect(monthRollup(rows, "Bank", "2026-10-01", "2026-10-31").closing).toBe(70);
  });
});

describe("cash book source labels", () => {
  it("names each ledger source in plain words, and keeps an unknown source visible", () => {
    expect(cashSourceLabel("fee", "in")).toBe("Fees");
    expect(cashSourceLabel("entry", "in")).toBe("Income");
    expect(cashSourceLabel("entry", "out")).toBe("Expense");
    expect(cashSourceLabel("karz_repay", "in")).toBe("Karz");
    expect(cashSourceLabel("mystery", "in")).toBe("mystery");
  });
});

describe("reconciliation difference", () => {
  it("is statement plus adjustment minus the server book, to the paisa", () => {
    expect(reconciliationDifference(1200, -50, 1300)).toBe(-150);
    expect(reconciliationDifference(1250, 50, 1300)).toBe(0);
    expect(reconciliationDifference(0.1, 0.2, 0.3)).toBe(0);
  });
});

describe("summary by head", () => {
  const row = (
    sourceType: string,
    direction: "in" | "out",
    amount: number,
    head: string,
  ): CashBookRow => ({
    account: "Cash",
    day: "2026-10-10",
    direction,
    amount,
    head,
    sourceType,
    sourceId: "X",
    postedBy: "emp-1",
    approvedBy: "emp-1",
  });
  it("splits receipts and payments by head with concrete totals", () => {
    const s = summaryByHead(
      [
        { typeName: "Tuition", amount: 300 },
        { typeName: null, amount: 100 },
      ],
      [
        row("entry", "in", 500, "Donation"),
        row("entry", "out", 80, "Stationery"),
        row("bill", "out", 200, "Utilities"),
        row("petty", "out", 50, "Petty cash"),
        row("petty_settle", "in", 20, "Petty cash"),
        row("karz", "out", 400, "Karz-e-Hassana"),
        row("karz_repay", "in", 100, "Karz return"),
        row("fee", "in", 999, "Student fees · S-1"),
        row("transfer", "out", 70, "Transfer"),
        row("opening", "in", 1000, "Opening balance"),
      ],
    );
    expect(s.receipts.get("Tuition")).toBe(300);
    expect(s.receipts.get("Student fees")).toBe(100);
    expect(s.receipts.get("Donation")).toBe(500);
    expect(s.receipts.get("Petty cash (returned)")).toBe(20);
    expect(s.receipts.get("Karz (returned)")).toBe(100);
    expect(s.payments.get("Stationery")).toBe(80);
    expect(s.payments.get("Purchase bill")).toBe(200);
    expect(s.payments.get("Petty cash")).toBe(50);
    expect(s.payments.get("Karz")).toBe(400);
    expect(s.totalReceipts).toBe(1020);
    expect(s.totalPayments).toBe(730);
  });
});
