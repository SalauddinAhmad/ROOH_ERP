import { describe, expect, it } from "vitest";
import {
  csItemsProblem,
  csStepProblem,
  dealInputProblem,
  dealTotal,
  frProblem,
  frTotal,
  lineTotal,
  makerCheckerProblem,
  poStepProblem,
  poTotal,
  spProblem,
  stockProblem,
} from "./ops-rules";

describe("ops maths", () => {
  it("line total is qty × price − discount, never below zero", () => {
    expect(lineTotal({ qty: 3, price: 40, discount: 10 })).toBe(110);
    expect(lineTotal({ qty: 1, price: 5, discount: 50 })).toBe(0);
  });

  it("bill total subtracts a ৳ or % discount, rounded, never below zero", () => {
    const lines = [
      { qty: 2, price: 100, discount: 0 }, // 200
      { qty: 1, price: 50, discount: 10 }, // 40
    ];
    expect(dealTotal({ lines, extraDiscount: 20, discType: "৳" })).toBe(220);
    expect(dealTotal({ lines, extraDiscount: 10, discType: "%" })).toBe(216);
    // % is capped at 100, so a 150% discount gives zero, not a negative bill
    expect(dealTotal({ lines, extraDiscount: 150, discType: "%" })).toBe(0);
  });

  it("PO total adds VAT and tax to the subtotal, rounded", () => {
    expect(poTotal({ lines: [{ amount: 1000 }], vatPct: 5, taxPct: 2.5 })).toBe(1075);
    expect(poTotal({ lines: [{ amount: 333 }], vatPct: 0, taxPct: 0 })).toBe(333);
  });

  it("FR total is the sum of its line amounts to 2 dp", () => {
    expect(frTotal({ lines: [{ amount: 100.1 }, { amount: 200.2 }] })).toBe(300.3);
  });
});

describe("deal input refusals", () => {
  const base = {
    kind: "Sale" as const,
    partyFound: true,
    lines: [{ productId: "P-1", qty: 2, price: 100, discount: 0 }],
    extraDiscount: 0,
    discType: "৳" as const,
    paid: 0,
  };

  it("accepts a valid bill", () => {
    expect(dealInputProblem(base)).toBeNull();
  });

  it("refuses paid above the total and a missing party", () => {
    expect(dealInputProblem({ ...base, paid: 201 })).toMatch(/between 0 and the total/);
    expect(dealInputProblem({ ...base, partyFound: false })).toMatch(/customer or vendor/);
  });

  it("refuses a fractional or zero quantity", () => {
    expect(
      dealInputProblem({ ...base, lines: [{ productId: "P-1", qty: 1.5, price: 1, discount: 0 }] }),
    ).toMatch(/whole number/);
    expect(
      dealInputProblem({ ...base, lines: [{ productId: "P-1", qty: 0, price: 1, discount: 0 }] }),
    ).toMatch(/whole number/);
  });
});

describe("stock", () => {
  const onHand = new Map([["P-1", { name: "Pen", qty: 5 }]]);

  it("passes when the total need fits the stock", () => {
    expect(
      stockProblem(
        [
          { productId: "P-1", qty: 2 },
          { productId: "P-1", qty: 3 },
        ],
        onHand,
      ),
    ).toBeNull();
  });

  it("refuses insufficient stock, summing lines for the same product", () => {
    expect(
      stockProblem(
        [
          { productId: "P-1", qty: 3 },
          { productId: "P-1", qty: 3 },
        ],
        onHand,
      ),
    ).toBe("Not enough stock for Pen: 5 in stock, 6 needed");
  });
});

describe("step order", () => {
  it("a CS needs an approved requisition", () => {
    expect(csStepProblem("Pending")).toMatch(/must be approved/);
    expect(csStepProblem(undefined)).toMatch(/not found/);
    expect(csStepProblem("Approved")).toBeNull();
  });

  it("each CS item needs three distinct priced quotes and a chosen supplier", () => {
    const quote = (supplierId: string, price: number) => ({ supplierId, price });
    expect(
      csItemsProblem([
        {
          item: "Chalk",
          quotes: [quote("S1", 10), quote("S2", 11)],
          chosenSupplierId: "S1",
        },
      ]),
    ).toMatch(/at least 3 supplier quotes/);
    expect(
      csItemsProblem([
        {
          item: "Chalk",
          quotes: [quote("S1", 10), quote("S2", 11), quote("S3", 0)],
          chosenSupplierId: "S1",
        },
      ]),
    ).toMatch(/at least 3 supplier quotes/);
    expect(
      csItemsProblem([
        {
          item: "Chalk",
          quotes: [quote("S1", 10), quote("S2", 11), quote("S3", 12)],
          chosenSupplierId: "S9",
        },
      ]),
    ).toMatch(/Choose a supplier/);
    expect(
      csItemsProblem([
        {
          item: "Chalk",
          quotes: [quote("S1", 10), quote("S2", 11), quote("S3", 12)],
          chosenSupplierId: "S2",
        },
      ]),
    ).toBeNull();
  });

  it("a PO needs an approved CS and the chosen supplier", () => {
    expect(
      poStepProblem({ csStatus: "Pending", supplierId: "S1", chosenSupplierIds: ["S1"] }),
    ).toMatch(/approved first/);
    expect(
      poStepProblem({ csStatus: "Approved", supplierId: "S2", chosenSupplierIds: ["S1"] }),
    ).toMatch(/chosen in the CS/);
    expect(
      poStepProblem({ csStatus: "Approved", supplierId: "S1", chosenSupplierIds: ["S1"] }),
    ).toBeNull();
  });

  it("FR total across requests cannot exceed the PO total", () => {
    expect(frProblem({ poFound: false, alreadyRequested: 0, total: 1, poTotal: 1000 })).toMatch(
      /purchase order/,
    );
    expect(frProblem({ poFound: true, alreadyRequested: 600, total: 500, poTotal: 1000 })).toMatch(
      /cannot exceed/,
    );
    expect(
      frProblem({ poFound: true, alreadyRequested: 600, total: 400, poTotal: 1000 }),
    ).toBeNull();
  });

  it("an SP needs an approved FR, goods received, and room under the FR", () => {
    const ok = {
      frKind: "FR",
      frStatus: "Approved",
      poStatus: "Received",
      spentOnFr: 0,
      total: 300,
      frTotal: 500,
    };
    expect(spProblem({ ...ok, frStatus: "Pending" })).toMatch(/approved fund requisition/);
    expect(spProblem({ ...ok, poStatus: "Open" })).toMatch(/Goods must be received/);
    expect(spProblem({ ...ok, spentOnFr: 300 })).toMatch(/exceed the approved FR/);
    expect(spProblem(ok)).toBeNull();
  });
});

describe("maker ≠ checker", () => {
  it("refuses when the approver is the person who entered it", () => {
    expect(makerCheckerProblem("E-100", "E-100")).toMatch(/another person must approve/);
    expect(makerCheckerProblem("E-100", "E-200")).toBeNull();
  });
});
