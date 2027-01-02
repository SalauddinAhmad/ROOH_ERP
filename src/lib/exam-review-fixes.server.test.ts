import { beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { blankedMarks, pastResults, exams, getExams } from "./exam-store";

const pg = new PGlite();
const testDb = drizzle(pg, { schema });
vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const admin: StaffIdentity = { employeeId: "EMP-SA", name: "Admin", role: "super_admin" };

const cfg = await import("./exam-config.server");
const monthly = await import("./exam-monthly.server");
const snap = await import("./exam-snapshot.server");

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
  await run((f) => f < "0039");
  await pg.query(
    `INSERT INTO employees (employee_id, name, role) VALUES ('EMP-SA','Admin','super_admin')`,
  );
  // S-1 was promoted by the old code (columns moved, record not). S-2 failed and moved session.
  // S-3 was edited back to another class after the promotion. S-4 is already correct.
  await pg.query(`INSERT INTO students (student_id, name, class_name, section, status, profile) VALUES
    ('S-1','One','Class 5','A','Active','{"id":"S-1","className":"Class 4","section":"A","session":"2025-2026"}'),
    ('S-2','Two','Class 4','A','Active','{"id":"S-2","className":"Class 4","section":"A","session":"2025-2026"}'),
    ('S-3','Three','Class 3','B','Active','{"id":"S-3","className":"Class 3","section":"B","session":"2025-2026"}'),
    ('S-4','Four','Class 6','A','Active','{"id":"S-4","className":"Class 6","section":"A","session":"2027-2028"}')`);
  await pg.query(`INSERT INTO exam_promotions (id, student_id, promotion_type, from_session, from_class, from_section, to_session, to_class, to_section) VALUES
    ('PR-1','S-1','Passed','2025-2026','Class 4','A','2026-2027','Class 5','A'),
    ('PR-2','S-2','Failed','2025-2026','Class 4','A','2026-2027','Class 4','A'),
    ('PR-3','S-3','Passed','2025-2026','Class 4','A','2026-2027','Class 5','A'),
    ('PR-4','S-4','Passed','2025-2026','Class 5','A','2026-2027','Class 6','A')`);
  await run((f) => f >= "0039");
}, 60_000);

describe("records of students promoted by the earlier code", () => {
  it("follow the latest promotion, unless the student was changed afterwards", async () => {
    const { rows } = await pg.query<{ c: string; s: string }>(
      `SELECT profile->>'className' AS c, profile->>'session' AS s FROM students ORDER BY student_id`,
    );
    expect(rows.map((r) => [r.c, r.s])).toEqual([
      ["Class 5", "2026-2027"],
      ["Class 4", "2026-2027"],
      ["Class 3", "2025-2026"],
      ["Class 6", "2027-2028"],
    ]);
  });
});

describe("a change that changed nothing is not reported as saved", () => {
  it("refuses a removed or unknown report period and schedule, and audits nothing", async () => {
    const made = await monthly.createMonthly(admin, {
      term: "Mid Term",
      className: "Class 5",
      section: "A",
      from: "2026-09-01",
      to: "2026-09-30",
    });
    const id = made.ok ? made.id! : "";
    expect((await monthly.archiveMonthly(admin, id)).ok).toBe(true);
    const gone = { ok: false, message: "This report period was not found. Reload the page." };
    expect(await monthly.setMonthlyPublished(admin, id, true)).toEqual(gone);
    expect(await monthly.archiveMonthly(admin, id)).toEqual(gone);
    expect(await cfg.removeSchedule(admin, "ES-NONE")).toEqual({
      ok: false,
      message: "This schedule was not found. Reload the page.",
    });
    const { rows } = await pg.query<{ action: string }>(
      `SELECT action FROM audit_log ORDER BY action`,
    );
    expect(rows.map((r) => r.action)).toEqual([
      "monthly_report.archived",
      "monthly_report.created",
    ]);
  });
});

describe("guardian snapshot", () => {
  it("carries no staff Employee ID", async () => {
    await pg.query(
      `INSERT INTO employees (employee_id, name, role) VALUES ('EMP-2','Two','teacher')`,
    );
    await pg.query(`INSERT INTO exam_eligibility (term, student_id, status, decided_by) VALUES
      ('Mid Term','S-1','Approved','EMP-SA')`);
    await pg.query(`INSERT INTO temp_passes (id, term, student_id, exam, start_date, end_date, status, requested_by, decided_by) VALUES
      ('TP-1','Mid Term','S-1','Mid Term','2026-10-01','2026-10-15','Approved','EMP-2','EMP-SA')`);
    expect(JSON.stringify(await snap.guardianExamSnapshot("S-1"))).not.toContain("EMP-");
    const staff = (await snap.staffExamSnapshot(admin))!;
    expect(staff.eligibility["Mid Term|S-1"]!.by).toBe("EMP-SA");
    expect(staff.passes[0]!.decidedBy).toBe("EMP-SA");
  });
});

describe("mark sheet", () => {
  it("finds saved marks that were left blank", () => {
    expect(blankedMarks(["S-1", "S-2", "S-3"], { "S-1": "  ", "S-2": "0", "S-4": "" })).toEqual([
      "S-1",
    ]);
  });
});

describe("past report card of a repeated class", () => {
  it("shows the session of the latest promotion out of that class", () => {
    const move = (id: string, from: string, to: string, toClass: string) => ({
      id,
      studentId: "S-1",
      date: "2027-01-01",
      type: "Passed" as const,
      from: { session: from, className: "Class 4", section: "A" },
      to: { session: to, className: toClass, section: "A" },
    });
    exams.hydrate({
      ...getExams(),
      examMarks: { "Mid Term|Class 4|A|Math": { "S-1": 70 } },
      promotions: [
        move("PR-A", "2025-2026", "2026-2027", "Class 4"),
        move("PR-B", "2026-2027", "2027-2028", "Class 5"),
      ],
    });
    expect(pastResults("S-1", "Class 5", "A", getExams())[0]!.session).toBe("2026-2027");
    exams.clear();
  });
});
