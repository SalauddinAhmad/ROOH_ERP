import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Petty cash and karz loans reach the database through getDb(). Here that is an in-memory PostgreSQL
// (PGlite) with every committed migration applied, so the real SQL, row locks and ledger run.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");

const chairman: StaffIdentity = { employeeId: "emp-1", name: "Chairman", role: "super_admin" };
const accountant: StaffIdentity = {
  employeeId: "emp-2",
  name: "Accountant",
  role: "head_accountant",
};
const chairman2: StaffIdentity = { employeeId: "emp-5", name: "Director", role: "super_admin" };
const teacher: StaffIdentity = { employeeId: "emp-3", name: "Teacher", role: "teacher" };
const hr: StaffIdentity = { employeeId: "emp-4", name: "HR", role: "hr_admin" };

async function todayIso(): Promise<string> {
  return (await import("./dates")).today();
}

describe("petty cash and karz on the server", () => {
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
      ('emp-4', 'HR', 'hr_admin'),
      ('emp-5', 'Director', 'super_admin')`);
    // 1000 of cash in hand, so the petty cash of 500 is covered. Dated before today so it posts.
    await pg.query(`INSERT INTO finance_ledger (day, account, head, direction, amount, source_type, source_id, posted_by, approved_by)
      VALUES ('2026-01-01', 'Cash', 'Opening balance', 'in', 1000, 'opening', 'OPEN-cash', 'emp-1', 'emp-1')`);
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("petty cash: assigned within cash, a zero line refused, settled once, closed after", async () => {
    const { assignPetty, addPettyLine, settlePetty } = await import("./finance-petty-bills.server");
    const day = await todayIso();

    expect(
      await assignPetty({ empId: "emp-3", day, assigned: 500 }, teacher, "PA-t"),
    ).toMatchObject({
      ok: false,
    });
    expect(await assignPetty({ empId: "emp-3", day, assigned: 500 }, accountant, "PA-1")).toEqual({
      ok: true,
    });
    expect(
      await assignPetty({ empId: "emp-3", day, assigned: 500 }, accountant, "PA-2"),
    ).toMatchObject({ ok: false });

    const line = { day, description: "Paper", amount: 200 };
    expect(await addPettyLine("PA-1", { ...line, amount: 0 }, accountant)).toMatchObject({
      ok: false,
    });
    expect(await addPettyLine("PA-1", line, accountant)).toEqual({ ok: true });

    expect(await settlePetty("PA-1", accountant)).toMatchObject({ ok: false });
    expect(await settlePetty("PA-1", chairman)).toEqual({ ok: true });
    expect(await settlePetty("PA-1", chairman)).toMatchObject({ ok: false });
    expect(await addPettyLine("PA-1", line, accountant)).toMatchObject({ ok: false });

    const rows = await pg.query<{ status: string }>(
      `SELECT status FROM petty_advances WHERE id = 'PA-1'`,
    );
    expect(rows.rows).toEqual([{ status: "Settled" }]);
  });

  it("karz: signed in order by the right people, never by the borrower", async () => {
    const { requestKarz, signKarz } = await import("./finance-karz.server");
    const day = await todayIso();
    const asked = await requestKarz(
      {
        empId: "emp-3",
        designation: "Teacher",
        day,
        reason: "Medical",
        amount: 12000,
        months: 6,
        session: "2026-2027",
      },
      teacher,
      "KZ-1",
    );
    expect(asked).toEqual({ ok: true });

    expect(await signKarz("KZ-1", "Manager", "Approved", chairman)).toMatchObject({ ok: false });
    expect(await signKarz("KZ-1", "HR", "Approved", teacher)).toMatchObject({ ok: false });
    expect(await signKarz("KZ-1", "HR", "Approved", hr)).toEqual({ ok: true });
    expect(await signKarz("KZ-1", "HR", "Rejected", hr)).toMatchObject({ ok: false });
    expect(await signKarz("KZ-1", "Manager", "Approved", chairman)).toEqual({ ok: true });

    // The Manager signer cannot also sign the Super Admin step, not even to reject it.
    for (const decision of ["Approved", "Rejected"] as const)
      expect(await signKarz("KZ-1", "Super Admin", decision, chairman)).toEqual({
        ok: false,
        message: "You already signed a step of this loan — another person must sign this one",
      });
    expect(await signKarz("KZ-1", "Super Admin", "Approved", chairman2)).toEqual({ ok: true });
    const rows = await pg.query<{ step: string; by_id: string }>(
      `SELECT step, by_id FROM karz_approvals WHERE loan_id = 'KZ-1' ORDER BY step`,
    );
    expect(rows.rows).toEqual([
      { step: "HR", by_id: "emp-4" },
      { step: "Manager", by_id: "emp-1" },
      { step: "Super Admin", by_id: "emp-5" },
    ]);
  });
});
