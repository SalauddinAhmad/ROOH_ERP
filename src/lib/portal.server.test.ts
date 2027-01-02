import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import { feeSummary } from "./portal-data";
import { portalStudent } from "./portal-client";

// The guardian portal's read on an in-memory PostgreSQL with every committed migration applied.
// All names and numbers are made up.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });
vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const { guardianPortal } = await import("./portal.server");

const record = {
  session: "2026-2027",
  house: "Blue",
  dob: "2016-02-03",
  gender: "Female",
  nationality: "Bangladeshi",
  religion: "Islam",
  birthCert: "TEST-SECRET-CERT",
  fatherName: "Test Father",
  fatherPhone: "01700000000",
  motherName: "Test Mother",
  motherPhone: "01800000000",
  address: "Test Road",
  admittedOn: "2026-01-15",
  profile: {
    placeOfBirth: "Dhaka",
    extra: { bloodGroup: "B+", guardianName: "Test Aunt", guardianPhone: "01900000000" },
  },
};

describe("guardian portal read", () => {
  beforeAll(async () => {
    const dir = join(process.cwd(), "drizzle");
    for (const file of readdirSync(dir)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort())
      await pg.exec(
        readFileSync(join(dir, file), "utf8").split("--> statement-breakpoint").join("\n"),
      );
    await pg.query(
      `INSERT INTO employees (employee_id, name, role) VALUES ('EMP-1','Test Teacher','teacher')`,
    );
    await pg.query(
      `INSERT INTO students (student_id, name, status, class_name, section, profile) VALUES
        ('S-2', 'Asha Test', 'Active', 'Grade 4', 'A', $1),
        ('S-1', 'Other One', 'Active', 'Grade 4', 'A', '{}'),
        ('S-0', 'Left School', 'Alumni', 'Grade 4', 'A', '{}')`,
      [JSON.stringify(record)],
    );
    await pg.query(
      `INSERT INTO academic_class_staff (class_name, section, teacher_id) VALUES ('Grade 4','A','EMP-1')`,
    );
    await pg.query(`INSERT INTO attendance (student_id, day, status, class_name, section) VALUES
      ('S-2','2026-12-01','present','Grade 4','A'),
      ('S-2','2026-12-02','late','Grade 4','A'),
      ('S-2','2026-12-03','absent','Grade 4','A'),
      ('S-1','2026-12-01','absent','Grade 4','A')`);
    await testDb.insert(schema.feeSettings).values({ id: "main", graceDays: 7, dueTemplate: "t" });
    const charge = (id: string, studentId: string, month: string, amount: string) => ({
      id,
      studentId,
      month,
      typeName: "Tuition Fee",
      description: "",
      amount,
      dueDate: `${month}-10`,
      kind: "Regular",
      createdOn: `${month}-01`,
    });
    await testDb
      .insert(schema.feeCharges)
      .values([
        charge("C-1", "S-2", "2020-01", "5000.00"),
        charge("C-2", "S-2", "2020-02", "5000.00"),
        charge("C-9", "S-1", "2020-01", "9999.00"),
        { ...charge("C-V", "S-2", "2020-03", "5000.00"), status: "Removed" },
      ]);
    await testDb.insert(schema.feeConcessions).values({
      id: "D-1",
      studentId: "S-2",
      discountType: "Siblings Discount",
      applicableFor: "Tuition Fee",
      mode: "%",
      value: "10",
      reason: "TEST-SECRET-REASON",
      status: "Approved",
      createdOn: "2019-12-01",
      decidedOn: "2019-12-02",
    });
    const receipt = (id: string, status: string, total: string) => ({
      id,
      receiptNo: `RCT-2020-${id}`,
      studentId: "S-2",
      day: "2020-01-05",
      mode: "Cash",
      reference: "TEST-SECRET-REF",
      note: "",
      total,
      status,
      collectedBy: "EMP-1",
      collectedByName: "Test Teacher",
    });
    await testDb
      .insert(schema.feeReceipts)
      .values([
        receipt("R-1", "Approved", "4500.00"),
        receipt("R-2", "Pending", "1000.00"),
        receipt("R-3", "Rejected", "500.00"),
      ]);
    await testDb.insert(schema.feeReceiptLines).values([
      { paymentId: "R-1", invoiceId: "C-1", amount: "4500.00" },
      { paymentId: "R-2", invoiceId: "C-2", amount: "1000.00" },
      { paymentId: "R-3", invoiceId: "C-2", amount: "500.00" },
    ]);
  }, 60_000);
  afterAll(async () => {
    await pg.close();
  });

  it("returns the student's profile, class teacher, roll and attendance", async () => {
    const got = (await guardianPortal("S-2"))!;
    expect(got.student).toMatchObject({
      id: "S-2",
      name: "Asha Test",
      className: "Grade 4",
      section: "A",
      roll: 2,
      session: "2026-2027",
      house: "Blue",
      bloodGroup: "B+",
      placeOfBirth: "Dhaka",
      guardianName: "Test Aunt",
      classTeacher: "Test Teacher",
      attendance: { present: 1, absent: 1, late: 1 },
      graceDays: 7,
    });
  });

  it("shows the same dues, discount and lock as the staff fee maths", async () => {
    const student = portalStudent((await guardianPortal("S-2"))!);
    expect(student.fees).toHaveLength(2);
    expect(student.fees[0]).toMatchObject({
      id: "C-1",
      status: "paid",
      amount: 4500,
      receiptNo: "RCT-2020-R-1",
      paidOn: "2020-01-05",
    });
    expect(student.fees[1]).toMatchObject({
      id: "C-2",
      status: "due",
      amount: 4500,
      pendingAmount: 1000,
      approvedAmount: 0,
      type: "Tuition Fee (after discount)",
    });
    const fs = feeSummary(student);
    expect([fs.total, fs.paidTotal, fs.locked]).toEqual([4500, 4500, true]);
  });

  it("sends nothing about other students, and no staff-only fields", async () => {
    const text = JSON.stringify(await guardianPortal("S-2"));
    for (const secret of ["C-9", "Other One", "EMP-1", "TEST-SECRET"])
      expect(text).not.toContain(secret);
  });

  it("shows blanks for a student without an admission record, and nothing for an unknown ID", async () => {
    const got = (await guardianPortal("S-1"))!;
    expect(got.student).toMatchObject({ name: "Other One", roll: 1, father: "", house: "" });
    expect(await guardianPortal("S-404")).toBeNull();
  });
});
