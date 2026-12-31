import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// HR and payroll on the server, on an in-memory PostgreSQL with every committed migration applied.
// Each rule here is checked with concrete values.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const hrA: StaffIdentity = { employeeId: "EMP-002", name: "HR A", role: "hr_admin" };
const hrB: StaffIdentity = { employeeId: "EMP-003", name: "HR B", role: "hr_admin" };
const teacher: StaffIdentity = { employeeId: "EMP-014", name: "Teacher", role: "teacher" };

let hr: typeof import("./hr-payroll.server");

/** Reads rows from PGlite. */
const q = async <T>(sql: string) => (await pg.query<T>(sql)).rows;

describe("HR and payroll on the server", () => {
  beforeAll(async () => {
    const files = readdirSync(DRIZZLE_DIR)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const file of files) {
      const sql = readFileSync(join(DRIZZLE_DIR, file), "utf8");
      await pg.exec(sql.split("--> statement-breakpoint").join("\n"));
    }
    await pg.query(`INSERT INTO employees (employee_id, name, role, login_active) VALUES
      ('EMP-002', 'HR A', 'hr_admin', true),
      ('EMP-003', 'HR B', 'hr_admin', true),
      ('EMP-014', 'Teacher', 'teacher', true)`);
    hr = await import("./hr-payroll.server");
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("refuses a salary change from a user without module.hr", async () => {
    const res = await hr.proposeSalaryChange(
      { employeeId: "EMP-014", increment: 5000, month: "2026-12" },
      teacher,
    );
    expect(res.ok).toBe(false);
  });

  it("a salary change moves the gross only after another HR person approves it", async () => {
    const proposed = await hr.proposeSalaryChange(
      { employeeId: "EMP-014", increment: 30000, month: "2026-12" },
      hrA,
    );
    expect(proposed.ok).toBe(true);
    if (!proposed.ok || !proposed.id) return;
    const [before] = await q<{ n: number }>(
      `SELECT count(*)::int AS n FROM pay_profiles WHERE employee_id='EMP-014'`,
    );
    expect(before?.n).toBe(0);

    expect(await hr.decideSalaryChange(proposed.id, "Approve", hrA)).toEqual({
      ok: false,
      message: "You cannot approve your own request.",
    });
    expect((await hr.decideSalaryChange(proposed.id, "Approve", hrB)).ok).toBe(true);
    const [gross] = await q<{ gross: string }>(
      `SELECT gross FROM pay_profiles WHERE employee_id='EMP-014'`,
    );
    expect(Number(gross?.gross)).toBe(30000);
  });

  it("a decided salary change cannot be decided again", async () => {
    const proposed = await hr.proposeSalaryChange(
      { employeeId: "EMP-014", increment: 1000, month: "2026-12" },
      hrA,
    );
    if (!proposed.ok || !proposed.id) throw new Error("proposal failed");
    await hr.decideSalaryChange(proposed.id, "Reject", hrB);
    expect(await hr.decideSalaryChange(proposed.id, "Approve", hrB)).toEqual({
      ok: false,
      message: "This is already decided.",
    });
    const [gross] = await q<{ gross: string }>(
      `SELECT gross FROM pay_profiles WHERE employee_id='EMP-014'`,
    );
    expect(Number(gross?.gross)).toBe(30000);
  });

  it("refuses a salary cut below zero", async () => {
    const res = await hr.proposeSalaryChange(
      { employeeId: "EMP-014", increment: -30001, month: "2026-12" },
      hrA,
    );
    expect(res).toEqual({ ok: false, message: "The new salary cannot be below 0." });
  });

  it("overtime is bounded to 300 hours", async () => {
    const ok = await hr.setMonthInputs(
      {
        employeeId: "EMP-014",
        month: "2026-12",
        overtimeHours: 12.5,
        festival: 0,
        adjustmentAdd: 0,
        adjustmentDeduct: 0,
        adjustmentNote: "",
      },
      hrA,
    );
    expect(ok.ok).toBe(true);
    const bad = await hr.setMonthInputs(
      {
        employeeId: "EMP-014",
        month: "2026-12",
        overtimeHours: 301,
        festival: 0,
        adjustmentAdd: 0,
        adjustmentDeduct: 0,
        adjustmentNote: "",
      },
      hrA,
    );
    expect(bad).toEqual({ ok: false, message: "Overtime is 0 to 300 hours." });
  });

  it("a teacher can record only their own check-in", async () => {
    const own = await hr.recordCheckin(
      { employeeId: "EMP-014", day: "2026-12-07", inTime: "08:10", outTime: "16:00" },
      teacher,
    );
    expect(own.ok).toBe(true);
    const other = await hr.recordCheckin(
      { employeeId: "EMP-002", day: "2026-12-07", inTime: "08:10", outTime: null },
      teacher,
    );
    expect(other).toEqual({ ok: false, message: "You can record only your own check-in." });
  });

  it("refuses a check-out before the check-in", async () => {
    const res = await hr.recordCheckin(
      { employeeId: "EMP-014", day: "2026-12-08", inTime: "16:00", outTime: "08:00" },
      teacher,
    );
    expect(res).toEqual({ ok: false, message: "Check-out is before check-in." });
  });

  it("a leave request counts both ends, and the applicant cannot decide it", async () => {
    const req = await hr.requestLeave(
      { type: "Casual", from: "2026-12-10", to: "2026-12-12", reason: "Family", contact: "" },
      teacher,
    );
    expect(req.ok).toBe(true);
    if (!req.ok || !req.id) return;
    const [row] = await q<{ days: number }>(`SELECT days FROM leave_requests WHERE id='${req.id}'`);
    expect(row?.days).toBe(3);
    expect(await hr.decideLeave(req.id, "Approve", teacher)).toEqual({
      ok: false,
      message: "You cannot decide leave.",
    });
    expect((await hr.decideLeave(req.id, "Approve", hrA)).ok).toBe(true);
  });

  it("the database refuses a leave approved by the applicant, even if the code is skipped", async () => {
    await expect(
      pg.query(
        `INSERT INTO leave_requests (id, employee_id, type, from_day, to_day, days, status, applied_on, decided_by, decided_on)
         VALUES ('L-BAD', 'EMP-014', 'Casual', '2026-12-20', '2026-12-20', 1, 'Approved', '2026-12-01', 'EMP-014', '2026-12-01')`,
      ),
    ).rejects.toThrow();
  });

  it("an exit interview rating must be 1 to 5", async () => {
    const bad = await hr.recordExitInterview(
      {
        employeeId: "EMP-014",
        day: "2026-12-30",
        reasons: ["Salary"],
        strongest: "",
        improve: "",
        supervisor: "",
        rating: 6,
      },
      hrA,
    );
    expect(bad).toEqual({ ok: false, message: "Rating is 1 to 5." });
  });

  it("a resignation cannot be approved by the employee who sent it", async () => {
    const req = await hr.requestResign(
      { lastDay: "2027-01-31", reason: "Moving", approverId: "EMP-002" },
      teacher,
    );
    expect(req.ok).toBe(true);
    if (!req.ok || !req.id) return;
    expect(await hr.decideResign(req.id, "Approve", teacher)).toEqual({
      ok: false,
      message: "You cannot decide resignations.",
    });
    expect((await hr.decideResign(req.id, "Approve", hrA)).ok).toBe(true);
  });
});
