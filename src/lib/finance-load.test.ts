import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { freshStorage } from "./test-helpers";

// Petty cash, Karz, bills and budgets are read from the server when their pages open. These tests
// check what the store tells the page, and that every such page waits for that read.
const answers: Array<() => Promise<unknown>> = [];
vi.mock("./finance-state.functions", () => ({
  loadFinanceStateFn: () => answers.shift()!(),
}));
const signing: Array<() => Promise<unknown>> = [];
vi.mock("./finance-karz.functions", () => ({
  signKarzFn: () => signing.shift()!(),
}));

const stateWith = (id: string) => ({
  opening: { Cash: 0, Bank: 0, Other: 0 },
  petty: [],
  bills: [],
  karz: [],
  budgets: [{ id }],
});

beforeEach(() => void freshStorage());

describe("reading petty cash, bills, budgets and Karz", () => {
  it("marks the copy unusable after a failed read, until a read succeeds", async () => {
    const { loadServerFinance, financeRead } = await import("./finance-store");
    answers.push(async () => {
      throw new Error("down");
    });
    expect((await loadServerFinance()).ok).toBe(false);
    expect(financeRead.failed()).toBe(true);
    answers.push(async () => stateWith("BG-1"));
    expect((await loadServerFinance()).ok).toBe(true);
    expect(financeRead.failed()).toBe(false);
  });

  it("drops an older answer that arrives late", async () => {
    const { loadServerFinance, getFinance } = await import("./finance-store");
    let release: (v: unknown) => void = () => {};
    answers.push(() => new Promise((resolve) => (release = resolve)));
    answers.push(async () => stateWith("BG-new"));
    const older = loadServerFinance();
    const newer = loadServerFinance();
    await newer;
    release(stateWith("BG-old"));
    expect((await older).ok).toBe(true);
    expect(getFinance().budgets.map((b) => b.id)).toEqual(["BG-new"]);
  });

  it("reads the server again after a refused or dropped write, so old rows do not stay", async () => {
    const { signKarz, getFinance, financeRead } = await import("./finance-store");
    signing.push(async () => ({ ok: false, message: "Already decided" }));
    answers.push(async () => stateWith("BG-after-refusal"));
    expect(await signKarz("KZ-1", "HR", "Approved")).toMatchObject({ ok: false });
    expect(getFinance().budgets.map((b) => b.id)).toEqual(["BG-after-refusal"]);

    // The connection drops and the read fails too: the page must not keep showing the old copy.
    const down = async () => {
      throw new Error("down");
    };
    signing.push(down);
    answers.push(down);
    expect(await signKarz("KZ-1", "HR", "Approved")).toMatchObject({ ok: false });
    expect(financeRead.failed()).toBe(true);
  });

  it("each page reads the server when it opens", () => {
    const text = readFileSync(
      join(process.cwd(), "src", "components", "app", "finance-ui.tsx"),
      "utf8",
    );
    for (const name of [
      "PettyCashPage",
      "PurchaseBillPage",
      "MakeBudgetPage",
      "BudgetListPage",
      "KarzRequestPage",
      "FinanceKarzApproval",
      "KarzManagementPage",
    ]) {
      const body = text.slice(text.indexOf(`function ${name}(`)).split("\n}\n")[0];
      expect(body, name).toMatch(/<ServerFinance>|useServerFinance\(\)/);
    }
  });
});
