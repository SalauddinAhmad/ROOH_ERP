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

const { guardianPortal, unlockedGuardian } = await import("./portal.server");
const { issueGuardianSession } = await import("./guardian-session.server");
const { guardianCanteen } = await import("./canteen.server");
const { guardianCanteenView } = await import("./canteen-view");
const { walletBalance } = await import("./canteen-store");
const { listApprovedLessonsForStudent } = await import("./academic-class-work.server");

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
    // Due dates in the future, so the fee lock is off for this check.
    await pg.query(`UPDATE fee_charges SET due_date = '2099-01-10'`);
    const got = (await guardianPortal("S-2"))!;
    await pg.query(`UPDATE fee_charges SET due_date = (month || '-10')::date`);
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

  it("shows only the student's own canteen wallet and purchases", async () => {
    await pg.query(`INSERT INTO canteen_items (id, name, category, price, cost, stock, reorder)
      VALUES ('F-1','Test snack','Snacks',80,50,10,1)`);
    await pg.query(`INSERT INTO canteen_wallets (person_id, student_id, balance, daily_limit)
      VALUES ('S-2','S-2',420,200), ('S-1','S-1',999,0)`);
    await pg.query(`INSERT INTO canteen_wallet_entries
      (id, person_id, kind, amount, ref, idempotency_key, by_id, at) VALUES
      ('T-1','S-2','Recharge',500,'TEST-TOPUP','k1','EMP-1','2026-12-01T04:00:00Z'),
      ('SL-1','S-2','Purchase',-80,'SL-1','k2','EMP-1','2026-12-02T04:00:00Z'),
      ('T-9','S-1','Recharge',999,'OTHER-TOPUP','k3','EMP-1','2026-12-01T04:00:00Z')`);
    await pg.query(`INSERT INTO canteen_sales
      (id, idempotency_key, day, person_id, student_id, mode, total, tendered, by_id) VALUES
      ('SL-1','s1','2026-12-02','S-2','S-2','Wallet',80,80,'EMP-1'),
      ('SL-9','s9','2026-12-02','S-1','S-1','Cash',80,100,'EMP-1')`);
    await pg.query(`INSERT INTO canteen_sale_lines (sale_id, item_id, name, qty, price, cost) VALUES
      ('SL-1','F-1','Test snack',1,80,50), ('SL-9','F-1','Test snack',1,80,50)`);
    const got = await guardianCanteen("S-2");
    expect(got).toMatchObject({ studentId: "S-2", frozen: false, dailyLimit: 200 });
    const view = guardianCanteenView(got);
    expect(walletBalance("S-2", view)).toBe(420);
    expect(view.entries.map((e) => e.id)).toEqual(["SL-1", "T-1"]);
    expect(view.sales.map((x) => x.id)).toEqual(["SL-1"]);
    const text = JSON.stringify(got);
    for (const secret of ["OTHER-TOPUP", "SL-9", "EMP-1", "cost"])
      expect(text).not.toContain(secret);
  });

  it("refuses the locked reads to a student with overdue fees, and allows a paid-up one", async () => {
    await pg.query(`INSERT INTO students (student_id, name, status, class_name, section) VALUES
      ('S-5', 'Paid Up', 'Active', 'Grade 5', 'A')`);
    await pg.query(`INSERT INTO guardian_logins (student_id, active) VALUES
      ('S-2', true), ('S-5', true)`);
    const locked = await issueGuardianSession("S-2", null, null);
    const open = await issueGuardianSession("S-5", null, null);
    expect(await unlockedGuardian(locked)).toBeNull();
    expect(await unlockedGuardian(open)).toMatchObject({ studentId: "S-5" });
    expect(await unlockedGuardian(undefined)).toBeNull();
    const got = (await guardianPortal("S-2"))!;
    expect(got.student).toMatchObject({ name: "Asha Test", classTeacher: "" });
    expect(got.student.attendanceDays).toBeUndefined();
    expect(got.money.invoices).toHaveLength(2);
  });

  it("sends approved lesson plans with the teacher's name and no staff Employee ID", async () => {
    await pg.query(
      `INSERT INTO employees (employee_id, name, role) VALUES ('EMP-2','Test Head','teacher')`,
    );
    await testDb.insert(schema.academicLessonPlans).values({
      id: "LP-1",
      term: "Mid Term",
      className: "Grade 4",
      subject: "English",
      week: "Week 1",
      chapter: "Chapter 1",
      topic: "Test topic",
      lesson: "Test lesson",
      duration: "40 min",
      submittedOn: "2026-12-01",
      submittedBy: "EMP-1",
      decidedBy: "EMP-2",
      status: "Approved",
    });
    const got = await listApprovedLessonsForStudent("S-2");
    expect(got).toMatchObject([{ id: "LP-1", by: "Test Teacher" }]);
    for (const id of ["EMP-1", "EMP-2"]) expect(JSON.stringify(got)).not.toContain(id);
  });

  it("every portal read that the lock covers asks for an unlocked guardian", () => {
    const reads = {
      "academic-class-work": ["guardianDiaryFn", "guardianLessonsFn"],
      "academic-setup": ["guardianAcademicsFn"],
      canteen: ["guardianCanteenFn"],
      "exam-snapshot": ["guardianExamSnapshotFn"],
      "guardian-login": ["guardianCourseworkFn"],
    };
    for (const [file, names] of Object.entries(reads)) {
      const text = readFileSync(join(process.cwd(), "src", "lib", `${file}.functions.ts`), "utf8");
      for (const name of names) {
        const body = text.slice(text.indexOf(`export const ${name} `)).split("\nexport const ")[0];
        expect(body, name).toContain("await unlockedGuardian(getCookie(GUARDIAN_COOKIE))");
      }
    }
  });
});
