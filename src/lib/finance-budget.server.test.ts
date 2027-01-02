import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// The budget functions reach the database through getDb(). Here it returns an in-memory PostgreSQL
// (PGlite) with every committed migration applied, so the real SQL and row locks run.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");

const maker: StaffIdentity = { employeeId: "emp-2", name: "Accountant", role: "head_accountant" };
const chairman: StaffIdentity = { employeeId: "emp-1", name: "Chairman", role: "super_admin" };
const teacher: StaffIdentity = { employeeId: "emp-3", name: "Teacher", role: "teacher" };

const line = { purpose: "Food", unit: 100, qty: 5, details: "", remark: "" };

async function todayIso(): Promise<string> {
  return (await import("./dates")).today();
}

describe("budget approval on the server", () => {
  beforeAll(async () => {
    const files = readdirSync(DRIZZLE_DIR)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const file of files) {
      const sql = readFileSync(join(DRIZZLE_DIR, file), "utf8");
      await pg.exec(sql.split("--> statement-breakpoint").join("\n"));
    }
    await pg.query(`INSERT INTO employees (employee_id, name, role) VALUES
      ('emp-1', 'Chairman', 'super_admin'),
      ('emp-2', 'Accountant', 'head_accountant'),
      ('emp-3', 'Teacher', 'teacher')`);
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("the maker saves and submits, only the Chairman approves, and a decided budget stays decided", async () => {
    const { saveBudget, submitBudget, decideBudget } = await import("./finance-budget.server");
    const day = await todayIso();
    const base = { program: "Sports day", guests: 50, campus: "Uttara", day, lines: [line] };

    expect(await saveBudget(base, teacher, "BG-teacher")).toMatchObject({ ok: false });
    expect(await saveBudget(base, maker, "BG-1")).toEqual({ ok: true, id: "BG-1" });

    expect(await submitBudget("BG-1", chairman)).toMatchObject({ ok: false });
    expect(await submitBudget("BG-1", maker)).toEqual({ ok: true });
    expect(await submitBudget("BG-1", maker)).toMatchObject({ ok: false });

    expect(await decideBudget("BG-1", "Approved", maker)).toMatchObject({ ok: false });
    expect(await decideBudget("BG-1", "Approved", teacher)).toMatchObject({ ok: false });
    expect(await decideBudget("BG-1", "Approved", chairman)).toEqual({ ok: true });
    expect(await decideBudget("BG-1", "Rejected", chairman)).toMatchObject({ ok: false });

    const rows = await pg.query<{ status: string; decided_by: string }>(
      `SELECT status, decided_by FROM budgets WHERE id = 'BG-1'`,
    );
    expect(rows.rows).toEqual([{ status: "Approved", decided_by: "emp-1" }]);
  });

  it("refuses a submitted budget being edited", async () => {
    const { saveBudget, submitBudget } = await import("./finance-budget.server");
    const day = await todayIso();
    await saveBudget(
      { program: "Fair", guests: 0, campus: "Uttara", day, lines: [line] },
      maker,
      "BG-2",
    );
    await submitBudget("BG-2", maker);
    const edit = await saveBudget(
      { id: "BG-2", program: "Fair (changed)", guests: 0, campus: "Uttara", day, lines: [line] },
      maker,
      "BG-x",
    );
    expect(edit).toMatchObject({ ok: false });
  });

  it("refuses a line with a zero unit cost", async () => {
    const { saveBudget } = await import("./finance-budget.server");
    const day = await todayIso();
    const bad = await saveBudget(
      { program: "Bad", guests: 0, campus: "Uttara", day, lines: [{ ...line, unit: 0 }] },
      maker,
      "BG-3",
    );
    expect(bad).toMatchObject({ ok: false });
  });

  it("a double click or a retry creates one budget, and changed details are refused", async () => {
    const { saveBudget } = await import("./finance-budget.server");
    const day = await todayIso();
    const base = {
      program: "Picnic",
      guests: 10,
      campus: "Uttara",
      day,
      lines: [line],
      idempotencyKey: "budget-key-0001",
    };
    const [a, b] = await Promise.all([
      saveBudget(base, maker, "BG-a"),
      saveBudget(base, maker, "BG-b"),
    ]);
    expect(a).toMatchObject({ ok: true });
    expect(b).toMatchObject({ ok: true, id: (a as { id: string }).id, status: "Draft" });
    expect(await saveBudget({ ...base, guests: 11 }, maker, "BG-c")).toMatchObject({ ok: false });
    const rows = await pg.query(`SELECT id FROM budgets WHERE program = 'Picnic'`);
    expect(rows.rows).toHaveLength(1);
  });
});
