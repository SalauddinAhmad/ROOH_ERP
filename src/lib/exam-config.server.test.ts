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
const otherTeacher: StaffIdentity = { employeeId: "EMP-T2", name: "Checker", role: "teacher" };
const admin: StaffIdentity = { employeeId: "EMP-SA", name: "Admin", role: "super_admin" };
const accountant: StaffIdentity = { employeeId: "EMP-AC", name: "Accounts", role: "accountant" };

const cfg = await import("./exam-config.server");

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
    `INSERT INTO employees (employee_id, name, role) VALUES
      ('EMP-TE','Teacher','teacher'),('EMP-T2','Checker','teacher'),('EMP-AC','Accounts','accountant'),('EMP-SA','Admin','super_admin')`,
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

const DEFAULT_BANDS = [
  { grade: "A+", min: 80, point: 5 },
  { grade: "A", min: 70, point: 4 },
  { grade: "A-", min: 60, point: 3.5 },
  { grade: "B", min: 50, point: 3 },
  { grade: "C", min: 40, point: 2 },
  { grade: "D", min: 33, point: 1 },
  { grade: "F", min: 0, point: 0 },
];

describe("mark weights", () => {
  it("saves a 60/20/10/10 split for Class 4 Math and loads it back", async () => {
    const r = await cfg.saveWeights(teacher, {
      className: "Class 4",
      subject: "Math",
      exam: 60,
      ct: 20,
      cw: 10,
      hw: 10,
    });
    expect(r).toEqual({ ok: true, id: "Class 4|Math" });
    const loaded = await cfg.loadWeights(teacher, "Class 4");
    expect(loaded).toEqual({ Math: { exam: 60, ct: 20, cw: 10, hw: 10 } });
  });

  it("refuses a split that does not add up to 100", async () => {
    const r = await cfg.saveWeights(teacher, {
      className: "Class 4",
      subject: "English",
      exam: 50,
      ct: 20,
      cw: 10,
      hw: 10,
    });
    expect(r).toEqual({ ok: false, message: "The four parts must add up to 100" });
    expect(await count(`SELECT count(*) AS n FROM exam_weights WHERE subject='English'`)).toBe(0);
  });

  it("refuses an accountant (no module.exams)", async () => {
    const r = await cfg.saveWeights(accountant, {
      className: "Class 4",
      subject: "Bangla",
      exam: 60,
      ct: 20,
      cw: 10,
      hw: 10,
    });
    expect(r.ok).toBe(false);
    expect(await cfg.loadWeights(accountant, "Class 4")).toBeNull();
  });
});

describe("grade scale", () => {
  it("derives max marks from the next band and falls back to the default scale", async () => {
    const r = await cfg.saveGrades(admin, "", DEFAULT_BANDS);
    expect(r.ok).toBe(true);
    const loaded = await cfg.loadGrades(teacher, "Class 4");
    expect(loaded?.source).toBe("default");
    expect(loaded?.bands[0]).toEqual({ grade: "A+", min: 80, max: 100, point: 5 });
    expect(loaded?.bands[1]).toEqual({ grade: "A", min: 70, max: 79, point: 4 });
    expect(loaded?.bands[6]).toEqual({ grade: "F", min: 0, max: 32, point: 0 });
  });

  it("a new default scale keeps the old rows inactive, never deleted", async () => {
    const before = await count(`SELECT count(*) AS n FROM exam_grade_bands WHERE scope=''`);
    await cfg.saveGrades(
      admin,
      "",
      DEFAULT_BANDS.map((b) => (b.grade === "A+" ? { ...b, min: 85 } : b)),
    );
    expect(await count(`SELECT count(*) AS n FROM exam_grade_bands WHERE scope=''`)).toBe(
      before + 7,
    );
    expect(
      await count(`SELECT count(*) AS n FROM exam_grade_bands WHERE scope='' AND active`),
    ).toBe(7);
  });

  it("a class scale overrides the default until it is cleared", async () => {
    await cfg.saveGrades(admin, "Class 4", [
      { grade: "Pass", min: 0, point: 0 },
      { grade: "Good", min: 50, point: 4 },
    ]);
    expect((await cfg.loadGrades(teacher, "Class 4"))?.bands.map((b) => b.grade)).toEqual([
      "Good",
      "Pass",
    ]);
    await cfg.clearClassGrades(admin, "Class 4");
    expect((await cfg.loadGrades(teacher, "Class 4"))?.source).toBe("default");
  });

  it("refuses a scale with no band starting at 0, or a lower grade with a higher point", async () => {
    expect(await cfg.saveGrades(admin, "", [{ grade: "A", min: 40, point: 4 }])).toEqual({
      ok: false,
      message: "One grade must start at 0",
    });
    expect(
      await cfg.saveGrades(admin, "", [
        { grade: "A", min: 70, point: 3 },
        { grade: "B", min: 0, point: 4 },
      ]),
    ).toEqual({ ok: false, message: "A lower grade cannot have a higher point" });
  });
});

describe("class performance and behaviour", () => {
  it("saves out-of-10 marks for roster students only", async () => {
    const ok = await cfg.saveClassPerf(teacher, {
      term: "Mid Term",
      className: "Class 4",
      section: "A",
      subject: "Math",
      marks: { "S-100": 7.5, "S-101": 9 },
    });
    expect(ok.ok).toBe(true);
    expect(
      await cfg.loadClassPerf(teacher, {
        term: "Mid Term",
        className: "Class 4",
        section: "A",
        subject: "Math",
      }),
    ).toEqual({
      "S-100": 7.5,
      "S-101": 9,
    });
  });

  it("refuses a mark above 10, more than 2 decimals, or an alumnus", async () => {
    const base = { term: "Mid Term" as const, className: "Class 4", section: "A", subject: "Math" };
    expect((await cfg.saveClassPerf(teacher, { ...base, marks: { "S-100": 11 } })).ok).toBe(false);
    expect((await cfg.saveClassPerf(teacher, { ...base, marks: { "S-100": 7.555 } })).ok).toBe(
      false,
    );
    expect(await cfg.saveClassPerf(teacher, { ...base, marks: { "S-102": 5 } })).toEqual({
      ok: false,
      message: "S-102 is not in Class 4 - A.",
    });
  });

  it("saves behaviour ratings and rejects an unknown rating word", async () => {
    const row = {
      punctuality: "Excellent",
      behavior: "Very Good",
      cleanliness: "Good",
      handwriting: "",
      comments: "Keeps notes neatly",
    } as const;
    const ok = await cfg.saveBehaviour(teacher, {
      term: "Final Term",
      className: "Class 4",
      section: "A",
      rows: { "S-100": row },
    });
    expect(ok.ok).toBe(true);
    const bad = await cfg.saveBehaviour(teacher, {
      term: "Final Term",
      className: "Class 4",
      section: "A",
      rows: { "S-101": { ...row, punctuality: "Great" } },
    });
    expect(bad).toEqual({
      ok: false,
      message: "Ratings must be Excellent, Very Good, Good or Needs Improvement.",
    });
    expect(
      (
        await cfg.loadBehaviour(teacher, { term: "Final Term", className: "Class 4", section: "A" })
      )?.["S-100"]?.comments,
    ).toBe("Keeps notes neatly");
  });
});

describe("publication and eligibility", () => {
  it("publishes a class's Mid Term results and records it in the audit log", async () => {
    expect(
      (
        await cfg.setPublished(teacher, {
          term: "Mid Term",
          className: "Class 4",
          section: "A",
          published: true,
        })
      ).ok,
    ).toBe(true);
    expect(await count(`SELECT count(*) AS n FROM exam_publications WHERE published`)).toBe(1);
    expect(
      await count(`SELECT count(*) AS n FROM audit_log WHERE action='exam_results.published'`),
    ).toBe(1);
  });

  it("approves eligibility for an active student but refuses an alumnus", async () => {
    expect(
      (
        await cfg.setEligibility(teacher, {
          term: "Mid Term",
          studentIds: ["S-100"],
          status: "Approved",
        })
      ).ok,
    ).toBe(true);
    const row = await pg.query<{ status: string; decided_by: string }>(
      `SELECT status, decided_by FROM exam_eligibility WHERE student_id='S-100'`,
    );
    expect(row.rows[0]).toEqual({ status: "Approved", decided_by: "EMP-TE" });
    expect(
      await cfg.setEligibility(teacher, {
        term: "Mid Term",
        studentIds: ["S-102"],
        status: "Approved",
      }),
    ).toEqual({ ok: false, message: "S-102 is not an active student." });
  });
});

describe("temporary passes (maker ≠ checker)", () => {
  it("a requester cannot decide their own pass, another teacher can", async () => {
    const req = await cfg.requestPass(teacher, {
      term: "Final Term",
      studentId: "S-101",
      exam: "Final Term",
      start: "2026-03-01",
      end: "2026-03-05",
    });
    expect(req.ok).toBe(true);
    const id = req.ok ? req.id! : "";
    expect(await cfg.decidePass(teacher, { id, status: "Approved" })).toEqual({
      ok: false,
      message: "You cannot decide a pass you requested.",
    });
    expect((await cfg.decidePass(otherTeacher, { id, status: "Approved" })).ok).toBe(true);
    expect(await cfg.decidePass(otherTeacher, { id, status: "Rejected" })).toEqual({
      ok: false,
      message: "This pass is already decided",
    });
  });

  it("refuses an end date before the start, and a second open pass for the same term", async () => {
    expect(
      await cfg.requestPass(teacher, {
        term: "Mid Term",
        studentId: "S-100",
        exam: "Class Test",
        start: "2026-03-10",
        end: "2026-03-09",
      }),
    ).toEqual({ ok: false, message: "Pass end cannot be before pass start" });
    const first = await cfg.requestPass(teacher, {
      term: "Mid Term",
      studentId: "S-100",
      exam: "Class Test",
      start: "2026-03-10",
      end: "2026-03-12",
    });
    expect(first.ok).toBe(true);
    expect(
      await cfg.requestPass(teacher, {
        term: "Mid Term",
        studentId: "S-100",
        exam: "Mid Term",
        start: "2026-03-20",
        end: "2026-03-22",
      }),
    ).toEqual({ ok: false, message: "This student already has a pass for the term" });
  });

  it("the database refuses a pass decided by its own requester even if the code were bypassed", async () => {
    await expect(
      pg.query(
        `INSERT INTO temp_passes (id, term, student_id, exam, start_date, end_date, status, requested_by, decided_by)
         VALUES ('TP-RAW1','Mid Term','S-101','Mid Term','2026-04-01','2026-04-02','Approved','EMP-TE','EMP-TE')`,
      ),
    ).rejects.toThrow();
  });
});

describe("exam timetable", () => {
  it("adds an entry, lists it, and archives it without deleting the row", async () => {
    const added = await cfg.addSchedule(teacher, {
      examType: "Mid Term",
      className: "Class 4",
      title: "Mid Term Routine",
    });
    expect(added.ok).toBe(true);
    const id = added.ok ? added.id! : "";
    expect((await cfg.listSchedules(teacher))?.map((s) => s.id)).toContain(id);
    await cfg.removeSchedule(teacher, id);
    expect((await cfg.listSchedules(teacher))?.map((s) => s.id)).not.toContain(id);
    expect(await count(`SELECT count(*) AS n FROM exam_schedules WHERE id='${id}'`)).toBe(1);
  });

  it("refuses an accountant", async () => {
    expect(
      (
        await cfg.addSchedule(accountant, {
          examType: "Class Test",
          className: "Class 4",
          title: "x",
        })
      ).ok,
    ).toBe(false);
    expect(await cfg.listSchedules(accountant)).toBeNull();
  });
});

describe("eligibility read", () => {
  it("returns the decisions for a term and refuses an accountant", async () => {
    expect(await cfg.loadEligibility(teacher, "Mid Term")).toEqual({ "S-100": "Approved" });
    expect(await cfg.loadEligibility(accountant, "Mid Term")).toBeNull();
  });
});

describe("pass list", () => {
  it("lists passes for an exam editor and refuses an accountant", async () => {
    const rows = await cfg.listPasses(teacher);
    expect(rows?.length ?? 0).toBeGreaterThan(0);
    expect(await cfg.listPasses(accountant)).toBeNull();
  });
});

describe("permissions follow the screens", () => {
  it("refuses a teacher changing a grade scale: the screen needs module.settings", async () => {
    const refused = { ok: false, message: "You do not have access to grading settings." };
    expect(await cfg.saveGrades(teacher, "", [{ grade: "A", min: 0, point: 4 }])).toEqual(refused);
    expect(await cfg.clearClassGrades(teacher, "Class 4")).toEqual(refused);
  });
});
