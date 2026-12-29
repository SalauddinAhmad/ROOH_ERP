import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// The browser reads its finance state through loadFinanceState(). Here it runs against an in-memory
// PostgreSQL (PGlite) with every committed migration applied, after real server writes.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

vi.mock("./finance-controls.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./finance-controls.server")>()),
  getLatestClosedMonth: async () => null,
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");

const chairman: StaffIdentity = { employeeId: "emp-1", name: "Chairman", role: "super_admin" };
const accountant: StaffIdentity = {
  employeeId: "emp-2",
  name: "Accountant",
  role: "head_accountant",
};

describe("loadFinanceState", () => {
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
      ('emp-3', 'Teacher', 'teacher'),
      ('emp-4', 'HR', 'hr_admin')`);
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("is empty on a fresh database, with zero openings", async () => {
    const { loadFinanceState } = await import("./finance-state.server");
    const state = await loadFinanceState();
    expect(state.opening).toEqual({ Cash: 0, Bank: 0, Other: 0 });
    expect(state.petty).toEqual([]);
    expect(state.bills).toEqual([]);
    expect(state.karz).toEqual([]);
    expect(state.budgets).toEqual([]);
  });

  it("reads back the opening, petty cash lines and karz written on the server", async () => {
    const { loadFinanceState } = await import("./finance-state.server");
    const { setOpeningBalance } = await import("./finance-opening.server");
    const { assignPetty, addPettyLine } = await import("./finance-petty-bills.server");
    const { requestKarz, signKarz } = await import("./finance-karz.server");

    expect(
      await setOpeningBalance({ account: "Cash", amount: 1000, asOf: "2026-01-01" }, chairman),
    ).toMatchObject({ ok: true });
    expect(
      await assignPetty({ empId: "emp-3", day: "2026-02-01", assigned: 300 }, accountant, "PA-1"),
    ).toEqual({ ok: true });
    expect(
      await addPettyLine(
        "PA-1",
        { day: "2026-02-02", description: "Chalk", amount: 50 },
        accountant,
      ),
    ).toEqual({ ok: true });
    expect(
      await requestKarz(
        {
          empId: "emp-3",
          designation: "Teacher",
          day: "2026-02-03",
          reason: "Medical",
          amount: 6000,
          months: 6,
          session: "2026-2027",
        },
        { employeeId: "emp-3", name: "Teacher", role: "teacher" },
        "KZ-1",
      ),
    ).toEqual({ ok: true });
    expect(
      await signKarz("KZ-1", "HR", "Approved", {
        employeeId: "emp-4",
        name: "HR",
        role: "hr_admin",
      }),
    ).toEqual({ ok: true });

    const state = await loadFinanceState();
    expect(state.opening.Cash).toBe(1000);
    expect(state.opening.Bank).toBe(0);

    expect(state.petty).toHaveLength(1);
    expect(state.petty[0]).toMatchObject({
      id: "PA-1",
      empId: "emp-3",
      assigned: 300,
      settled: false,
      lines: [{ description: "Chalk", amount: 50, date: "2026-02-02" }],
    });

    expect(state.karz).toHaveLength(1);
    expect(state.karz[0]).toMatchObject({
      id: "KZ-1",
      empId: "emp-3",
      amount: 6000,
      months: 6,
      approvals: { HR: "Approved", Manager: "Pending", "Super Admin": "Pending" },
      disbursed: undefined,
    });
  });
});
