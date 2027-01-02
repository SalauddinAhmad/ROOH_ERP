import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Salary sheet workflow (F30–F31) on the server, on an in-memory PostgreSQL (PGlite) with every
// committed migration applied. The server computes the sheet itself. The clock stands at 10 June 2026.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const who = (employeeId: string, role: string): StaffIdentity => ({
  employeeId,
  name: employeeId,
  role,
});
const md = who("emp-1", "super_admin");
const hr = who("emp-4", "hr_admin");
const teacher = who("emp-6", "teacher");
const inactiveMd = who("emp-5", "super_admin");

const key = () => ({ idempotencyKey: crypto.randomUUID() });

describe("salary sheet workflow on the server", () => {
  let runs: typeof import("./payroll-run.server");
  let inputs: typeof import("./hr-payroll.server");

  beforeAll(async () => {
    vi.useFakeTimers({ now: new Date("2026-06-10T09:30:00+06:00"), toFake: ["Date"] });
    const files = readdirSync(DRIZZLE_DIR)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const file of files) {
      const sql = readFileSync(join(DRIZZLE_DIR, file), "utf8");
      await pg.exec(sql.split("--> statement-breakpoint").join("\n"));
    }
    await pg.query(`INSERT INTO employees (employee_id, name, role, login_active, profile) VALUES
      ('emp-1', 'Managing Director', 'super_admin', true, '{"joined":"2020-01-01"}'),
      ('emp-4', 'HR', 'hr_admin', true, '{"joined":"2020-01-01"}'),
      ('emp-6', 'Staff A', 'teacher', true, '{"joined":"2020-01-01"}'),
      ('emp-5', 'Old MD', 'super_admin', false, '{"joined":"2026-05-01"}')`);
    await pg.query(`INSERT INTO pay_profiles (employee_id, gross) VALUES ('emp-6', 30000)`);
    runs = await import("./payroll-run.server");
    inputs = await import("./hr-payroll.server");
  }, 60_000);

  afterAll(async () => {
    vi.useRealTimers();
    await pg.close();
  });

  /** The sheet as a screen that has just loaded shows it. */
  const seen = async (month: string) => {
    const { hrSnapshot } = await import("./hr-reads.server");
    const { salarySheet } = await import("./payroll-store");
    const rows = salarySheet(month, (await hrSnapshot(hr))!);
    return rows.map((r) => ({ empId: r.empId, net: r.net }));
  };
  const send = async (month: string, by = hr) =>
    runs.submitPayRun({ month, seen: await seen(month), ...key() }, by);
  const decide = (month: string, decision: "Approve" | "Return", reason = "", by = md) =>
    runs.decidePayRun({ month, decision, reason, ...key() }, by);
  const stored = async (month: string) => {
    const r = await pg.query<{
      status: string;
      submitted_by: string;
      approved_by: string;
      returns: unknown[];
      rows: { empId: string; net: number; gross: number }[];
    }>(`SELECT * FROM pay_runs WHERE month = $1`, [month]);
    return r.rows[0];
  };
  const refused = (message: RegExp) => ({ ok: false, message: expect.stringMatching(message) });

  it("HR sends a past month; the server computes and locks the rows", async () => {
    expect((await send("2026-03")).ok).toBe(true);
    const r = await stored("2026-03");
    expect([r?.status, r?.submitted_by]).toEqual(["Waiting", "emp-4"]);
    expect(r?.rows.find((x) => x.empId === "emp-6")).toMatchObject({ gross: 30000, net: 30000 });
    expect(await send("2026-03")).toEqual(refused(/already sent/));
  });

  it("refuses figures that the server does not have", async () => {
    const wrong = (await seen("2026-04")).map((r) => ({ ...r, net: r.net + 1 }));
    expect(await runs.submitPayRun({ month: "2026-04", seen: wrong, ...key() }, hr)).toEqual(
      refused(/changed since this page was loaded/),
    );
    expect(await send("2026-07")).toEqual(refused(/has not started yet/));
    expect(await send("2026-04", teacher)).toEqual(refused(/permission/));
    expect(await send("2026-04", md)).toEqual(refused(/only approves/));
  });

  it("only an active Managing Director decides, and a return needs a reason", async () => {
    expect(await decide("2026-03", "Approve", "", hr)).toEqual(refused(/Only the Managing/));
    expect(await decide("2026-03", "Approve", "", inactiveMd)).toEqual(refused(/not active/));
    expect(await decide("2026-03", "Return", "   ")).toEqual(refused(/has to correct/));
    expect((await decide("2026-03", "Return", "Add the bonus")).ok).toBe(true);
    const r = await stored("2026-03");
    expect([r?.status, r?.returns.length]).toEqual(["Draft", 1]);
    expect((await send("2026-03")).ok).toBe(true);
    expect((await stored("2026-03"))?.returns).toHaveLength(1);
  });

  it("locks the amounts of a waiting month and refuses an approval that is out of date", async () => {
    const bonus = (month: string) =>
      inputs.setMonthInputs({ employeeId: "emp-6", month, festival: 1000, ...key() }, hr);
    expect(await bonus("2026-03")).toEqual(refused(/waiting for the Managing Director/));
    // The pay details can still change, and then the sheet no longer says what they say.
    await inputs.saveProfile({ employeeId: "emp-6", edit: { lunch: 500 }, ...key() }, hr);
    expect(await decide("2026-03", "Approve")).toEqual(refused(/changed after it was sent/));
    await decide("2026-03", "Return", "Lunch");
    expect((await send("2026-03")).ok).toBe(true);
    expect((await decide("2026-03", "Approve")).ok).toBe(true);
    const r = await stored("2026-03");
    expect([r?.status, r?.approved_by]).toEqual(["Approved", "emp-1"]);
    expect(await decide("2026-03", "Approve")).toEqual(refused(/not waiting/));
    expect(await bonus("2026-03")).toEqual(refused(/already approved/));
  });

  it("pays a raise for an approved month as arrears with the next sheet, once", async () => {
    const id = await inputs.proposeSalaryChange(
      { employeeId: "emp-6", increment: 3000, month: "2026-03", ...key() },
      hr,
    );
    if (!id.ok) throw new Error(id.message);
    expect(
      (await inputs.decideSalaryChange({ id: id.id, decision: "Approve", ...key() }, md)).ok,
    ).toBe(true);
    expect((await send("2026-04")).ok).toBe(true);
    const april = (await stored("2026-04"))!.rows.find((r) => r.empId === "emp-6");
    // 33,000 for April, less 500 lunch, plus March's 3,000 arrears.
    expect(april).toMatchObject({ gross: 33000, arrears: 3000, net: 35500 });
    expect((await decide("2026-04", "Approve")).ok).toBe(true);
    const paid = await pg.query<{ arrears_paid_in: string }>(
      `SELECT arrears_paid_in FROM salary_changes`,
    );
    expect(paid.rows).toEqual([{ arrears_paid_in: "2026-04" }]);
  });

  it("the database refuses an approval by the same person who sent the sheet", async () => {
    await expect(
      pg.query(
        `INSERT INTO pay_runs (month, status, rows, submitted_by, approved_by)
         VALUES ('2026-05', 'Approved', '[]', 'emp-4', 'emp-4')`,
      ),
    ).rejects.toThrow(/pay_runs_maker_checker_ck/);
  });

  it("writes an audit row for each send, approval and return", async () => {
    const r = await pg.query<{ action: string }>(
      `SELECT action FROM audit_log WHERE entity = 'pay_runs' ORDER BY id`,
    );
    expect(r.rows.map((x) => x.action)).toEqual([
      "payroll.submitted",
      "payroll.returned",
      "payroll.submitted",
      "payroll.returned",
      "payroll.submitted",
      "payroll.approved",
      "payroll.submitted",
      "payroll.approved",
    ]);
  });
});
