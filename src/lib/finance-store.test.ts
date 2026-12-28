import { beforeEach, describe, expect, it } from "vitest";
import { freshStorage } from "./test-helpers";

let memory: Map<string, string>;
beforeEach(() => {
  memory = freshStorage();
});

async function setup() {
  const { seedStaff, staffFixture } = await import("./test-fixtures");
  await seedStaff(
    (["teacher", "hr_admin", "head_accountant", "super_admin"] as const).map((role) =>
      staffFixture(role, role),
    ),
  );
  const { today } = await import("./dates");
  return { ...(await import("./finance-store")), today };
}

describe("posting dates and amounts", () => {
  it("refuses a future date, a broken date and a zero amount", async () => {
    const { postingError, today } = await setup();
    const { addDays } = await import("./dates");
    expect(postingError(addDays(today(), 1), 100)).toMatch(/not in the future/);
    expect(postingError("1/2/2026", 100)).toMatch(/valid date/);
    expect(postingError(today(), 0)).toMatch(/more than 0/);
    expect(postingError(today(), 100)).toBeNull();
  });
});

describe("budgets", () => {
  it("the maker submits and another approver decides, once", async () => {
    const { finance, getFinance, today } = await setup();
    const line = { purpose: "Food", unit: 100, qty: 5, details: "", remark: "" };
    const saved = finance.saveBudget({
      program: "Sports day",
      guests: 50,
      campus: "Uttara",
      date: today(),
      lines: [line],
      status: "Draft",
      byId: "head_accountant",
    });
    expect(saved.ok).toBe(true);
    const { id } = getFinance().budgets.find((b) => b.program === "Sports day")!;
    expect(finance.decideBudget(id, "Approved", "super_admin").ok).toBe(false);
    expect(finance.submitBudget(id, "super_admin").ok).toBe(false);
    expect(finance.submitBudget(id, "head_accountant").ok).toBe(true);
    expect(finance.decideBudget(id, "Approved", "head_accountant").ok).toBe(false);
    expect(finance.decideBudget(id, "Approved", "teacher").ok).toBe(false);
    expect(finance.decideBudget(id, "Approved", "super_admin").ok).toBe(true);
    expect(finance.decideBudget(id, "Rejected", "super_admin").ok).toBe(false);
  });
});

describe("karz (staff loan)", () => {
  it("is signed in order, by the right role, and never by the borrower", async () => {
    const { finance, getFinance, today } = await setup();
    const asked = finance.requestKarz({
      empId: "hr_admin",
      designation: "HR",
      date: today(),
      reason: "Medical",
      amount: 12000,
      months: 6,
      session: "2026-2027",
    });
    expect(asked.ok).toBe(true);
    const { id } = getFinance().karz.find((k) => k.empId === "hr_admin")!;
    const { hr, getEmployee } = await import("./hr-store");
    hr.upsertEmployee({ ...getEmployee("hr_admin")!, id: "hr_2" });
    expect(finance.signKarz(id, "HR", "Approved", "hr_admin").ok).toBe(false);
    expect(finance.signKarz(id, "Manager", "Approved", "super_admin").ok).toBe(false);
    expect(finance.signKarz(id, "HR", "Approved", "teacher").ok).toBe(false);
    expect(finance.signKarz(id, "HR", "Approved", "hr_2").ok).toBe(true);
    expect(finance.signKarz(id, "HR", "Rejected", "hr_2").ok).toBe(false);
    expect(finance.signKarz(id, "Manager", "Approved", "super_admin").ok).toBe(true);
    expect(getFinance().karz.find((k) => k.id === id)!.signedBy).toEqual({
      HR: "hr_2",
      Manager: "super_admin",
    });
  });
});

describe("petty cash", () => {
  it("is settled once and takes no spending afterwards", async () => {
    // Cash in hand must cover the 500 petty cash: the store has no opening-balance setter, so write one.
    memory.set(
      "rooh-finance-store-v1",
      JSON.stringify({ opening: { Cash: 1000, Bank: 0, Other: 0 } }),
    );
    const { finance, getFinance, today } = await setup();
    const given = finance.assignPetty({
      empId: "teacher",
      date: today(),
      assigned: 500,
      byId: "head_accountant",
    });
    expect(given.ok).toBe(true);
    const { id } = getFinance().petty.find((p) => p.empId === "teacher")!;
    const line = { date: today(), description: "Paper", amount: 200 };
    expect(finance.addPettyLine(id, { ...line, amount: 0 }).ok).toBe(false);
    expect(finance.addPettyLine(id, line).ok).toBe(true);
    expect(finance.settlePetty(id).ok).toBe(true);
    expect(finance.settlePetty(id).ok).toBe(false);
    expect(finance.addPettyLine(id, line).ok).toBe(false);
  });
});
