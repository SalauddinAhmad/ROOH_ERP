import { beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Term results stay under the class and section they were recorded in, also after a promotion.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });
vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const admin: StaffIdentity = { employeeId: "EMP-SA", name: "Admin", role: "super_admin" };

const records = await import("./academic-records.server");
const cfg = await import("./exam-config.server");
const promo = await import("./exam-promotion.server");
const snap = await import("./exam-snapshot.server");
const { exams, pastResults, termResult, getExams } = await import("./exam-store");

const DIR = join(process.cwd(), "drizzle");
const run = async (match: (file: string) => boolean) => {
  for (const file of readdirSync(DIR)
    .filter((f) => /^\d{4}_.*\.sql$/.test(f) && match(f))
    .sort())
    await pg.exec(
      readFileSync(join(DIR, file), "utf8").split("--> statement-breakpoint").join("\n"),
    );
};

beforeAll(async () => {
  // Rows written before the class was kept, then the migrations that add and fill it.
  await run((f) => f < "0037");
  await pg.query(
    `INSERT INTO employees (employee_id, name, role) VALUES ('EMP-SA','Admin','super_admin')`,
  );
  await pg.query(`INSERT INTO students (student_id, name, class_name, section, status) VALUES
    ('S-1','Audit Case','Class 5','B','Active'),
    ('S-2','Promotion Case','Class 5','A','Active'),
    ('S-3','Current Case','Class 4','A','Active')`);
  await pg.query(`INSERT INTO exam_marks (student_id, term, subject, marks, full_marks, created_at) VALUES
    ('S-1','Mid Term','Math',81,100,'2026-05-01T10:00:00Z'),
    ('S-2','Mid Term','Math',64,100,'2026-05-02T10:00:00Z'),
    ('S-3','Mid Term','Math',55,100,'2026-05-03T10:00:00Z')`);
  await pg.query(`INSERT INTO student_behaviour (term, student_id, punctuality, created_at) VALUES
    ('Mid Term','S-2','Good','2026-05-02T11:00:00Z')`);
  await pg.query(`INSERT INTO audit_log (action, entity, entity_id, at) VALUES
    ('exam_marks.saved','exam_marks','Mid Term|Class 3|C|Math','2026-05-01T10:00:00Z')`);
  await pg.query(`INSERT INTO exam_promotions (id, student_id, promotion_type, from_session, from_class, from_section, to_session, to_class, to_section, created_at) VALUES
    ('PR-1','S-2','Passed','2025-2026','Class 4','A','2026-2027','Class 5','A','2026-12-01T00:00:00Z')`);
  await run((f) => f >= "0037");
}, 60_000);

const markRows = async () =>
  (
    await pg.query<{ student_id: string; class_name: string; section: string; marks: string }>(
      `SELECT student_id, class_name, section, marks FROM exam_marks ORDER BY student_id, class_name`,
    )
  ).rows;

describe("backfill of class and section", () => {
  it("uses the audit entry, else the promoted-from class, else the current class", async () => {
    expect((await markRows()).map((r) => [r.student_id, r.class_name, r.section])).toEqual([
      ["S-1", "Class 3", "C"],
      ["S-2", "Class 4", "A"],
      ["S-3", "Class 4", "A"],
    ]);
    const { rows } = await pg.query(`SELECT class_name, section FROM student_behaviour`);
    expect(rows).toEqual([{ class_name: "Class 4", section: "A" }]);
  });
});

describe("after a promotion", () => {
  beforeAll(async () => {
    await records.saveExamMarks(admin, {
      term: "Final Term",
      className: "Class 4",
      section: "A",
      subject: "Math",
      marks: { "S-3": 72 },
    });
    await cfg.saveClassPerf(admin, {
      term: "Mid Term",
      className: "Class 4",
      section: "A",
      subject: "Math",
      marks: { "S-3": 8 },
    });
    await cfg.saveBehaviour(admin, {
      term: "Mid Term",
      className: "Class 4",
      section: "A",
      rows: {
        "S-3": {
          punctuality: "Excellent",
          behavior: "",
          cleanliness: "",
          handwriting: "",
          comments: "",
        },
      },
    });
    await promo.promoteStudents(admin, {
      studentIds: ["S-3"],
      toSession: "2027-2028",
      toClass: "Class 5",
      toSection: "A",
      promotionType: "Passed",
    });
  });

  it("keeps old results under the old class", async () => {
    const s = (await snap.staffExamSnapshot(admin))!;
    expect(s.examMarks["Mid Term|Class 4|A|Math"]).toEqual({ "S-2": 64, "S-3": 55 });
    expect(s.examMarks["Final Term|Class 4|A|Math"]).toEqual({ "S-3": 72 });
    expect(s.examMarks["Mid Term|Class 5|A|Math"]).toBeUndefined();
    expect(s.behaviour["Mid Term|Class 4|A"]!["S-3"]!.punctuality).toBe("Excellent");
    expect(s.behaviour["Mid Term|Class 5|A"]).toBeUndefined();

    exams.hydrate(s);
    expect(termResult("Mid Term", "S-3", "Class 4", "A", ["Math"], []).rows[0]).toMatchObject({
      exam: 55,
      grade: "B",
      point: 3,
    });
    expect(pastResults("S-3", "Class 5", "A", getExams())).toEqual([
      { term: "Final Term", className: "Class 4", section: "A", session: expect.any(String) },
      { term: "Mid Term", className: "Class 4", section: "A", session: expect.any(String) },
    ]);
    expect(pastResults("S-3", "Class 4", "A", getExams())).toEqual([]);
  });

  it("opens empty sheets for the new class and writes new rows beside the old ones", async () => {
    expect(await records.loadExamMarks(admin, "Mid Term", "Class 5", "A", "Math")).toEqual({});
    expect(
      await cfg.loadClassPerf(admin, {
        term: "Mid Term",
        className: "Class 5",
        section: "A",
        subject: "Math",
      }),
    ).toEqual({});
    expect(
      await cfg.loadBehaviour(admin, { term: "Mid Term", className: "Class 5", section: "A" }),
    ).toEqual({});

    await records.saveExamMarks(admin, {
      term: "Mid Term",
      className: "Class 5",
      section: "A",
      subject: "Math",
      marks: { "S-3": 90 },
    });
    await cfg.saveClassPerf(admin, {
      term: "Mid Term",
      className: "Class 5",
      section: "A",
      subject: "Math",
      marks: { "S-3": 9 },
    });
    expect((await markRows()).filter((r) => r.student_id === "S-3")).toEqual([
      { student_id: "S-3", class_name: "Class 4", section: "A", marks: "55.00" },
      { student_id: "S-3", class_name: "Class 4", section: "A", marks: "72.00" },
      { student_id: "S-3", class_name: "Class 5", section: "A", marks: "90.00" },
    ]);
    const perf = await pg.query(
      `SELECT class_name, marks FROM exam_class_perf WHERE student_id = 'S-3' ORDER BY class_name`,
    );
    expect(perf.rows).toEqual([
      { class_name: "Class 4", marks: "8.00" },
      { class_name: "Class 5", marks: "9.00" },
    ]);
  });
});

describe("promotion updates the student record the screens read", () => {
  const record = async (id: string) =>
    (
      await pg.query<{ class_name: string; profile: Record<string, string> }>(
        `SELECT class_name, profile FROM students WHERE student_id = $1`,
        [id],
      )
    ).rows[0]!;
  const move = (toSession: string, promotionType: "Passed" | "Failed") =>
    promo.promoteStudents(admin, {
      studentIds: ["S-4"],
      toSession,
      toClass: "Class 5",
      toSection: "B",
      promotionType,
    });

  beforeAll(async () => {
    await pg.query(`INSERT INTO students (student_id, name, class_name, section, status, profile) VALUES
      ('S-4','Profile Case','Class 4','A','Active',
       '{"id":"S-4","className":"Class 4","section":"A","session":"2026-2027"}')`);
  });

  it("refuses the session the student is already in", async () => {
    expect(await move("2026-2027", "Passed")).toEqual({ ok: true, moved: 0, skipped: 1 });
  });

  it("moves a Failed student to the session only", async () => {
    await move("2027-2028", "Failed");
    const r = await record("S-4");
    expect(r.class_name).toBe("Class 4");
    expect(r.profile).toMatchObject({ className: "Class 4", section: "A", session: "2027-2028" });
  });

  it("moves a Passed student's class, section and session", async () => {
    await move("2028-2029", "Passed");
    const r = await record("S-4");
    expect(r.class_name).toBe("Class 5");
    expect(r.profile).toMatchObject({ className: "Class 5", section: "B", session: "2028-2029" });
    const { rows } = await pg.query(
      `SELECT from_session FROM exam_promotions WHERE student_id = 'S-4' ORDER BY to_session`,
    );
    expect(rows).toEqual([{ from_session: "2026-2027" }, { from_session: "2027-2028" }]);
  });
});
