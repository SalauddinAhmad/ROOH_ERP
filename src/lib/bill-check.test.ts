import { describe, expect, it } from "vitest";
import { checkBill, suggestHead } from "./bill-check";

const HEADS = [
  "Advertising & Marketing",
  "Asset Purchase",
  "Books & Notebooks",
  "Cleaning & Hygiene",
  "Daily Meal Expenses",
  "Utility Bills",
  "Utility Bills / Electricity",
  "Utility Bills / Internet",
  "Transport & Fuel",
  "Repair & Maintenance",
];
const base = {
  supplier: "Dhaka Stationers",
  billNo: "DS-552",
  poNo: "PO-1001",
  date: "2026-10-10",
  amount: 12500,
  contact: "01700000000",
  notes: "",
  hasFile: true,
};

describe("Expense head suggestion", () => {
  it("picks electricity for a DESCO bill", () => {
    expect(
      checkBill(
        { ...base, supplier: "DESCO", notes: "Electricity bill of October, meter reading 4521" },
        HEADS,
      ).head,
    ).toBe("Utility Bills / Electricity");
  });
  it("picks internet for a broadband bill", () => {
    expect(
      checkBill(
        {
          ...base,
          supplier: "BTL",
          notes: "Monthly internet bill, fiber@home connection charge 3500 taka",
        },
        HEADS,
      ).head,
    ).toBe("Utility Bills / Internet");
  });
  it("picks a capital asset for a computer", () => {
    expect(
      checkBill({ ...base, notes: "One laptop computer HP core i5, price 85000 taka" }, HEADS).head,
    ).toBe("Asset Purchase");
  });
  it("says so when nothing matches", () => {
    const r = checkBill(
      { ...base, supplier: "XYZ Traders", notes: "miscellaneous items supplied" },
      HEADS,
    );
    expect(r.head).toBe("");
    expect(r.reason).toMatch(/no keyword/);
  });
  it("only ever suggests a head that exists", () => {
    const r = suggestHead("DESCO", "electricity bill", ["Cleaning & Hygiene", "Books & Notebooks"]);
    expect(HEADS).not.toContain(r.head);
    expect(["Cleaning & Hygiene", "Books & Notebooks", ""]).toContain(r.head);
  });
});

describe("Missing details", () => {
  it("lists what an auditor would ask for", () => {
    const r = checkBill(
      {
        ...base,
        poNo: "",
        contact: "",
        notes: "Cleaning materials for the school",
        amount: 2400,
        hasFile: false,
      },
      HEADS,
    );
    expect(r.missing).toEqual(
      expect.arrayContaining([
        "Purchase order (PO) number",
        "Supplier contact number",
        "Quantity of each item",
        "Unit price of each item",
        "Bill image or PDF not attached",
      ]),
    );
    expect(r.missing).not.toContain("VAT/AIT — not mentioned on the bill");
  });
  it("asks for VAT, quotations and an approver on a big bill", () => {
    const r = checkBill({ ...base, amount: 90000, notes: "200 notebooks 100 pens" }, HEADS);
    expect(r.missing).toEqual(
      expect.arrayContaining([
        "VAT/AIT — not mentioned on the bill",
        "Who ordered or approved it",
        "Price quotations — needed for bills of ৳50,000 and above",
      ]),
    );
  });
  it("flags a total that does not match the amount", () => {
    expect(
      checkBill(
        { ...base, amount: 12500, notes: "100 notebooks @ 120 taka each, total 9000" },
        HEADS,
      ).missing,
    ).toContain("Amount differs from the total written in the notes (৳9,000)");
  });
  it("accepts a complete bill", () => {
    const r = checkBill(
      {
        ...base,
        amount: 12500,
        notes:
          "100 notebooks @ 120 taka each, 50 pens rate 20, total 12500, VAT 5% included, ordered by Principal, delivered on 3 Oct, quotation attached",
      },
      HEADS,
    );
    expect(r.missing).toEqual([]);
  });
  it("rejects a wrong contact number", () => {
    expect(checkBill({ ...base, contact: "0171234" }, HEADS).missing).toContain(
      "Supplier contact number is not an 11-digit mobile number",
    );
  });
});

describe("Voucher summary", () => {
  it("names supplier, bill, amount and words", () => {
    const s = checkBill({ ...base, notes: "100 notebooks @ 120 taka each" }, HEADS).summary;
    expect(s).toContain("Dhaka Stationers");
    expect(s).toContain("DS-552");
    expect(s).toContain("PO-1001");
    expect(s).toContain("10 Oct 2026");
    expect(s).toContain("notebooks");
    expect(s).toContain("৳12,500");
    expect(s).toContain("Twelve Thousand Five Hundred Taka Only");
    expect(s).toContain("Bill image attached");
  });
  it("warns about VAT on a large bill without it", () => {
    expect(checkBill({ ...base, amount: 18500, notes: "electricity bill" }, HEADS).summary).toMatch(
      /No VAT\/AIT mentioned/,
    );
  });
});

describe("Words and numbers that look alike", () => {
  const check = (notes: string, amount = 5000) => checkBill({ ...base, notes, amount }, HEADS);
  it("does not take ordinary words for goods", () => {
    expect(suggestHead("", "weekly follow-ups with vendor", HEADS).head).toBe("");
    expect(suggestHead("", "delivery date 3 Oct", HEADS).head).toBe("");
  });
  it("still knows UPS in capitals, small-letter brands and plurals", () => {
    expect(suggestHead("", "one UPS for the office", HEADS).head).toBe("Asset Purchase");
    expect(suggestHead("desco", "", HEADS).head).toBe("Utility Bills / Electricity");
    expect(suggestHead("", "bought 10 chairs and 5 tables", HEADS).head).toBe("Asset Purchase");
  });
  it("chairs 20 is a quantity, not Rs 20", () => {
    const r = check("office chairs 20 pcs");
    expect(r.missing).toContain("Unit price of each item");
    expect(r.summary).toContain("office chairs");
  });
  it("total 100 notebooks is not a total of 100 taka", () => {
    const differs = (notes: string) =>
      check(notes).missing.some((m) => m.startsWith("Amount differs"));
    expect(differs("total 100 notebooks at tk 50 each")).toBe(false);
    expect(differs("total 4,500 taka")).toBe(true);
    expect(differs("total tk 4500 paid by cheque")).toBe(true);
    expect(differs("total 5,000 only")).toBe(false);
  });
  it("shows paisa in the summary", () => {
    expect(check("10 pens", 1250.75).summary).toContain(
      "৳1,250.75 (One Thousand Two Hundred Fifty Taka and Seventy Five Paisa Only)",
    );
  });
});
