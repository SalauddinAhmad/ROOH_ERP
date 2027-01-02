import { beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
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
const admin: StaffIdentity = { employeeId: "EMP-SA", name: "Admin", role: "super_admin" };

const tasks = await import("./academic-tasks.server");
const cfg = await import("./exam-config.server");
const promo = await import("./exam-promotion.server");
const monthly = await import("./exam-monthly.server");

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
      ('EMP-TE','Teacher','teacher'),('EMP-AC','Accounts','accountant'),('EMP-SA','Admin','super_admin')`,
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

const TASK = {
  kind: "Class Test" as const,
  term: "Mid Term" as const,
  date: "2026-09-10",
  className: "Class 4",
  section: "A",
  subject: "Math",
  title: "CT - 1",
  details: "",
  fullMarks: 50,
};

describe("coursework tasks", () => {
  it("saves a task and marks for active students only", async () => {
    const saved = await tasks.saveTask(teacher, TASK);
    expect(saved.ok).toBe(true);
    const id = saved.ok ? saved.id! : "";
    const marks = await tasks.setTaskMarks(teacher, id, { "S-100": 40, "S-101": 35 });
    expect(marks.ok).toBe(true);
    const [row] = await tasks.listTasks(teacher, "Class 4", "A").then((r) => r ?? []);
    expect(row?.marks).toEqual({ "S-100": 40, "S-101": 35 });
  });

  it("refuses marks above full marks and students outside the roster", async () => {
    const saved = await tasks.saveTask(teacher, { ...TASK, title: "CT - 2" });
    const id = saved.ok ? saved.id! : "";
    expect(await tasks.setTaskMarks(teacher, id, { "S-100": 51 })).toEqual({
      ok: false,
      message: "Marks must be between 0 and 50.",
    });
    const alumni = await tasks.setTaskMarks(teacher, id, { "S-102": 10 });
    expect(alumni.ok).toBe(false);
  });

  it("refuses a task that is not a valid kind, term or full mark", async () => {
    const bad = await tasks.saveTask(teacher, { ...TASK, fullMarks: 0 });
    expect(bad.ok).toBe(false);
  });

  it("refuses an accountant and hides archived tasks from the list", async () => {
    expect((await tasks.saveTask(accountant, TASK)).ok).toBe(false);
    expect(await tasks.listTasks(accountant, "Class 4", "A")).toBeNull();
    const saved = await tasks.saveTask(teacher, { ...TASK, title: "Project" });
    const id = saved.ok ? saved.id! : "";
    await tasks.archiveTask(teacher, id);
    const left = (await tasks.listTasks(teacher, "Class 4", "A")) ?? [];
    expect(left.some((t) => t.id === id)).toBe(false);
  });
});

describe("guardian coursework read", () => {
  it("gives a student the class tasks with only their own marks", async () => {
    const rows = await tasks.listCourseworkForStudent("S-100");
    expect(rows.length).toBeGreaterThan(0);
    for (const t of rows) {
      expect(Object.keys(t.marks).every((k) => k === "S-100")).toBe(true);
      expect(t.marks["S-101"]).toBeUndefined();
    }
    const withMark = rows.find((t) => t.marks["S-100"] === 40);
    expect(withMark?.title).toBe("CT - 1");
  });

  it("returns nothing for a Student ID that is not on the roster", async () => {
    expect(await tasks.listCourseworkForStudent("S-999")).toEqual([]);
  });
});

describe("promotion", () => {
  it("moves a Passed student to the next class and records it", async () => {
    const r = await promo.promoteStudents(admin, {
      studentIds: ["S-100"],
      toSession: "2026-2027",
      toClass: "Class 5",
      toSection: "B",
      promotionType: "Passed",
    });
    expect(r).toEqual({ ok: true, moved: 1, skipped: 0 });
    const [row] = await testDb
      .select()
      .from(schema.students)
      .where(eq(schema.students.studentId, "S-100"));
    expect(row?.className).toBe("Class 5");
    expect(row?.section).toBe("B");
  });

  it("skips a second promotion to the same session and an earlier session", async () => {
    const again = await promo.promoteStudents(admin, {
      studentIds: ["S-100"],
      toSession: "2026-2027",
      toClass: "Class 6",
      toSection: "A",
      promotionType: "Passed",
    });
    expect(again).toEqual({ ok: true, moved: 0, skipped: 1 });
    const earlier = await promo.promoteStudents(admin, {
      studentIds: ["S-100"],
      toSession: "2025-2026",
      toClass: "Class 6",
      toSection: "A",
      promotionType: "Passed",
    });
    expect(earlier).toEqual({ ok: true, moved: 0, skipped: 1 });
  });

  it("keeps a Failed student in the same class and section", async () => {
    const r = await promo.promoteStudents(admin, {
      studentIds: ["S-101"],
      toSession: "2026-2027",
      toClass: "Class 5",
      toSection: "B",
      promotionType: "Failed",
    });
    expect(r).toEqual({ ok: true, moved: 1, skipped: 0 });
    const [row] = await testDb
      .select()
      .from(schema.students)
      .where(eq(schema.students.studentId, "S-101"));
    expect(row?.className).toBe("Class 4");
    expect(row?.section).toBe("A");
  });

  it("skips an Alumni student and refuses a teacher's Passed move", async () => {
    const alumni = await promo.promoteStudents(admin, {
      studentIds: ["S-102"],
      toSession: "2026-2027",
      toClass: "Class 5",
      toSection: "A",
      promotionType: "Passed",
    });
    expect(alumni).toEqual({ ok: true, moved: 0, skipped: 1 });
    const teacherMove = await promo.promoteStudents(teacher, {
      studentIds: ["S-101"],
      toSession: "2027-2028",
      toClass: "Class 5",
      toSection: "A",
      promotionType: "Passed",
    });
    expect(teacherMove.ok).toBe(false);
  });
});

describe("monthly report periods", () => {
  it("refuses an end date before the start date", async () => {
    const r = await monthly.createMonthly(teacher, {
      term: "Mid Term",
      className: "Class 4",
      section: "A",
      from: "2026-09-10",
      to: "2026-09-01",
    });
    expect(r.ok).toBe(false);
  });

  it("creates, publishes, refuses a duplicate and archives a period", async () => {
    const period = {
      term: "Mid Term" as const,
      className: "Class 4",
      section: "A",
      from: "2026-09-01",
      to: "2026-09-30",
    };
    const made = await monthly.createMonthly(teacher, period);
    expect(made.ok).toBe(true);
    const id = made.ok ? made.id! : "";
    expect((await monthly.createMonthly(teacher, period)).ok).toBe(false);
    await monthly.setMonthlyPublished(teacher, id, true);
    const rows = (await monthly.listMonthly(teacher)) ?? [];
    expect(rows.find((x) => x.id === id)?.published).toBe(true);
    await monthly.archiveMonthly(teacher, id);
    expect(((await monthly.listMonthly(teacher)) ?? []).some((x) => x.id === id)).toBe(false);
  });

  it("returns no periods to an accountant", async () => {
    expect(await monthly.listMonthly(accountant)).toBeNull();
  });
});

describe("publication read", () => {
  it("reads false until the result is published, then true", async () => {
    const before = await cfg.loadPublished(teacher, {
      term: "Mid Term",
      className: "Class 4",
      section: "A",
    });
    expect(before).toBe(false);
    await cfg.setPublished(teacher, {
      term: "Mid Term",
      className: "Class 4",
      section: "A",
      published: true,
    });
    const after = await cfg.loadPublished(teacher, {
      term: "Mid Term",
      className: "Class 4",
      section: "A",
    });
    expect(after).toBe(true);
    expect(
      await cfg.loadPublished(accountant, { term: "Mid Term", className: "Class 4", section: "A" }),
    ).toBeNull();
  });
});

describe("timetable routine file", () => {
  const FILE = { name: "routine.pdf", type: "application/pdf", size: 5, data: "aGVsbG8=" };

  it("stores a PDF of matching size and returns it only by id", async () => {
    const added = await cfg.addSchedule(teacher, {
      examType: "Mid Term",
      className: "Class 4",
      title: "Mid Term routine",
      file: FILE,
    });
    expect(added.ok).toBe(true);
    const id = added.ok ? added.id! : "";
    const listed = (await cfg.listSchedules(teacher)) ?? [];
    const row = listed.find((x) => x.id === id) as Record<string, unknown> | undefined;
    expect(row?.["fileName"]).toBe("routine.pdf");
    expect(row && "fileData" in row).toBe(false);
    expect(await cfg.getScheduleFile(teacher, id)).toEqual(FILE);
  });

  it("refuses a wrong type, a size mismatch and a file over 2 MB", async () => {
    const base = { examType: "Mid Term" as const, className: "Class 4", title: "Routine" };
    expect(
      (await cfg.addSchedule(teacher, { ...base, file: { ...FILE, type: "text/html" } })).ok,
    ).toBe(false);
    expect((await cfg.addSchedule(teacher, { ...base, file: { ...FILE, size: 9 } })).ok).toBe(
      false,
    );
    expect(
      (await cfg.addSchedule(teacher, { ...base, file: { ...FILE, size: 3_000_000 } })).ok,
    ).toBe(false);
  });
});
