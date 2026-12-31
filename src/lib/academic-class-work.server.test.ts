import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import type { DiaryInput } from "./academic-class-work-rules";

// Lesson plans, diary and project groups on the server. Runs on an in-memory PostgreSQL (PGlite) with
// every committed migration applied, so the real constraints, row locks and archive rows are exercised.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const teacherA: StaffIdentity = { employeeId: "emp-3", name: "Teacher A", role: "teacher" };
const teacherB: StaffIdentity = { employeeId: "emp-6", name: "Teacher B", role: "teacher" };
// HR does not hold module.academics by default, so every academic write must be refused for them.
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

const diary = (over: Partial<DiaryInput> = {}): DiaryInput => ({
  date: "2026-10-11",
  term: "Mid Term" as const,
  className: "Grade 4",
  section: "A",
  studentId: "",
  subject: "Mathematics",
  homeworkId: "",
  classworkId: "",
  note: "Read page 12",
  ...over,
});

describe("lesson plans, diary and groups on the server", () => {
  let server: typeof import("./academic-class-work.server");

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
      ('emp-6', 'Teacher B', 'teacher', true),
      ('emp-4', 'HR', 'hr_admin', true)`);
    await pg.query(`INSERT INTO students (student_id, name, status, class_name, section) VALUES
      ('S-1', 'Rafi', 'Active', 'Grade 4', 'A'),
      ('S-2', 'Nila', 'Active', 'Grade 4', 'A'),
      ('S-3', 'Tanvir', 'Inactive', 'Grade 4', 'A'),
      ('S-9', 'Zara', 'Active', 'Grade 5', 'A')`);
    // Homework for Grade 4 / A and for Grade 5 / A, both in the Mid Term.
    await pg.query(`INSERT INTO academic_tasks (id, kind, term, task_date, class_name, section, subject, title, full_marks) VALUES
      ('HW-4', 'Home Work', 'Mid Term', '2026-10-10', 'Grade 4', 'A', 'Mathematics', 'Page 12', 10),
      ('HW-5', 'Home Work', 'Mid Term', '2026-10-10', 'Grade 5', 'A', 'Mathematics', 'Page 40', 10)`);
    server = await import("./academic-class-work.server");
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  describe("lesson plans", () => {
    it("refuses a user without module.academics and an invalid week", async () => {
      expect((await server.saveLessonPlan(hr, lesson)).ok).toBe(false);
      const bad = await server.saveLessonPlan(teacherA, { ...lesson, week: "Week - 9" });
      expect(bad).toEqual({ ok: false, message: "Pick a valid week." });
    });

    it("a teacher can send a plan; it waits as Pending", async () => {
      const res = await server.saveLessonPlan(teacherA, lesson);
      expect(res.ok).toBe(true);
      const id = (res as { id: string }).id;
      const [row] = (
        await pg.query<{ status: string; submitted_by: string }>(
          `SELECT status, submitted_by FROM academic_lesson_plans WHERE id = $1`,
          [id],
        )
      ).rows;
      expect(row).toMatchObject({ status: "Pending", submitted_by: "emp-3" });
    });

    it("refuses the sender deciding their own plan, then another teacher approves once", async () => {
      const id = (
        await pg.query<{ id: string }>(
          `SELECT id FROM academic_lesson_plans WHERE topic = 'Fractions' AND status = 'Pending' LIMIT 1`,
        )
      ).rows[0]!.id;
      expect(await server.decideLessonPlan(teacherA, id, "Approved")).toEqual({
        ok: false,
        message: "You cannot decide a lesson plan you sent.",
      });
      expect(await server.decideLessonPlan(teacherB, id, "Approved")).toEqual({ ok: true, id });
      expect(await server.decideLessonPlan(teacherB, id, "Returned")).toEqual({
        ok: false,
        message: "This lesson plan is already decided.",
      });
      const [row] = (
        await pg.query<{ status: string; decided_by: string }>(
          `SELECT status, decided_by FROM academic_lesson_plans WHERE id = $1`,
          [id],
        )
      ).rows;
      expect(row).toMatchObject({ status: "Approved", decided_by: "emp-6" });
    });

    it("the guardian sees only Approved plans of the student's class", async () => {
      const seen = await server.listApprovedLessonsForStudent("S-1");
      expect(seen.map((l) => l.topic)).toEqual(["Fractions"]);
      expect(await server.listApprovedLessonsForStudent("S-9")).toEqual([]);
    });

    it("editing an approved plan sends it back to Pending and hides it from the guardian", async () => {
      const id = (
        await pg.query<{ id: string }>(
          `SELECT id FROM academic_lesson_plans WHERE topic = 'Fractions' LIMIT 1`,
        )
      ).rows[0]!.id;
      expect(
        await server.saveLessonPlan(teacherA, { ...lesson, id, topic: "Fractions II" }),
      ).toEqual({
        ok: true,
        id,
      });
      const [row] = (
        await pg.query<{ status: string; decided_by: string | null }>(
          `SELECT status, decided_by FROM academic_lesson_plans WHERE id = $1`,
          [id],
        )
      ).rows;
      expect(row).toMatchObject({ status: "Pending", decided_by: null });
      expect(await server.listApprovedLessonsForStudent("S-1")).toEqual([]);
    });

    it("archiving keeps the row and drops it from the list", async () => {
      const id = (
        await pg.query<{ id: string }>(
          `SELECT id FROM academic_lesson_plans WHERE topic = 'Fractions II' LIMIT 1`,
        )
      ).rows[0]!.id;
      expect(await server.archiveLessonPlan(teacherA, id)).toEqual({ ok: true, id });
      const count = await pg.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM academic_lesson_plans WHERE id = $1 AND archived_at IS NOT NULL`,
        [id],
      );
      expect(count.rows[0]!.n).toBe(1);
      const list = await server.listLessonPlans(teacherA);
      expect(list?.some((l) => l.id === id)).toBe(false);
    });
  });

  describe("diary", () => {
    it("refuses a student who is not an active student of the class", async () => {
      expect(await server.saveDiaryEntry(teacherA, diary({ studentId: "S-3" }))).toEqual({
        ok: false,
        message: "S-3 is not an active student of Grade 4 - A.",
      });
    });

    it("refuses homework that belongs to another class", async () => {
      expect(await server.saveDiaryEntry(teacherA, diary({ homeworkId: "HW-5" }))).toEqual({
        ok: false,
        message: "The homework or class work is not in this class and term.",
      });
    });

    it("saves a class-wide note and a student note", async () => {
      expect((await server.saveDiaryEntry(teacherA, diary({ homeworkId: "HW-4" }))).ok).toBe(true);
      expect(
        (
          await server.saveDiaryEntry(
            teacherA,
            diary({ studentId: "S-1", note: "Ask about fractions" }),
          )
        ).ok,
      ).toBe(true);
    });

    it("the guardian sees only the student's own notes; the staff record also shows class-wide notes", async () => {
      const guardian = await server.listDiaryForGuardian("S-1");
      expect(guardian.map((d) => d.note)).toEqual(["Ask about fractions"]);
      const staff = await server.listDiaryForStudent(teacherA, "S-1");
      expect(staff?.map((d) => d.note).sort()).toEqual(["Ask about fractions", "Read page 12"]);
      expect(await server.listDiaryForStudent(hr, "S-1")).toBeNull();
    });

    it("archiving keeps the note but hides it", async () => {
      const id = (
        await pg.query<{ id: string }>(
          `SELECT id FROM academic_diary WHERE note = 'Ask about fractions' LIMIT 1`,
        )
      ).rows[0]!.id;
      expect(await server.archiveDiaryEntry(teacherA, id)).toEqual({ ok: true, id });
      expect((await server.listDiaryForGuardian("S-1")).length).toBe(0);
      const kept = await pg.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM academic_diary WHERE id = $1`,
        [id],
      );
      expect(kept.rows[0]!.n).toBe(1);
    });
  });

  describe("project groups", () => {
    const group = {
      className: "Grade 4",
      section: "A",
      name: "Team Falcon",
      subject: "Mathematics",
      topic: "Shapes",
    };

    it("refuses a group of one student", async () => {
      expect(await server.saveGroup(teacherA, { ...group, members: ["S-1"] })).toEqual({
        ok: false,
        message: "Pick at least 2 students.",
      });
    });

    it("refuses a student who is not in the class roster", async () => {
      expect(await server.saveGroup(teacherA, { ...group, members: ["S-1", "S-9"] })).toEqual({
        ok: false,
        message: "S-9 is not an active student of Grade 4 - A.",
      });
    });

    it("creates a group, then refuses a second group for the same subject with a shared student", async () => {
      const first = await server.saveGroup(teacherA, { ...group, members: ["S-1", "S-2"] });
      expect(first.ok).toBe(true);
      expect(
        await server.saveGroup(teacherA, { ...group, name: "Team Eagle", members: ["S-1", "S-2"] }),
      ).toEqual({ ok: false, message: "A student is already in another group for this subject." });
    });

    it("a student may join a group for a different subject", async () => {
      const res = await server.saveGroup(teacherA, {
        ...group,
        name: "Team Owl",
        subject: "English",
        members: ["S-1", "S-2"],
      });
      expect(res.ok).toBe(true);
    });

    it("archiving keeps the row and frees the students for that subject", async () => {
      const id = (
        await pg.query<{ id: string }>(
          `SELECT id FROM academic_groups WHERE name = 'Team Falcon' LIMIT 1`,
        )
      ).rows[0]!.id;
      expect(await server.archiveGroup(teacherA, id)).toEqual({ ok: true, id });
      const kept = await pg.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM academic_groups WHERE id = $1 AND archived_at IS NOT NULL`,
        [id],
      );
      expect(kept.rows[0]!.n).toBe(1);
      expect(
        (
          await server.saveGroup(teacherA, {
            ...group,
            name: "Team Eagle",
            members: ["S-1", "S-2"],
          })
        ).ok,
      ).toBe(true);
    });
  });
});
