import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Salary sheet workflow (F30–F31) on the server. Runs on an in-memory PostgreSQL (PGlite) with every
// committed migration applied, so the real constraints, row locks and audit rows are exercised.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const md: StaffIdentity = { employeeId: "emp-1", name: "Managing Director", role: "super_admin" };
const hr: StaffIdentity = { employeeId: "emp-4", name: "HR", role: "hr_admin" };
const teacher: StaffIdentity = { employeeId: "emp-3", name: "Teacher", role: "teacher" };
const inactiveMd: StaffIdentity = { employeeId: "emp-5", name: "Old MD", role: "super_admin" };

const PAST = "2026-03";
const row = (empId: string, earning = 30000, deduction = 2000) => ({
  empId,
  totalEarning: earning,
  totalDeduction: deduction,
  net: earning - deduction,
  payableDays: 30,
  name: empId,
});

describe("salary sheet workflow on the server", () => {
  let submit: typeof import("./payroll-run.server").submitPayRun;
  let decide: typeof import("./payroll-run.server").decidePayRun;

  beforeAll(async () => {
    const files = readdirSync(DRIZZLE_DIR)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const file of files) {
      const sql = readFileSync(join(DRIZZLE_DIR, file), "utf8");
      await pg.exec(sql.split("--> statement-breakpoint").join("\n"));
    }
    await pg.query(`INSERT INTO employees (employee_id, name, role, login_active) VALUES
      ('emp-1', 'Managing Director', 'super_admin', true),
      ('emp-3', 'Teacher', 'teacher', true),
      ('emp-4', 'HR', 'hr_admin', true),
      ('emp-6', 'Staff A', 'teacher', true),
      ('emp-7', 'Staff B', 'teacher', true),
      ('emp-5', 'Old MD', 'super_admin', false)`);
    const server = await import("./payroll-run.server");
    submit = server.submitPayRun;
    decide = server.decidePayRun;
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  const stored = async (month: string) => {
    const r = await pg.query<{
      status: string;
      submitted_by: string;
      approved_by: string;
      returns: unknown[];
    }>(`SELECT status, submitted_by, approved_by, returns FROM pay_runs WHERE month = $1`, [month]);
    return r.rows[0];
  };

  it("HR sends a past month; the sheet is locked as Waiting", async () => {
    const res = await submit(PAST, [row("emp-6"), row("emp-7", 25000, 0)], hr);
    expect(res).toEqual({ ok: true });
    const r = await stored(PAST);
    expect(r?.status).toBe("Waiting");
    expect(r?.submitted_by).toBe("emp-4");
  });

  it("a sheet waiting for the MD cannot be sent again", async () => {
    const res = await submit(PAST, [row("emp-6")], hr);
    expect(res).toEqual({ ok: false, message: "This month's salary is already sent for approval" });
  });

  it("someone without the HR permission cannot send a sheet", async () => {
    const res = await submit("2026-04", [row("emp-6")], teacher);
    expect(res.ok).toBe(false);
  });

  it("the Managing Director cannot send the sheet (HR prepares, MD approves)", async () => {
    const res = await submit("2026-04", [row("emp-6")], md);
    expect(res).toEqual({
      ok: false,
      message: "HR prepares the salary sheet. The Managing Director only approves it",
    });
  });

  it("a future month is refused (F30)", async () => {
    const d = new Date();
    d.setUTCMonth(d.getUTCMonth() + 2);
    const future = d.toISOString().slice(0, 7);
    const res = await submit(future, [row("emp-6")], hr);
    expect(res).toEqual({ ok: false, message: `${future} has not started yet` });
  });

  it("refuses a sheet whose net does not equal earning minus deduction", async () => {
    const bad = { ...row("emp-6"), net: 99999 };
    const res = await submit("2026-04", [bad], hr);
    expect(res).toEqual({
      ok: false,
      message: "emp-6: net pay does not equal earning minus deduction",
    });
  });

  it("refuses an Employee ID that is not in the staff list", async () => {
    const res = await submit("2026-04", [row("emp-404")], hr);
    expect(res).toEqual({
      ok: false,
      message: "A row has an Employee ID that is not in the staff list",
    });
  });

  it("HR cannot approve; the sheet stays Waiting", async () => {
    const res = await decide(PAST, "Approve", "", hr);
    expect(res).toEqual({
      ok: false,
      message: "Only the Managing Director can decide a salary sheet",
    });
    expect((await stored(PAST))?.status).toBe("Waiting");
  });

  it("an inactive Super Admin account cannot decide", async () => {
    const res = await decide(PAST, "Approve", "", inactiveMd);
    expect(res.ok).toBe(false);
    expect((await stored(PAST))?.status).toBe("Waiting");
  });

  it("the MD cannot return a sheet without a reason", async () => {
    const res = await decide(PAST, "Return", "   ", md);
    expect(res).toEqual({ ok: false, message: "Write what HR has to correct" });
  });

  it("the MD returns the sheet with a reason; HR can send it again and the reason is kept", async () => {
    expect(await decide(PAST, "Return", "Staff B leave not applied", md)).toEqual({ ok: true });
    let r = await stored(PAST);
    expect(r?.status).toBe("Draft");
    expect(r?.returns).toHaveLength(1);
    expect(await submit(PAST, [row("emp-6"), row("emp-7", 25000, 0)], hr)).toEqual({ ok: true });
    r = await stored(PAST);
    expect(r?.status).toBe("Waiting");
    expect(r?.returns).toHaveLength(1);
  });

  it("the MD approves; the sheet is final and cannot be approved, returned or sent again", async () => {
    expect(await decide(PAST, "Approve", "", md)).toEqual({ ok: true });
    const r = await stored(PAST);
    expect(r?.status).toBe("Approved");
    expect(r?.approved_by).toBe("emp-1");
    expect(await decide(PAST, "Approve", "", md)).toEqual({
      ok: false,
      message: "This salary sheet is not waiting for approval",
    });
    expect((await submit(PAST, [row("emp-6")], hr)).ok).toBe(false);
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
      "payroll.approved",
    ]);
  });
});
