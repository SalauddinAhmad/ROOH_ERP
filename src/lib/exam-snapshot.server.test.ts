import { describe, it, expect, beforeAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Exam snapshot read from the server. Runs on an in-memory PostgreSQL (PGlite) with every committed
// migration applied, so the real tables, constraints and archive columns are exercised.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const teacher: StaffIdentity = { employeeId: "emp-3", name: "Teacher A", role: "teacher" };
// A role with no exam or student permission must get nothing back.
const noAccess: StaffIdentity = { employeeId: "emp-9", name: "No Access", role: "no_access" };

describe("exam snapshot on the server", () => {
  let snap: typeof import("./exam-snapshot.server");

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
      ('emp-4', 'Head', 'hr_admin', true),
      ('emp-9', 'No Access', 'no_access', true)`);
    await pg.query(`INSERT INTO students (student_id, name, status, class_name, section) VALUES
      ('S-1', 'Rafi', 'Active', 'Grade 4', 'A'),
      ('S-2', 'Nila', 'Active', 'Grade 4', 'A'),
      ('S-9', 'Zara', 'Active', 'Grade 5', 'A')`);
    // Weights per class: each row must add up to 100.
    await pg.query(`INSERT INTO exam_weights (class_name, subject, exam, ct, cw, hw) VALUES
      ('Grade 4', 'Mathematics', 60, 20, 10, 10),
      ('Grade 5', 'English', 50, 20, 15, 15)`);
    // Default scale (scope ''): A 80-100 and B 60-79.99. The inactive C row must never be sent.
    // Grade 4 has its own scale: A+ 70-100 and B 0-69.99.
    await pg.query(`INSERT INTO exam_grade_bands (scope, grade, min_mark, max_mark, point, remark, active) VALUES
      ('', 'A', 80, 100, 4.00, 'Excellent', true),
      ('', 'B', 60, 79.99, 3.00, 'Good', true),
      ('', 'C', 0, 59.99, 2.00, 'Old', false),
      ('Grade 4', 'A+', 70, 100, 5.00, 'Outstanding', true),
      ('Grade 4', 'B', 0, 69.99, 3.00, 'Good', true)`);
    await pg.query(`INSERT INTO exam_marks (student_id, term, subject, marks, full_marks, entered_by) VALUES
      ('S-1', 'Mid Term', 'Mathematics', 72, 100, 'emp-3'),
      ('S-2', 'Mid Term', 'Mathematics', 55, 100, 'emp-3'),
      ('S-9', 'Mid Term', 'English', 40, 100, 'emp-3')`);
    await pg.query(`INSERT INTO exam_class_perf (term, class_name, section, subject, student_id, marks, entered_by) VALUES
      ('Mid Term', 'Grade 4', 'A', 'Mathematics', 'S-1', 8.50, 'emp-3')`);
    await pg.query(`INSERT INTO student_behaviour (term, student_id, punctuality, comments, updated_by) VALUES
      ('Mid Term', 'S-1', 'Excellent', 'Good', 'emp-3')`);
    await pg.query(`INSERT INTO exam_publications (term, class_name, section, published) VALUES
      ('Mid Term', 'Grade 4', 'A', true),
      ('Mid Term', 'Grade 5', 'A', false)`);
    await pg.query(`INSERT INTO exam_eligibility (term, student_id, status, decided_by) VALUES
      ('Mid Term', 'S-1', 'Approved', 'emp-3'),
      ('Mid Term', 'S-2', 'Pending', NULL)`);
    await pg.query(`INSERT INTO temp_passes (id, term, student_id, exam, start_date, end_date, status, requested_by, decided_by) VALUES
      ('TP-1', 'Mid Term', 'S-2', 'Mid Term', '2026-10-01', '2026-10-15', 'Approved', 'emp-3', 'emp-4')`);
    await pg.query(`INSERT INTO exam_monthly_reports (id, term, class_name, section, from_date, to_date, published) VALUES
      ('MR-1', 'Mid Term', 'Grade 4', 'A', '2026-09-01', '2026-09-30', true),
      ('MR-2', 'Mid Term', 'Grade 5', 'A', '2026-09-01', '2026-09-30', true)`);
    await pg.query(`INSERT INTO exam_schedules (id, exam_type, class_name, title, file_name, file_type, file_size, file_data) VALUES
      ('SCH-1', 'Mid Term', 'Grade 4', 'Mid Term Routine', 'routine.pdf', 'application/pdf', 1200, 'aGk='),
      ('SCH-2', 'Mid Term', 'Grade 5', 'Grade 5 Routine', NULL, NULL, NULL, NULL)`);
    await pg.query(`UPDATE exam_schedules SET archived_at = now() WHERE id = 'SCH-2'`);
    await pg.query(`INSERT INTO exam_promotions (id, student_id, promotion_type, from_session, from_class, from_section, to_session, to_class, to_section, decided_by) VALUES
      ('PR-1', 'S-1', 'Passed', '2025', 'Grade 3', 'A', '2026', 'Grade 4', 'A', 'emp-3')`);
    snap = await import("./exam-snapshot.server");
  }, 60_000);

  it("refuses staff with no exam or student permission", async () => {
    expect(await snap.staffExamSnapshot(noAccess)).toBeNull();
  });

  it("gives a teacher the whole school's marks and eligibility", async () => {
    const s = (await snap.staffExamSnapshot(teacher))!;
    expect(s).not.toBeNull();
    expect(s.examMarks["Mid Term|Grade 4|A|Mathematics"]).toEqual({ "S-1": 72, "S-2": 55 });
    expect(s.examMarks["Mid Term|Grade 5|A|English"]).toEqual({ "S-9": 40 });
    expect(s.eligibility["Mid Term|S-1"]).toEqual({
      status: "Approved",
      by: "emp-3",
      date: expect.any(String),
    });
    expect(s.eligibility["Mid Term|S-2"]!.status).toBe("Pending");
  });

  it("sends the class weights and both grade scales, with the inactive scale left out", async () => {
    const s = (await snap.staffExamSnapshot(teacher))!;
    expect(s.weights["Grade 4"]!["Mathematics"]).toEqual({ exam: 60, ct: 20, cw: 10, hw: 10 });
    expect(s.weights["Grade 5"]!["English"]).toEqual({ exam: 50, ct: 20, cw: 15, hw: 15 });
    expect(s.grades.map((g) => g.grade)).toEqual(["A", "B"]);
    expect(s.grades[0]).toEqual({ grade: "A", min: 80, max: 100, point: 4, remark: "Excellent" });
    expect(s.classGrades["Grade 4"]!.map((g) => g.grade)).toEqual(["A+", "B"]);
  });

  it("sends publication, class performance, behaviour, promotions and monthly reports", async () => {
    const s = (await snap.staffExamSnapshot(teacher))!;
    expect(s.published["Mid Term|Grade 4|A"]).toBe(true);
    expect(s.published["Mid Term|Grade 5|A"]).toBe(false);
    expect(s.classPerf["Mid Term|Grade 4|A|Mathematics"]).toEqual({ "S-1": 8.5 });
    expect(s.behaviour["Mid Term|Grade 4|A"]!["S-1"]).toEqual({
      punctuality: "Excellent",
      behavior: "",
      cleanliness: "",
      handwriting: "",
      comments: "Good",
    });
    expect(s.promotions).toEqual([
      {
        id: "PR-1",
        studentId: "S-1",
        date: expect.any(String),
        type: "Passed",
        from: { session: "2025", className: "Grade 3", section: "A" },
        to: { session: "2026", className: "Grade 4", section: "A" },
      },
    ]);
    expect(s.monthly.map((m) => m.id).sort()).toEqual(["MR-1", "MR-2"]);
  });

  it("drops archived timetable entries and never sends the routine file body", async () => {
    const s = (await snap.staffExamSnapshot(teacher))!;
    expect(s.schedules.map((x) => x.id)).toEqual(["SCH-1"]);
    expect(s.schedules[0]!.file).toEqual({
      name: "routine.pdf",
      type: "application/pdf",
      size: 1200,
    });
    expect(JSON.stringify(s)).not.toContain("aGk=");
  });

  it("gives a guardian only their own child's rows and their class's scale", async () => {
    const s = await snap.guardianExamSnapshot("S-1");
    expect(Object.keys(s.examMarks)).toEqual(["Mid Term|Grade 4|A|Mathematics"]);
    expect(s.examMarks["Mid Term|Grade 4|A|Mathematics"]).toEqual({ "S-1": 72 });
    expect(Object.keys(s.weights)).toEqual(["Grade 4"]);
    expect(Object.keys(s.classGrades)).toEqual(["Grade 4"]);
    expect(Object.keys(s.eligibility)).toEqual(["Mid Term|S-1"]);
    expect(s.passes).toEqual([]);
    expect(s.schedules.map((x) => x.id)).toEqual(["SCH-1"]);
    expect(Object.keys(s.published)).toEqual(["Mid Term|Grade 4|A"]);
  });

  it("keeps a guardian's child out of other children's rows and other classes", async () => {
    const s = await snap.guardianExamSnapshot("S-2");
    expect(s.examMarks["Mid Term|Grade 4|A|Mathematics"]).toEqual({ "S-2": 55 });
    expect(s.passes.map((p) => p.id)).toEqual(["TP-1"]);
    expect(s.eligibility["Mid Term|S-1"]).toBeUndefined();
    expect(s.promotions).toEqual([]);
  });

  it("gives a Grade 5 guardian only Grade 5 timetable and weights", async () => {
    const s = await snap.guardianExamSnapshot("S-9");
    expect(Object.keys(s.weights)).toEqual(["Grade 5"]);
    expect(s.schedules).toEqual([]);
  });

  it("never sends a guardian the marks of an unpublished result", async () => {
    // Grade 5 A Mid Term is not published: S-9 scored 40, but only staff may see it.
    const s = await snap.guardianExamSnapshot("S-9");
    expect(s.published).toEqual({ "Mid Term|Grade 5|A": false });
    expect(s.examMarks).toEqual({});
    expect(
      (await snap.staffExamSnapshot(teacher))!.examMarks["Mid Term|Grade 5|A|English"],
    ).toEqual({ "S-9": 40 });
  });

  it("returns an empty snapshot for a student not on record", async () => {
    const s = await snap.guardianExamSnapshot("S-404");
    expect(s.examMarks).toEqual({});
    expect(s.grades).toEqual([]);
    expect(s.schedules).toEqual([]);
  });
});
