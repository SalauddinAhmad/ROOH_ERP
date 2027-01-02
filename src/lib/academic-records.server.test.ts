import { beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Real SQL on an in-memory PostgreSQL with every committed migration applied.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });
vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const teacher: StaffIdentity = { employeeId: "EMP-TE", name: "Teacher", role: "teacher" };
const accountant: StaffIdentity = { employeeId: "EMP-AC", name: "Accounts", role: "accountant" };

const rec = await import("./academic-records.server");

// 2026-01-04 is a Sunday (school day). 2026-01-02 is a Friday (weekend unless special).
const SUNDAY = "2026-01-04";
const FRIDAY = "2026-01-02";
const FUTURE = "2099-01-04";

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
    `INSERT INTO employees (employee_id, name, role) VALUES ('EMP-TE','Teacher','teacher'),('EMP-AC','Accounts','accountant')`,
  );
  await pg.query(
    `INSERT INTO branches (id, name) VALUES ('BR-1','Uttara') ON CONFLICT (id) DO NOTHING`,
  );
  await pg.query(
    `INSERT INTO students (student_id, name, class_name, section, branch_id, status, profile) VALUES
      ('S-100','Rahim','Class 4','A','BR-1','Active','{}'),
      ('S-101','Karim','Class 4','A','BR-1','Active','{}'),
      ('S-102','Old Boy','Class 4','A','BR-1','Alumni','{}')`,
  );
});

const count = async (sql: string) => Number((await pg.query<{ n: number }>(sql)).rows[0]!.n);

describe("attendance register", () => {
  it("saves a Sunday register: P becomes present, A becomes absent, one audit row", async () => {
    const r = await rec.saveAttendance(teacher, {
      className: "Class 4",
      section: "A",
      date: SUNDAY,
      special: false,
      marks: { "S-100": "P", "S-101": "A" },
    });
    expect(r.ok).toBe(true);
    const rows = await pg.query<{ student_id: string; status: string }>(
      `SELECT student_id, status FROM attendance WHERE day = '${SUNDAY}' ORDER BY student_id`,
    );
    expect(rows.rows).toEqual([
      { student_id: "S-100", status: "present" },
      { student_id: "S-101", status: "absent" },
    ]);
    expect(
      await count(`SELECT count(*)::int AS n FROM audit_log WHERE action = 'attendance.saved'`),
    ).toBe(1);
  });

  it("re-saving the same day updates the row and never duplicates it", async () => {
    const r = await rec.saveAttendance(teacher, {
      className: "Class 4",
      section: "A",
      date: SUNDAY,
      special: false,
      marks: { "S-100": "L", "S-101": "P" },
    });
    expect(r.ok).toBe(true);
    expect(await count(`SELECT count(*)::int AS n FROM attendance WHERE day = '${SUNDAY}'`)).toBe(
      2,
    );
    const loaded = await rec.loadAttendance(teacher, "Class 4", "A", SUNDAY);
    expect(loaded).toEqual({ "S-100": "L", "S-101": "P" });
  });

  it("refuses a Friday unless it is a special class day", async () => {
    const base = {
      className: "Class 4",
      section: "A",
      date: FRIDAY,
      marks: { "S-100": "P" as const, "S-101": "P" as const },
    };
    const refused = await rec.saveAttendance(teacher, { ...base, special: false });
    expect(refused.ok).toBe(false);
    const accepted = await rec.saveAttendance(teacher, { ...base, special: true });
    expect(accepted.ok).toBe(true);
  });

  it("refuses a future date", async () => {
    const r = await rec.saveAttendance(teacher, {
      className: "Class 4",
      section: "A",
      date: FUTURE,
      special: false,
      marks: { "S-100": "P", "S-101": "P" },
    });
    expect(r).toEqual({ ok: false, message: "Attendance can’t be taken for a future date." });
  });

  it("refuses a register that leaves a student unmarked, and writes nothing", async () => {
    const before = await count(
      `SELECT count(*)::int AS n FROM attendance WHERE day = '2026-01-11'`,
    );
    const r = await rec.saveAttendance(teacher, {
      className: "Class 4",
      section: "A",
      date: "2026-01-11",
      special: false,
      marks: { "S-100": "P" },
    });
    expect(r).toEqual({ ok: false, message: "1 student(s) not marked yet." });
    expect(await count(`SELECT count(*)::int AS n FROM attendance WHERE day = '2026-01-11'`)).toBe(
      before,
    );
  });

  it("refuses an alumni student who is not on the active roster", async () => {
    const r = await rec.saveAttendance(teacher, {
      className: "Class 4",
      section: "A",
      date: SUNDAY,
      special: false,
      marks: { "S-100": "P", "S-101": "P", "S-102": "P" },
    });
    expect(r.ok).toBe(false);
  });

  it("refuses a user without module.academics", async () => {
    const r = await rec.saveAttendance(accountant, {
      className: "Class 4",
      section: "A",
      date: SUNDAY,
      special: false,
      marks: { "S-100": "P", "S-101": "P" },
    });
    expect(r).toEqual({ ok: false, message: "You do not have access to attendance." });
    expect(await rec.loadAttendance(accountant, "Class 4", "A", SUNDAY)).toBeNull();
  });
});

describe("term exam marks", () => {
  it("saves marks out of 100 and reloads them exactly", async () => {
    const r = await rec.saveExamMarks(teacher, {
      term: "Mid Term",
      className: "Class 4",
      section: "A",
      subject: "English",
      marks: { "S-100": 72.5, "S-101": 40 },
    });
    expect(r.ok).toBe(true);
    expect(await rec.loadExamMarks(teacher, "Mid Term", "Class 4", "A", "English")).toEqual({
      "S-100": 72.5,
      "S-101": 40,
    });
  });

  it("a correction updates the same row, so one student has one mark per subject and term", async () => {
    await rec.saveExamMarks(teacher, {
      term: "Mid Term",
      className: "Class 4",
      section: "A",
      subject: "English",
      marks: { "S-100": 80 },
    });
    expect(
      await count(
        `SELECT count(*)::int AS n FROM exam_marks WHERE student_id = 'S-100' AND subject = 'English'`,
      ),
    ).toBe(1);
    expect(
      (await rec.loadExamMarks(teacher, "Mid Term", "Class 4", "A", "English"))!["S-100"],
    ).toBe(80);
  });

  it("refuses marks above 100, below 0, and more than two decimals", async () => {
    const base = {
      term: "Final Term" as const,
      className: "Class 4",
      section: "A",
      subject: "Maths",
    };
    expect((await rec.saveExamMarks(teacher, { ...base, marks: { "S-100": 101 } })).ok).toBe(false);
    expect((await rec.saveExamMarks(teacher, { ...base, marks: { "S-100": -1 } })).ok).toBe(false);
    expect((await rec.saveExamMarks(teacher, { ...base, marks: { "S-100": 33.333 } })).ok).toBe(
      false,
    );
  });

  it("the database refuses a second mark for the same student, term and subject with no session", async () => {
    await pg.query(
      `INSERT INTO exam_marks (student_id, session_id, term, subject, marks, full_marks, entered_by)
       VALUES ('S-101', NULL, 'Final Term', 'Science', 60, 100, 'EMP-TE')`,
    );
    await expect(
      pg.query(
        `INSERT INTO exam_marks (student_id, session_id, term, subject, marks, full_marks, entered_by)
         VALUES ('S-101', NULL, 'Final Term', 'Science', 61, 100, 'EMP-TE')`,
      ),
    ).rejects.toThrow();
  });

  it("refuses a user without module.exams", async () => {
    const r = await rec.saveExamMarks(accountant, {
      term: "Mid Term",
      className: "Class 4",
      section: "A",
      subject: "English",
      marks: { "S-100": 50 },
    });
    expect(r).toEqual({ ok: false, message: "You do not have access to exam marks." });
  });
});
