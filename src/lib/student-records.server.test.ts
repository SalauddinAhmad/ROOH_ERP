import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Real SQL on an in-memory PostgreSQL with every committed migration applied (same harness as the
// idempotency tests).
const pg = new PGlite();
const testDb = drizzle(pg, { schema });
vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const admin: StaffIdentity = { employeeId: "EMP-000", name: "Admin", role: "super_admin" };
const teacher: StaffIdentity = { employeeId: "EMP-T1", name: "Teacher", role: "teacher" };

const record = (over: Partial<Record<string, unknown>> = {}) => ({
  studentId: "RIS-2026-001",
  name: "Test Student",
  className: "Grade 4",
  section: "A",
  roll: "1",
  branchId: null,
  sessionId: null,
  status: "active",
  guardianName: "Test Guardian",
  guardianPhone: "01700000000",
  profile: { bloodGroup: "B+" },
  ...over,
});

describe("student records on the server", () => {
  beforeAll(async () => {
    const dir = join(process.cwd(), "drizzle");
    for (const file of readdirSync(dir)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort()) {
      await pg.exec(
        readFileSync(join(dir, file), "utf8").split("--> statement-breakpoint").join("\n"),
      );
    }
    await pg.query(
      `INSERT INTO employees (employee_id, name, role) VALUES ('EMP-000','Admin','super_admin'),('EMP-T1','Teacher','teacher')`,
    );
  }, 60_000);
  afterAll(async () => {
    await pg.close();
  });

  it("admits a new student and writes an audit row", async () => {
    const { saveStudentRecord } = await import("./student-records.server");
    expect(await saveStudentRecord(record(), admin)).toEqual({
      ok: true,
      studentId: "RIS-2026-001",
      created: true,
    });
    const audit = await pg.query(
      `SELECT action, actor_id FROM audit_log WHERE entity='students' AND entity_id='RIS-2026-001'`,
    );
    expect(audit.rows).toEqual([{ action: "students.admitted", actor_id: "EMP-000" }]);
  });

  it("updates the same Student ID instead of creating a second row", async () => {
    const { saveStudentRecord } = await import("./student-records.server");
    const res = await saveStudentRecord(record({ name: "Renamed Student" }), admin);
    expect(res).toMatchObject({ ok: true, created: false });
    const rows = await pg.query(`SELECT name FROM students WHERE student_id='RIS-2026-001'`);
    expect(rows.rows).toEqual([{ name: "Renamed Student" }]);
  });

  it("refuses a teacher without students.manage, and writes nothing", async () => {
    const { saveStudentRecord } = await import("./student-records.server");
    const res = await saveStudentRecord(record({ studentId: "RIS-2026-999" }), teacher);
    expect(res).toMatchObject({ ok: false });
    const rows = await pg.query(`SELECT 1 FROM students WHERE student_id='RIS-2026-999'`);
    expect(rows.rows).toHaveLength(0);
  });

  it("refuses an unknown status and an oversized profile", async () => {
    const { saveStudentRecord } = await import("./student-records.server");
    expect(await saveStudentRecord(record({ status: "deleted" }), admin)).toMatchObject({
      ok: false,
      message: "Unknown student status",
    });
    const big = { note: "x".repeat(70 * 1024) };
    expect(await saveStudentRecord(record({ profile: big }), admin)).toMatchObject({
      ok: false,
    });
  });

  it("lists students to a teacher (view permission) and refuses a role without it", async () => {
    const { listStudentRecords } = await import("./student-records.server");
    const list = await listStudentRecords(teacher);
    expect(list.ok && list.rows.map((r) => r.studentId)).toEqual(["RIS-2026-001"]);
    expect(list.ok && list.rows[0]?.profile).toEqual({});
    const full = await listStudentRecords(admin);
    expect(full.ok && full.rows[0]?.profile).toEqual({ bloodGroup: "B+" });
    const none: StaffIdentity = { employeeId: "EMP-X", name: "Staff", role: "staff" };
    expect(await listStudentRecords(none)).toMatchObject({ ok: false });
  });
});
