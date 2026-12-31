import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Server-side class-work use of a class-section or subject, on an in-memory PostgreSQL with every
// committed migration applied. Archived rows must not block removal.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const teacherA: StaffIdentity = { employeeId: "emp-3", name: "Teacher A", role: "teacher" };
const hr: StaffIdentity = { employeeId: "emp-4", name: "HR", role: "hr_admin" };

const lesson = {
  term: "Mid Term" as const,
  className: "Grade 4",
  subject: "Mathematics",
  week: "Week - 1",
  chapter: "1",
  topic: "Fractions",
  lesson: "Halves and quarters",
  duration: "40 min",
};

let usage: typeof import("./academic-usage.server");
let classWork: typeof import("./academic-class-work.server");

describe("academic usage on the server", () => {
  beforeAll(async () => {
    const files = readdirSync(DRIZZLE_DIR)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const file of files) {
      const sql = readFileSync(join(DRIZZLE_DIR, file), "utf8");
      await pg.exec(sql.split("--> statement-breakpoint").join("\n"));
    }
    await pg.query(`INSERT INTO employees (employee_id, name, role, login_active) VALUES
      ('emp-3', 'Teacher A', 'teacher', true),
      ('emp-4', 'HR', 'hr_admin', true)`);
    await pg.query(`INSERT INTO students (student_id, name, status, class_name, section) VALUES
      ('S-1', 'Rafi', 'Active', 'Grade 4', 'A'),
      ('S-2', 'Nila', 'Active', 'Grade 4', 'A')`);
    await pg.query(`INSERT INTO academic_tasks (id, kind, term, task_date, class_name, section, subject, title, full_marks) VALUES
      ('HW-4', 'Home Work', 'Mid Term', '2026-10-10', 'Grade 4', 'A', 'Mathematics', 'Page 12', 10)`);
    usage = await import("./academic-usage.server");
    classWork = await import("./academic-class-work.server");
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("refuses a user without module.academics or module.students", async () => {
    const res = await usage.academicUse(hr, { className: "Grade 4", section: "A" });
    expect(res.ok).toBe(false);
  });

  it("reports nothing for a class-section and subject with no class work", async () => {
    expect(await usage.academicUse(teacherA, { className: "Grade 4", section: "A" })).toEqual({
      ok: true,
      use: null,
    });
    expect(await usage.academicUse(teacherA, { className: "Grade 4", subject: "Science" })).toEqual(
      {
        ok: true,
        use: null,
      },
    );
  });

  it("a lesson plan blocks removing its subject, but not another subject", async () => {
    const saved = await classWork.saveLessonPlan(teacherA, lesson);
    expect(saved.ok).toBe(true);
    expect(
      await usage.academicUse(teacherA, { className: "Grade 4", subject: "Mathematics" }),
    ).toEqual({ ok: true, use: "lesson plans" });
    expect(await usage.academicUse(teacherA, { className: "Grade 4", subject: "Science" })).toEqual(
      {
        ok: true,
        use: null,
      },
    );
  });

  it("a project group blocks removing its class-section", async () => {
    const saved = await classWork.saveGroup(teacherA, {
      className: "Grade 4",
      section: "A",
      name: "Team 1",
      subject: "Mathematics",
      topic: "Fractions",
      members: ["S-1", "S-2"],
    });
    expect(saved.ok).toBe(true);
    expect(await usage.academicUse(teacherA, { className: "Grade 4", section: "A" })).toEqual({
      ok: true,
      use: "project groups",
    });
  });

  it("archived class work no longer blocks", async () => {
    const [group] = (
      await pg.query<{ id: string }>(
        `SELECT id FROM academic_groups WHERE class_name = 'Grade 4' AND section = 'A' AND archived_at IS NULL`,
      )
    ).rows;
    expect(group).toBeDefined();
    const archived = await classWork.archiveGroup(teacherA, group!.id);
    expect(archived.ok).toBe(true);
    expect(await usage.academicUse(teacherA, { className: "Grade 4", section: "A" })).toEqual({
      ok: true,
      use: null,
    });
  });
});
