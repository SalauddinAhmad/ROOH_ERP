import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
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
const accountant: StaffIdentity = { employeeId: "EMP-A1", name: "Acc", role: "accountant" };
const staff: StaffIdentity = { employeeId: "EMP-S1", name: "Staff", role: "staff" };

const { saveApplicantRecord, listApplicantRecords } = await import("./applicant-records.server");
const { saveStudentRecord } = await import("./student-records.server");

const app = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    formNo: "F-100",
    session: "2026-27",
    classFor: "Class 4",
    firstName: "Rahim",
    lastName: "Uddin",
    ...over,
  });

describe("admission applications on the server", () => {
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
      `INSERT INTO employees (employee_id, name, role) VALUES ('EMP-000','Admin','super_admin'),('EMP-A1','Acc','accountant'),('EMP-S1','Staff','staff')`,
    );
  });
  afterAll(async () => {
    await pg.close();
  });

  it("a new application starts Pending and a second submit with the same form number is refused", async () => {
    expect(await saveApplicantRecord("submit", app(), admin)).toEqual({
      ok: true,
      formNo: "F-100",
    });
    const [row] = await testDb.select().from(schema.applicants);
    expect(row?.status).toBe("Pending");
    expect(row?.classFor).toBe("Class 4");
    expect(await saveApplicantRecord("submit", app(), admin)).toEqual({
      ok: false,
      message: "An application for this form number already exists",
    });
  });

  it("refuses a submit from staff without admissions rights, and nothing is written", async () => {
    const r = await saveApplicantRecord("submit", app({ formNo: "F-900" }), staff);
    expect(r).toEqual({ ok: false, message: "You do not have permission to change applications" });
    const rows = await testDb.select().from(schema.applicants);
    expect(rows.some((x) => x.formNo === "F-900")).toBe(false);
  });

  it("an entrance-test update sets Eligible; setting Admitted directly is refused", async () => {
    expect(
      await saveApplicantRecord("update", app({ status: "Eligible", test: { total: 42 } }), admin),
    ).toEqual({ ok: true, formNo: "F-100" });
    const [row] = await testDb.select().from(schema.applicants);
    expect(row?.status).toBe("Eligible");
    expect(await saveApplicantRecord("update", app({ status: "Admitted" }), admin)).toEqual({
      ok: false,
      message: "Admit the applicant from the admission screen",
    });
    expect(await saveApplicantRecord("update", app({ formNo: "F-404" }), admin)).toEqual({
      ok: false,
      message: "Application not found",
    });
  });

  it("admitting the student marks the application Admitted, which then cannot change", async () => {
    const student = JSON.stringify({
      id: "RIS-2026-050",
      firstName: "Rahim",
      lastName: "Uddin",
      className: "Class 4",
      section: "A",
      status: "Active",
      fatherName: "Father",
      fatherPhone: "01700000000",
      fromForm: "F-100",
    });
    const r = await saveStudentRecord("admit", "RIS-2026-050", student, admin);
    expect(r.ok).toBe(true);
    const [row] = await testDb.select().from(schema.applicants);
    expect(row?.status).toBe("Admitted");
    expect(await saveApplicantRecord("update", app({ session: "2027-28" }), admin)).toEqual({
      ok: false,
      message: "An admitted application cannot be changed",
    });
  });

  it("the list hides the record from users without admissions rights and reports the stored status", async () => {
    await saveApplicantRecord("submit", app({ formNo: "F-200", classFor: "Class 1" }), admin);
    expect(await listApplicantRecords(staff)).toBeNull();
    const viewer = await listApplicantRecords(accountant);
    const row = viewer?.find((r) => r.formNo === "F-200");
    expect(row).toMatchObject({
      formNo: "F-200",
      status: "Pending",
      classFor: "Class 1",
      record: null,
    });
    const full = await listApplicantRecords(admin);
    const admitted = full?.find((r) => r.formNo === "F-100");
    expect(admitted?.status).toBe("Admitted");
    expect(JSON.parse(admitted?.record ?? "{}")).toMatchObject({
      status: "Admitted",
      firstName: "Rahim",
    });
  });

  it("Admitted is accepted on a new save only when the admitted student is already on the server", async () => {
    const refused = await saveApplicantRecord(
      "submit",
      app({ formNo: "F-300", status: "Admitted" }),
      admin,
    );
    expect(refused).toEqual({
      ok: false,
      message: "Admit the applicant from the admission screen",
    });
    expect(
      await testDb.select().from(schema.applicants).where(eq(schema.applicants.formNo, "F-300")),
    ).toEqual([]);

    const student = JSON.stringify({
      id: "RIS-2026-051",
      firstName: "Karim",
      lastName: "Ali",
      className: "Class 3",
      section: "B",
      status: "Active",
      fatherName: "Father",
      fatherPhone: "01711111111",
      fromForm: "F-300",
    });
    expect((await saveStudentRecord("admit", "RIS-2026-051", student, admin)).ok).toBe(true);

    expect(
      await saveApplicantRecord("submit", app({ formNo: "F-300", status: "Admitted" }), admin),
    ).toEqual({ ok: true, formNo: "F-300" });
    const [row] = await testDb
      .select()
      .from(schema.applicants)
      .where(eq(schema.applicants.formNo, "F-300"));
    expect(row?.status).toBe("Admitted");
  });
});
