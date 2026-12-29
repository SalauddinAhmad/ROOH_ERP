import { describe, expect, it } from "vitest";
import {
  budgetDecideProblem,
  budgetEditProblem,
  budgetLinesProblem,
  budgetSubmitProblem,
} from "./finance-budget-rules";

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

describe("budget rules shared by browser and server", () => {
  const line = { purpose: "Food", unit: 100, qty: 5, details: "", remark: "" };

  it("every line needs a purpose, a unit cost and a quantity above zero", () => {
    expect(budgetLinesProblem([line])).toBeNull();
    expect(budgetLinesProblem([])).toMatch(/purpose/);
    expect(budgetLinesProblem([{ ...line, purpose: " " }])).toMatch(/purpose/);
    expect(budgetLinesProblem([{ ...line, unit: 0 }])).toMatch(/purpose/);
    expect(budgetLinesProblem([{ ...line, qty: 0 }])).toMatch(/purpose/);
  });

  it("only a draft is editable or submittable, and only by its maker", () => {
    expect(budgetEditProblem("Draft", "head_accountant", "head_accountant")).toBeNull();
    expect(budgetEditProblem("Draft", "head_accountant", "teacher")).toMatch(/made this budget/);
    expect(budgetEditProblem("Submitted", "head_accountant", "head_accountant")).toMatch(/draft/);
    expect(budgetSubmitProblem("Draft", "head_accountant", "head_accountant")).toBeNull();
    expect(budgetSubmitProblem("Draft", "head_accountant", "super_admin")).toMatch(
      /made this budget/,
    );
    expect(budgetSubmitProblem("Submitted", "head_accountant", "head_accountant")).toMatch(/draft/);
  });

  it("maker cannot decide, and only super_admin decides a submitted budget", () => {
    expect(
      budgetDecideProblem("Submitted", "head_accountant", "super_admin", "super_admin"),
    ).toBeNull();
    expect(
      budgetDecideProblem("Submitted", "head_accountant", "head_accountant", "super_admin"),
    ).toMatch(/another person/);
    expect(
      budgetDecideProblem("Submitted", "head_accountant", "teacher", "head_accountant"),
    ).toMatch(/cannot approve/);
    expect(
      budgetDecideProblem("Approved", "head_accountant", "super_admin", "super_admin"),
    ).toMatch(/Already decided/);
  });
});
