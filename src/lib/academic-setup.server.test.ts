import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// The academic setup on an in-memory PostgreSQL (PGlite) with every committed migration applied, so the
// seeded defaults, the unique indexes, the audit rows and the archive flags are the real ones.
const pg = new PGlite();
const queries: string[] = [];
const testDb = drizzle(pg, { schema, logger: { logQuery: (q) => void queries.push(q) } });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const teacherA: StaffIdentity = { employeeId: "emp-3", name: "Teacher A", role: "teacher" };
const teacherB: StaffIdentity = { employeeId: "emp-6", name: "Teacher B", role: "teacher" };
const hr: StaffIdentity = { employeeId: "emp-4", name: "HR", role: "hr_admin" };

let server: typeof import("./academic-setup.server");
const data = () => server.academicData(teacherA);
const idOf = (r: { ok: boolean; id?: string }) => {
  if (!r.ok || !r.id) throw new Error(`not saved: ${JSON.stringify(r)}`);
  return r.id;
};
const count = async (sql: string) => (await pg.query<{ n: number }>(sql)).rows[0]!.n;

describe("academic setup on the server", () => {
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
      ('emp-7', 'Teacher C', 'teacher', true),
      ('emp-4', 'HR', 'hr_admin', true)`);
    await pg.query(`INSERT INTO students (student_id, name, status, class_name, section) VALUES
      ('S-1', 'Rafi', 'Active', 'Grade 4', 'A'),
      ('S-9', 'Zara', 'Active', 'Grade 5', 'A')`);
    server = await import("./academic-setup.server");
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("starts with the default classes, subjects and periods", async () => {
    const d = await data();
    // 8 classes (PG to Grade 5) with sections A and B.
    expect(d.sections).toHaveLength(16);
    expect(d.sections.every((s) => s.approved && s.session === "2026-2027")).toBe(true);
    // 3 Early Years classes x 5 subjects + 5 Primary classes x 7 subjects.
    expect(d.subjects).toHaveLength(50);
    expect(d.subjects.filter((s) => s.className === "PG" && !s.examEligible)).toMatchObject([
      { name: "Art & Craft" },
    ]);
    expect(d.periods.map((p) => p.start)).toEqual([
      "08:00",
      "08:45",
      "09:45",
      "10:30",
      "11:30",
      "12:15",
    ]);
  });

  it("refuses writes and hides setup from staff without the permission", async () => {
    expect(
      await server.addSubject(hr, {
        session: "2026-2027",
        className: "Grade 4",
        name: "Astronomy",
        examEligible: true,
      }),
    ).toMatchObject({ ok: false });
    expect(await server.addPeriod(hr)).toMatchObject({ ok: false });
    const seen = await server.academicData(hr);
    expect(seen.sections).toEqual([]);
    expect(seen.subjects).toEqual([]);
  });

  it("needs a second person to approve a section or a subject, and refuses a duplicate", async () => {
    const section = {
      session: "2026-2027",
      campus: "Campus-1",
      className: "Grade 9",
      section: "a",
      order: 9,
    };
    const id = idOf(await server.addSection(teacherA, section));
    expect(await server.addSection(teacherB, section)).toMatchObject({
      ok: false,
      message: "This class & section already exists for the session",
    });
    expect(await server.approveSection(teacherA, id)).toMatchObject({
      ok: false,
      message: "You cannot approve your own entry",
    });
    expect(await server.approveSection(teacherB, id)).toMatchObject({ ok: true });
    expect(await server.approveSection(teacherB, id)).toMatchObject({ ok: false });
    expect(await server.setSectionOrder(teacherA, id, 31)).toMatchObject({
      message: "Class order must be 1 to 30",
    });

    const subject = {
      session: "2026-2027",
      className: "Grade 9",
      name: "Astronomy",
      examEligible: true,
    };
    const sid = idOf(await server.addSubject(teacherA, subject));
    expect(await server.addSubject(teacherA, { ...subject, name: "ASTRONOMY" })).toMatchObject({
      message: "This subject already exists for the class",
    });
    expect(await server.approveSubject(teacherA, sid)).toMatchObject({ ok: false });
    expect(await server.approveSubject(teacherB, sid)).toMatchObject({ ok: true });
    // Renaming by teacher B sends it back, and B is then its maker.
    expect(
      await server.editSubject(teacherB, sid, {
        className: "Grade 9",
        name: "Space",
        examEligible: true,
      }),
    ).toMatchObject({ ok: true });
    expect((await data()).subjects.find((s) => s.id === sid)).toMatchObject({
      name: "Space",
      approved: false,
    });
    expect(await server.approveSubject(teacherB, sid)).toMatchObject({ ok: false });
    expect(await server.approveSubject(teacherA, sid)).toMatchObject({ ok: true });
  });

  it("keeps a subject that has class work, a routine slot or exam marks", async () => {
    const by = (className: string, name: string) =>
      data().then((d) => d.subjects.find((s) => s.className === className && s.name === name)!.id);
    await pg.query(`INSERT INTO academic_tasks (id, kind, term, task_date, class_name, section, subject, title, full_marks) VALUES
      ('HW-1', 'Home Work', 'Mid Term', '2026-10-10', 'Grade 4', 'A', 'Mathematics', 'Page 12', 10)`);
    await pg.query(`INSERT INTO exam_marks (student_id, term, subject, marks, full_marks) VALUES
      ('S-1', 'Mid Term', 'Science', 70, 100)`);
    await server.saveRoutineSlot(teacherA, {
      className: "Grade 4",
      section: "B",
      day: "Sunday",
      period: 1,
      subject: "English",
    });
    const maths = await by("Grade 4", "Mathematics");
    expect(await server.removeSubject(teacherA, maths)).toMatchObject({
      message: "Used in class work, lesson plans or diary — cannot delete",
    });
    expect(await server.removeSubject(teacherA, await by("Grade 4", "English"))).toMatchObject({
      message: "Used in the class routine — cannot delete",
    });
    expect(
      await server.editSubject(teacherA, await by("Grade 4", "Science"), {
        className: "Grade 4",
        name: "Physics",
        examEligible: true,
      }),
    ).toMatchObject({ message: "Used in exam marks — the class and name cannot change" });
    // An unused one is archived, not deleted.
    const ict = await by("Grade 4", "ICT");
    expect(await server.removeSubject(teacherA, ict)).toMatchObject({ ok: true });
    expect((await data()).subjects.some((s) => s.id === ict)).toBe(false);
    expect(
      await count(
        `SELECT count(*)::int AS n FROM academic_subjects WHERE id = '${ict}' AND archived_at IS NOT NULL`,
      ),
    ).toBe(1);
  });

  it("keeps a class-section with students or records, and removes an unused one", async () => {
    await pg.query(`INSERT INTO academic_diary (id, entry_date, term, class_name, section, subject, note) VALUES
      ('DY-1', '2026-10-11', 'Mid Term', 'Grade 3', 'A', 'English', 'Read')`);
    await pg.query(`INSERT INTO audit_log (action, entity, entity_id) VALUES
      ('attendance.saved', 'attendance', 'Grade 2|A|2026-10-11')`);
    for (const id of ["CS-Grade 4-A", "CS-Grade 3-A", "CS-Grade 2-A"])
      expect(await server.removeSection(teacherA, id)).toMatchObject({
        ok: false,
        message: expect.stringMatching(/cannot delete/),
      });
    expect(await server.removeSection(teacherA, "CS-PG-B")).toMatchObject({ ok: true });
    expect((await data()).sections.some((s) => s.id === "CS-PG-B")).toBe(false);
    // Grade 4 A has a student of this session; the same class of another session added by mistake can go.
    const other = idOf(
      await server.addSection(teacherA, {
        session: "2030-2031",
        campus: "Campus-1",
        className: "Grade 5",
        section: "C",
        order: 8,
      }),
    );
    expect(await server.removeSection(teacherA, other)).toMatchObject({ ok: true });
  });

  it("gives one class teacher one class; a co-ordinator may have several", async () => {
    const set = (className: string, field: "teacherId" | "coordinatorId", employeeId: string) =>
      server.setClassStaff(teacherA, { className, section: "A", field, employeeId });
    expect(await set("Grade 4", "teacherId", "emp-6")).toMatchObject({ ok: true });
    expect(await set("Grade 5", "teacherId", "emp-6")).toMatchObject({
      message: "This teacher is already class teacher of another class",
    });
    expect(await set("Grade 4", "coordinatorId", "emp-7")).toMatchObject({ ok: true });
    expect(await set("Grade 5", "coordinatorId", "emp-7")).toMatchObject({ ok: true });
    expect(await set("Grade 5", "teacherId", "nobody")).toMatchObject({ ok: false });
    expect((await data()).staff.find((s) => s.key === "Grade 4|A")).toEqual({
      key: "Grade 4|A",
      teacherId: "emp-6",
      coordinatorId: "emp-7",
    });
  });

  it("never puts a teacher in two classes in one period, even when saved at once", async () => {
    const slot = (className: string) =>
      server.saveRoutineSlot(teacherA, {
        className,
        section: "A",
        day: "Monday",
        period: 2,
        teacherId: "emp-7",
      });
    const both = await Promise.all([slot("Grade 4"), slot("Grade 5")]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(both.find((r) => !r.ok)).toMatchObject({
      message: expect.stringMatching(/^Teacher C already teaches Grade [45] - A in this period$/),
    });
    // The database refuses it even without the server rule.
    await expect(
      pg.query(
        `INSERT INTO academic_routine (class_name, section, day, period_no, teacher_id) VALUES ('Grade 1', 'A', 'Monday', 2, 'emp-7')`,
      ),
    ).rejects.toThrow(/academic_routine_teacher_uq/);
    expect(
      await server.saveRoutineSlot(teacherA, {
        className: "Grade 4",
        section: "A",
        day: "Monday",
        period: 2,
        subject: "Astrology",
      }),
    ).toMatchObject({ message: "Astrology is not an approved subject of Grade 4" });
  });

  it("adds a period after the last one and refuses a wrong time", async () => {
    const no = idOf(await server.addPeriod(teacherA));
    expect(no).toBe("7");
    expect((await data()).periods.at(-1)).toEqual({ no: 7, start: "13:00", end: "13:00" });
    expect(await server.updatePeriod(teacherA, 7, { end: "13:45" })).toMatchObject({ ok: true });
    expect(await server.updatePeriod(teacherA, 7, { end: "25:00" })).toMatchObject({ ok: false });
  });

  it("gives one class one substitute per period, and one teacher one class", async () => {
    // Sunday 2026-10-11. Teacher B has an own class in period 3.
    await server.saveRoutineSlot(teacherA, {
      className: "Grade 5",
      section: "B",
      day: "Sunday",
      period: 3,
      teacherId: "emp-6",
    });
    const cover = {
      date: "2026-10-11",
      term: "Mid Term" as const,
      className: "Grade 4",
      section: "B",
      period: 1,
      substituteId: "emp-7",
    };
    const id = idOf(await server.saveSubstitute(teacherA, cover));
    // The subject comes from the routine on the server.
    expect((await data()).substitutes[0]).toMatchObject({ subject: "English", status: "Assigned" });
    expect(
      await server.saveSubstitute(teacherA, { ...cover, substituteId: "emp-3" }),
    ).toMatchObject({ message: "This class already has a substitute for that period" });
    expect(await server.saveSubstitute(teacherA, { ...cover, section: "A" })).toMatchObject({
      message: "This teacher already covers another class in that period",
    });
    expect(
      await server.saveSubstitute(teacherA, { ...cover, period: 3, substituteId: "emp-6" }),
    ).toMatchObject({ message: "This teacher has their own class (Grade 5 - B) in that period" });
    expect(await server.saveSubstitute(teacherA, { ...cover, date: "2026-10-09" })).toMatchObject({
      ok: false,
    });
    expect(await server.markSubstituteDone(teacherA, id)).toMatchObject({ ok: true });
    expect(await server.archiveAcademic(teacherA, "substitute", id)).toMatchObject({ ok: false });
    expect(
      await server.saveSubstitute(teacherA, { ...cover, id, substituteId: "emp-3" }),
    ).toMatchObject({ message: "This substitution is already done" });
  });

  it("plans a week once, and keeps a removed plan in the database", async () => {
    const plan = {
      term: "Mid Term" as const,
      month: "2026-10",
      week: "Week - 1",
      className: "Grade 4",
      section: "A",
      rows: [
        {
          day: "Sunday" as const,
          subject: "English",
          books: "Reader",
          notebooks: "",
          classwork: "",
          homework: "",
        },
      ],
    };
    const id = idOf(await server.saveWeeklyPlan(teacherA, plan));
    expect(await server.saveWeeklyPlan(teacherB, plan)).toMatchObject({
      message: "This week is already planned for the class",
    });
    expect(await server.saveWeeklyPlan(teacherB, { ...plan, rows: [] })).toMatchObject({
      message: "Fill at least one day",
    });
    expect(await server.archiveAcademic(teacherA, "weekly", id)).toMatchObject({ ok: true });
    expect((await data()).weekly).toEqual([]);
    expect(await count(`SELECT count(*)::int AS n FROM academic_weekly_plans`)).toBe(1);
  });

  it("takes only students of the class into an extra class", async () => {
    const extra = {
      className: "Grade 4",
      section: "A",
      subject: "English",
      date: "2099-01-05",
      time: "14:00",
      note: "",
      students: ["S-1"],
    };
    expect(await server.saveExtraClass(teacherA, { ...extra, students: ["S-9"] })).toMatchObject({
      message: "S-9 is not an active student of Grade 4 - A.",
    });
    expect(await server.saveExtraClass(teacherA, { ...extra, date: "2020-01-05" })).toMatchObject({
      message: "Pick today or a future date",
    });
    expect(await server.saveExtraClass(teacherA, extra)).toMatchObject({ ok: true });
    expect((await data()).extras[0]).toMatchObject({ students: ["S-1"], by: "Teacher A" });
  });

  it("saves a meeting, and shows staff without academics only its calendar line", async () => {
    const meeting = {
      department: "Academic Department",
      title: "Term plan",
      date: "2026-10-12",
      items: [{ agenda: "Exams", outcome: "Dates set", assignee: "Office" }],
    };
    expect(await server.saveMeeting(teacherA, { ...meeting, items: [] })).toMatchObject({
      message: "Add at least one agenda point",
    });
    const id = idOf(await server.saveMeeting(teacherA, meeting));
    expect(await server.saveMeeting(teacherA, { ...meeting, id, title: "Plan" })).toMatchObject({
      ok: true,
    });
    expect((await data()).meetings).toMatchObject([{ title: "Plan", items: meeting.items }]);
    expect((await server.academicData(hr)).meetings).toMatchObject([{ title: "Plan", items: [] }]);
  });

  it("gives a guardian only the signed-in student's class", async () => {
    const mine = await server.guardianAcademics("S-1");
    expect(mine.subjects.every((s) => s.className === "Grade 4" && s.approved)).toBe(true);
    expect(Object.keys(mine.routine)).toEqual(["Grade 4|A"]);
    expect(mine.classTeacher).toBe("Teacher B");
    expect((await server.guardianAcademics("S-404")).subjects).toEqual([]);
  });

  it("reads attendance back by Student ID, per day and for the guardian", async () => {
    const records = await import("./academic-records.server");
    const save = (date: string, mark: "P" | "L" | "A") =>
      records.saveAttendance(teacherA, {
        className: "Grade 4",
        section: "A",
        date,
        special: false,
        marks: { "S-1": mark },
      });
    expect(await save("2026-10-11", "L")).toMatchObject({ ok: true });
    expect(await save("2026-10-12", "A")).toMatchObject({ ok: true });
    expect(await records.studentAttendance(teacherA, "S-1")).toEqual([
      { date: "2026-10-12", mark: "A", className: "Grade 4", section: "A" },
      { date: "2026-10-11", mark: "L", className: "Grade 4", section: "A" },
    ]);
    expect(await records.studentAttendance(hr, "S-1")).toBeNull();
    // Late counts as present; one class has a register that day.
    expect(await records.attendanceDaySummary("2026-10-11")).toEqual({
      total: 1,
      present: 1,
      classes: 1,
    });
    expect((await server.guardianAcademics("S-1")).attendance).toEqual([
      { date: "2026-10-12", mark: "A" },
      { date: "2026-10-11", mark: "L" },
    ]);
    expect((await server.guardianAcademics("S-9")).attendance).toEqual([]);
  });

  it("keeps a subject with saved exam marks after the student is promoted", async () => {
    const records = await import("./academic-records.server");
    await pg.query(`INSERT INTO students (student_id, name, status, class_name, section)
      VALUES ('S-20', 'Mina', 'Active', 'Grade 10', 'A')`);
    const id = idOf(
      await server.addSubject(teacherA, {
        session: "2026-2027",
        className: "Grade 10",
        name: "Statistics",
        examEligible: true,
      }),
    );
    expect(
      await records.saveExamMarks(teacherA, {
        term: "Mid Term",
        className: "Grade 10",
        section: "A",
        subject: "Statistics",
        marks: { "S-20": 71 },
      }),
    ).toMatchObject({ ok: true });
    await pg.query("UPDATE students SET class_name = 'Grade 9' WHERE student_id = 'S-20'");
    expect(await server.removeSubject(teacherA, id)).toMatchObject({
      ok: false,
      message: "Used in exam marks — cannot delete",
    });
    expect(
      await server.editSubject(teacherA, id, {
        className: "Grade 10",
        name: "Data Handling",
        examEligible: true,
      }),
    ).toMatchObject({ message: "Used in exam marks — the class and name cannot change" });
  });

  it("holds the subject row while a routine slot is saved", async () => {
    queries.length = 0;
    const saved = await server.saveRoutineSlot(teacherA, {
      className: "Grade 5",
      section: "B",
      day: "Thursday",
      period: 6,
      subject: "English",
    });
    expect(saved).toMatchObject({ ok: true });
    const read = queries.find((q) => q.includes('from "academic_subjects"'));
    expect(read).toMatch(/for share/);
  });

  it("shows a guardian the current class attendance only", async () => {
    await pg.query(`INSERT INTO students (student_id, name, status, class_name, section)
      VALUES ('S-30', 'Tuli', 'Active', 'Grade 2', 'A')`);
    // A register from the class before promotion, one of this class, and one saved without a class.
    await pg.query(`INSERT INTO attendance (student_id, day, status, class_name, section) VALUES
      ('S-30', '2026-03-01', 'absent', 'Grade 1', 'A'),
      ('S-30', '2026-09-01', 'present', 'Grade 2', 'A'),
      ('S-30', '2026-08-02', 'late', NULL, NULL)`);
    expect((await server.guardianAcademics("S-30")).attendance).toEqual([
      { date: "2026-09-01", mark: "P" },
      { date: "2026-08-02", mark: "L" },
    ]);
    // The staff record keeps the whole history.
    const records = await import("./academic-records.server");
    expect(await records.studentAttendance(teacherA, "S-30")).toHaveLength(3);
  });
});

describe("result actions without subjects", () => {
  it("names the problem when a class has no exam subjects", async () => {
    const { examSubjectsProblem } = await import("./academic-setup-rules");
    const { termResult, getExams } = await import("./exam-store");
    // The trap this guards: with no subjects the result counts as complete and not failed.
    const empty = termResult("Final Term", "S-1", "Grade 4", "A", [], [], getExams());
    expect(empty).toMatchObject({ complete: true, failed: false });
    expect(examSubjectsProblem([])).toBe(
      "No exam subjects. Add them in Academics → Class & Subject.",
    );
    expect(examSubjectsProblem(["English"])).toBeNull();
  });
});
