import { describe, expect, it } from "vitest";
import {
  collectProblem,
  collectibleOf,
  decideDiscountProblem,
  decidePaymentProblem,
  discountOn,
  dueOf,
  feeAccountOf,
  invoiceSkipped,
  netOf,
  recommendDiscountProblem,
  voidInvoiceProblem,
  type DiscountFacts,
  type InvoiceFacts,
} from "./fee-payments-rules";

const tuition: InvoiceFacts = {
  id: "IN-1",
  studentId: "ST-7",
  month: "2026-11",
  typeName: "Tuition",
  amount: 5000,
  createdOn: "2026-11-01",
};

const aid = (over: Partial<DiscountFacts> = {}): DiscountFacts => ({
  studentId: "ST-7",
  applicableFor: "Tuition",
  mode: "%",
  value: 20,
  status: "Approved",
  createdOn: "2026-10-20",
  decidedOn: "2026-10-25",
  ...over,
});

describe("discount on invoices", () => {
  it("takes 20% off a ৳5,000 tuition bill approved before it was made", () => {
    expect(discountOn(tuition, [aid()])).toBe(1000);
    expect(netOf(tuition, [aid()])).toBe(4000);
  });

  it("ignores pending or rejected aid and aid for another fee type or student", () => {
    expect(discountOn(tuition, [aid({ status: "Pending" })])).toBe(0);
    expect(discountOn(tuition, [aid({ status: "Rejected" })])).toBe(0);
    expect(discountOn(tuition, [aid({ applicableFor: "Transport" })])).toBe(0);
    expect(discountOn(tuition, [aid({ studentId: "ST-8" })])).toBe(0);
  });

  it("does not apply aid approved after the bill was made", () => {
    expect(discountOn(tuition, [aid({ decidedOn: "2026-11-05" })])).toBe(0);
  });

  it("applies a fixed amount and never takes the net below zero", () => {
    expect(discountOn(tuition, [aid({ mode: "Fixed", value: 800 })])).toBe(800);
    expect(netOf(tuition, [aid({ mode: "Fixed", value: 9000 })])).toBe(0);
  });
});

describe("collectible and due", () => {
  it("collects what is left after approved and pending money", () => {
    // Net ৳4,000, ৳1,500 approved, ৳1,000 waiting for approval: ৳1,500 can still be collected.
    expect(collectibleOf(4000, 1500, 1000)).toBe(1500);
    expect(dueOf(4000, 1500)).toBe(2500);
  });

  it("never goes below zero when money is over-collected", () => {
    expect(collectibleOf(4000, 4000, 500)).toBe(0);
  });
});

describe("collectProblem", () => {
  const base = { day: "2026-12-10", today: "2026-12-28", latestClosedMonth: "2026-10" };

  it("accepts a collection within the available due", () => {
    expect(collectProblem({ ...base, lines: [{ amount: 1500, available: 1500 }] })).toBeNull();
  });

  it("refuses a line over what is available, an unknown line and a closed period", () => {
    expect(collectProblem({ ...base, lines: [{ amount: 1501, available: 1500 }] })).toBe(
      "A fee line exceeds the available due after pending collections",
    );
    expect(collectProblem({ ...base, lines: [{ amount: 100, available: null }] })).toBe(
      "Unknown fee line",
    );
    expect(
      collectProblem({ ...base, day: "2026-10-05", lines: [{ amount: 100, available: 100 }] }),
    ).toBe("This accounting period is closed");
  });

  it("refuses a future date and an empty collection", () => {
    expect(
      collectProblem({ ...base, day: "2027-01-01", lines: [{ amount: 1, available: 1 }] }),
    ).toBe("Choose a valid date, not in the future");
    expect(collectProblem({ ...base, lines: [{ amount: 0, available: 1 }] })).toBe(
      "Enter an amount to collect",
    );
  });
});

describe("decidePaymentProblem", () => {
  const base = {
    status: "Pending",
    actorId: "EMP-2",
    collectorId: "EMP-9",
    approvalDenied: null,
    closed: false,
    approving: true,
    lines: [{ amount: 1500, due: 2500 }],
  };

  it("lets a different approver approve a payment within the due", () => {
    expect(decidePaymentProblem(base)).toBeNull();
  });

  it("refuses self-approval, a decided payment, the approval limit and a closed period", () => {
    expect(decidePaymentProblem({ ...base, actorId: "EMP-9" })).toBe(
      "Another approver must decide your collection",
    );
    expect(decidePaymentProblem({ ...base, status: "Approved" })).toBe(
      "This payment is already decided or missing",
    );
    expect(decidePaymentProblem({ ...base, approvalDenied: "Above your approval limit" })).toBe(
      "Above your approval limit",
    );
    expect(decidePaymentProblem({ ...base, closed: true })).toBe(
      "This accounting period is closed",
    );
  });

  it("refuses approval when the line now exceeds the approved due", () => {
    expect(decidePaymentProblem({ ...base, lines: [{ amount: 2600, due: 2500 }] })).toBe(
      "Collection exceeds the current approved balance; review this payment",
    );
  });

  it("allows rejecting even when the approved due has changed", () => {
    expect(
      decidePaymentProblem({ ...base, approving: false, lines: [{ amount: 2600, due: 2500 }] }),
    ).toBeNull();
  });
});

describe("invoices, ledger account and discounts", () => {
  it("skips a zero fee and a fee in a closed month", () => {
    expect(invoiceSkipped(0, "2026-12", null)).toBe(true);
    expect(invoiceSkipped(500, "2026-10", "2026-10")).toBe(true);
    expect(invoiceSkipped(500, "2026-11", "2026-10")).toBe(false);
  });

  it("refuses to void a fee in a closed month or one with money collected against it", () => {
    expect(
      voidInvoiceProblem({
        month: "2026-10",
        latestClosedMonth: "2026-10",
        collectedNotRejected: 0,
      }),
    ).toBe("This accounting period is closed");
    expect(
      voidInvoiceProblem({
        month: "2026-11",
        latestClosedMonth: "2026-10",
        collectedNotRejected: 500,
      }),
    ).toBe("Money was already collected against this fee");
    expect(
      voidInvoiceProblem({
        month: "2026-11",
        latestClosedMonth: "2026-10",
        collectedNotRejected: 0,
      }),
    ).toBeNull();
  });

  it("maps bKash and Nagad to Other, and Cash and Bank to themselves", () => {
    expect(feeAccountOf("Cash")).toBe("Cash");
    expect(feeAccountOf("Bank")).toBe("Bank");
    expect(feeAccountOf("bKash")).toBe("Other");
    expect(feeAccountOf("Nagad")).toBe("Other");
  });

  it("requires a reason and a sensible percentage on a recommendation", () => {
    expect(recommendDiscountProblem({ reason: "  ", value: 10, mode: "%" })).toBe(
      "A recommendation reason is required",
    );
    expect(recommendDiscountProblem({ reason: "Single parent", value: 120, mode: "%" })).toBe(
      "Enter a valid discount amount",
    );
    expect(recommendDiscountProblem({ reason: "Single parent", value: 20, mode: "%" })).toBeNull();
  });

  it("lets only the Chairman decide, and never the person who recommended", () => {
    expect(
      decideDiscountProblem({
        isChairman: false,
        status: "Pending",
        recommenderId: "EMP-2",
        actorId: "EMP-1",
      }),
    ).toBe("Only the Chairman may decide this recommendation");
    expect(
      decideDiscountProblem({
        isChairman: true,
        status: "Pending",
        recommenderId: "EMP-1",
        actorId: "EMP-1",
      }),
    ).toBe("Another approver must decide your recommendation");
    expect(
      decideDiscountProblem({
        isChairman: true,
        status: "Pending",
        recommenderId: "EMP-2",
        actorId: "EMP-1",
      }),
    ).toBeNull();
  });
});
