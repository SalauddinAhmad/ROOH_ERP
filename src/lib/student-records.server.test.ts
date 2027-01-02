import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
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

const admin: StaffIdentity = { employeeId: "EMP-000", name: "Admin", role: "super_admin" };
const teacher: StaffIdentity = { employeeId: "EMP-T1", name: "Teacher", role: "teacher" };
const staff: StaffIdentity = { employeeId: "EMP-S1", name: "Staff", role: "staff" };

const rec = (over: Record<string, unknown> = {}) => ({
  id: "RIS-2026-001",
  firstName: "Test",
  lastName: "Student",
  className: "Class 4",
  section: "A",
  status: "Active",
  fatherName: "Test Father",
  fatherPhone: "01700000000",
  bloodGroup: "B+",
  photo: { name: "p.webp", size: 10, type: "image/webp", dataUrl: "data:image/webp;base64,AAAA" },
  profile: { placeOfBirth: "Dhaka" },
  ...over,
});
const json = (r: Record<string, unknown>) => JSON.stringify(r);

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
      `INSERT INTO employees (employee_id, name, role) VALUES ('EMP-000','Admin','super_admin'),('EMP-T1','Teacher','teacher'),('EMP-S1','Staff','staff')`,
    );
  }, 60_000);
  afterAll(async () => {
    await pg.close();
  });

  it("admits a new student with core columns copied from the record, and audits it", async () => {
    const { saveStudentRecord } = await import("./student-records.server");
    expect(await saveStudentRecord("admit", "RIS-2026-001", json(rec()), admin)).toEqual({
      ok: true,
      studentId: "RIS-2026-001",
      created: true,
    });
    const row = await pg.query(
      `SELECT name, class_name, status, guardian_phone FROM students WHERE student_id='RIS-2026-001'`,
    );
    expect(row.rows).toEqual([
      {
        name: "Test Student",
        class_name: "Class 4",
        status: "Active",
        guardian_phone: "01700000000",
      },
    ]);
    const audit = await pg.query(
      `SELECT action, actor_id FROM audit_log WHERE entity='students' AND entity_id='RIS-2026-001'`,
    );
    expect(audit.rows).toEqual([{ action: "students.admitted", actor_id: "EMP-000" }]);
  });

  it("refuses to admit over an existing Student ID", async () => {
    const { saveStudentRecord } = await import("./student-records.server");
    expect(await saveStudentRecord("admit", "RIS-2026-001", json(rec()), admin)).toEqual({
      ok: false,
      message: "This student ID already exists",
    });
  });

  it("updates an existing student, and refuses update of an unknown ID", async () => {
    const { saveStudentRecord } = await import("./student-records.server");
    const res = await saveStudentRecord(
      "update",
      "RIS-2026-001",
      json(rec({ firstName: "Renamed" })),
      admin,
    );
    expect(res).toMatchObject({ ok: true, created: false });
    const row = await pg.query(`SELECT name FROM students WHERE student_id='RIS-2026-001'`);
    expect(row.rows).toEqual([{ name: "Renamed Student" }]);
    expect(
      await saveStudentRecord("update", "RIS-9999-999", json(rec({ id: "RIS-9999-999" })), admin),
    ).toEqual({ ok: false, message: "Student not found" });
  });

  it("never moves a student to Alumni by saving: only an approved exit does", async () => {
    const { saveStudentRecord } = await import("./student-records.server");
    const alumni = { status: "Alumni" };
    expect(
      await saveStudentRecord("update", "RIS-2026-001", json(rec(alumni)), admin),
    ).toMatchObject({ ok: true });
    expect(
      await saveStudentRecord(
        "admit",
        "RIS-2026-050",
        json(rec({ ...alumni, id: "RIS-2026-050" })),
        admin,
      ),
    ).toMatchObject({ ok: true });
    const rows = await pg.query(
      `SELECT student_id, status, profile->>'status' AS saved FROM students
       WHERE student_id IN ('RIS-2026-001','RIS-2026-050') ORDER BY student_id`,
    );
    expect(rows.rows).toEqual([
      { student_id: "RIS-2026-001", status: "Active", saved: "Active" },
      { student_id: "RIS-2026-050", status: "Active", saved: "Active" },
    ]);
  });

  it("keeps Alumni only for a new record sent by the old-records upload, and audits it", async () => {
    const { saveStudentRecord } = await import("./student-records.server");
    const old = { id: "RIS-2019-007", status: "Alumni" };
    const legacy = { legacyUpload: true };
    expect(
      await saveStudentRecord("admit", "RIS-2019-007", json(rec(old)), teacher, legacy),
    ).toMatchObject({ ok: false });
    expect(await saveStudentRecord("admit", "RIS-2019-007", json(rec(old)), admin, legacy)).toEqual(
      { ok: true, studentId: "RIS-2019-007", created: true },
    );
    // A student the server already holds keeps their status, whatever the flag says.
    const active = json(rec({ status: "Alumni" }));
    expect(await saveStudentRecord("admit", "RIS-2026-001", active, admin, legacy)).toEqual({
      ok: false,
      message: "This student ID already exists",
    });
    expect(await saveStudentRecord("update", "RIS-2026-001", active, admin, legacy)).toMatchObject({
      ok: true,
    });
    expect(
      await saveStudentRecord(
        "update",
        "RIS-2019-007",
        json(rec({ ...old, status: "Active" })),
        admin,
        legacy,
      ),
    ).toMatchObject({ ok: true });
    const rows = await pg.query(
      `SELECT student_id, status, profile->>'status' AS saved FROM students
       WHERE student_id IN ('RIS-2019-007','RIS-2026-001') ORDER BY student_id`,
    );
    expect(rows.rows).toEqual([
      { student_id: "RIS-2019-007", status: "Alumni", saved: "Alumni" },
      { student_id: "RIS-2026-001", status: "Active", saved: "Active" },
    ]);
    const audit = await pg.query(
      `SELECT action, actor_id, details->>'status' AS status, details->>'legacyUpload' AS legacy
       FROM audit_log WHERE entity_id='RIS-2019-007' AND action='students.admitted'`,
    );
    expect(audit.rows).toEqual([
      { action: "students.admitted", actor_id: "EMP-000", status: "Alumni", legacy: "true" },
    ]);
  });

  it("refuses a record whose ID does not match the request", async () => {
    const { saveStudentRecord } = await import("./student-records.server");
    expect(
      await saveStudentRecord("update", "RIS-2026-001", json(rec({ id: "RIS-OTHER" })), admin),
    ).toEqual({
      ok: false,
      message: "Student ID does not match",
    });
  });

  it("refuses a teacher (no module.students) and writes nothing", async () => {
    const { saveStudentRecord } = await import("./student-records.server");
    const res = await saveStudentRecord(
      "admit",
      "RIS-2026-999",
      json(rec({ id: "RIS-2026-999" })),
      teacher,
    );
    expect(res).toMatchObject({ ok: false });
    const row = await pg.query(`SELECT 1 FROM students WHERE student_id='RIS-2026-999'`);
    expect(row.rows).toHaveLength(0);
  });

  it("refuses a record that is incomplete, has a bad status, or is too large", async () => {
    const { saveStudentRecord } = await import("./student-records.server");
    expect(
      await saveStudentRecord(
        "admit",
        "RIS-2026-700",
        json(rec({ id: "RIS-2026-700", status: "Deleted" })),
        admin,
      ),
    ).toMatchObject({ ok: false, message: "Student details are incomplete or invalid" });
    expect(await saveStudentRecord("admit", "RIS-2026-701", "{not json", admin)).toMatchObject({
      ok: false,
      message: "Student details could not be read",
    });
    const huge = json(rec({ id: "RIS-2026-702", note: "x".repeat(1024 * 1024 + 10) }));
    expect(await saveStudentRecord("admit", "RIS-2026-702", huge, admin)).toMatchObject({
      ok: false,
    });
  });

  it("lists full records to module.students, and strips profile and photo for a teacher", async () => {
    const { listStudentRecords } = await import("./student-records.server");
    const full = await listStudentRecords(admin);
    expect(full.ok && JSON.parse(full.rows[0]!.record).photo).toBeDefined();
    const limited = await listStudentRecords(teacher);
    expect(limited.ok).toBe(true);
    if (limited.ok) {
      const r = JSON.parse(limited.rows[0]!.record) as Record<string, unknown>;
      expect(r["photo"]).toBeUndefined();
      expect(r["profile"]).toBeUndefined();
      expect(r["bloodGroup"]).toBe("B+");
    }
    expect(await listStudentRecords(staff)).toMatchObject({ ok: false });
  });
});
