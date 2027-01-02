// Saves that check first and then insert take an advisory lock on what they check, so requests that
// arrive together queue instead of all passing the check. PGlite has one connection and cannot race
// two transactions, so these tests read the SQL sent: the lock must come before the check.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { today } from "./dates";

const pg = new PGlite();
const sent: { query: string; params: unknown[] }[] = [];
const testDb = drizzle(pg, {
  schema,
  logger: { logQuery: (query, params) => void sent.push({ query, params }) },
});
vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const admin: StaffIdentity = { employeeId: "EMP-SA", name: "Admin", role: "super_admin" };
const hr: StaffIdentity = { employeeId: "EMP-HR", name: "HR", role: "hr_admin" };

const karz = await import("./finance-karz.server");
const setup = await import("./academic-setup.server");
const records = await import("./academic-records.server");
const monthly = await import("./exam-monthly.server");
const exams = await import("./exam-config.server");
const petty = await import("./finance-petty-bills.server");
const entries = await import("./finance-entries.server");
const fees = await import("./finance-fees.server");
const payroll = await import("./payroll-run.server");
const canteen = await import("./canteen.server");
const applicants = await import("./applicant-records.server");
const studentRecords = await import("./student-records.server");

/** The advisory lock on `key` was taken, and before the first read of `table` that follows. */
function expectLockBeforeReading(key: string, table: string, containing = "") {
  const lock = sent.findIndex(
    (s) => s.query.includes("pg_advisory_xact_lock") && s.params[0] === key,
  );
  expect(lock, `lock ${key}`).toBeGreaterThanOrEqual(0);
  const read = sent.findIndex(
    (s) =>
      s.query.startsWith("select") &&
      s.query.includes(`"${table}"`) &&
      s.query.includes(containing),
  );
  expect(read, `read of ${table}`).toBeGreaterThan(lock);
}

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
    `INSERT INTO employees (employee_id, name, role, login_active) VALUES
      ('EMP-SA','Admin','super_admin',true), ('EMP-HR','HR','hr_admin',true), ('EMP-B','Borrower','teacher',true)`,
  );
  await pg.query(
    `INSERT INTO students (student_id, name, class_name, section, status, profile)
     VALUES ('S-1','Rahim','Class 4','A','Active','{}')`,
  );
});

beforeEach(() => void (sent.length = 0));

describe("the lock is taken before the check", () => {
  it("Karz request: one open loan per employee", async () => {
    const input = {
      empId: "EMP-B",
      designation: "Teacher",
      day: today(),
      reason: "t",
      amount: 100,
      months: 2,
      session: "2027",
    };
    expect(await karz.requestKarz(input, admin, "KZ-1")).toEqual({ ok: true });
    expectLockBeforeReading("karz_request:EMP-B", "karz_loans");
  });

  it("subject add and rename", async () => {
    const subject = { session: "2027", className: "Class 4", examEligible: true };
    const added = await setup.addSubject(admin, { ...subject, name: "Math" });
    const first = sent.findIndex((s) => s.params[0] === "academic_subject:2027|Class 4|math");
    expect(first).toBeGreaterThanOrEqual(0);
    expect(sent.findIndex((s) => s.query.startsWith("insert"))).toBeGreaterThan(first);
    sent.length = 0;
    await setup.editSubject(admin, (added as { id: string }).id, { ...subject, name: "Science" });
    const lock = sent.findIndex((s) => s.params[0] === "academic_subject:2027|Class 4|science");
    expect(lock).toBeGreaterThanOrEqual(0);
    expect(sent.findIndex((s) => s.query.startsWith("update"))).toBeGreaterThan(lock);
  });

  it("first entry of exam marks", async () => {
    await records.saveExamMarks(admin, {
      term: "Mid Term",
      className: "Class 4",
      section: "A",
      subject: "Math",
      marks: { "S-1": 40 },
    });
    expectLockBeforeReading("exam_marks:Mid Term|Class 4|Math", "exam_marks");
  });

  it("monthly report period", async () => {
    const input = {
      term: "Mid Term" as const,
      className: "Class 4",
      section: "A",
      from: "2027-01-01",
      to: "2027-01-31",
    };
    await monthly.createMonthly(admin, input);
    expectLockBeforeReading(
      "exam_monthly:Mid Term|Class 4|A|2027-01-01|2027-01-31",
      "exam_monthly_reports",
    );
  });

  it("petty cash: one open advance per person, and the Cash balance", async () => {
    await petty.assignPetty({ empId: "EMP-B", day: today(), assigned: 10 }, admin, "PA-1");
    expectLockBeforeReading("petty_open:EMP-B", "petty_advances");
    expectLockBeforeReading("ledger_account:Cash", "finance_ledger");
  });

  it("transfer: the balance of the paying account", async () => {
    await entries.createTransfer(
      { day: today(), from: "Bank", to: "Cash", amount: 10, note: "" },
      admin,
      "TR-1",
    );
    expectLockBeforeReading("ledger_account:Bank", "finance_ledger");
  });

  it("purchase bill number", async () => {
    await petty.addBill(
      {
        poNo: "",
        supplier: "Acme",
        contact: "",
        billNo: "B-1",
        day: today(),
        amount: 10,
        notes: "",
        head: "",
        summary: "",
        file: null,
      },
      admin,
      "BL-1",
    );
    expectLockBeforeReading("bill:acme|b-1", "bills");
  });

  it("salary sheet of a month with no row yet", async () => {
    const month = today().slice(0, 7);
    // Nobody here has a salary, so every net is 0.
    const seen = ["EMP-B", "EMP-HR", "EMP-SA"].map((empId) => ({ empId, net: 0 }));
    const sentSheet = { month, seen, idempotencyKey: crypto.randomUUID() };
    expect(await payroll.submitPayRun(sentSheet, hr)).toMatchObject({ ok: true });
    expectLockBeforeReading("hr:payroll", "pay_runs");
  });

  it("canteen recharge reference, ignoring capitals", async () => {
    await canteen.openShift({ opening: 0, idempotencyKey: "open-1" }, admin);
    sent.length = 0;
    await canteen.recordTopUp(
      { personId: "S-1", amount: 50, reference: "TXN-9", idempotencyKey: "top-1" },
      admin,
    );
    expectLockBeforeReading("canteen-ref:txn-9", "canteen_wallet_entries", "lower(");
  });

  it("application form number and Student ID", async () => {
    await applicants.saveApplicantRecord(
      "submit",
      JSON.stringify({ formNo: "F-1", session: "2027", classFor: "One" }),
      admin,
    );
    expectLockBeforeReading("applicant:F-1", "applicants");
    sent.length = 0;
    await studentRecords.saveStudentRecord(
      "admit",
      "S-2",
      JSON.stringify({
        id: "S-2",
        firstName: "Nila",
        lastName: "",
        className: "Class 4",
        section: "A",
        status: "Active",
        fatherName: "",
        fatherPhone: "",
      }),
      admin,
    );
    const lock = sent.findIndex((s) => s.params[0] === "student:S-2");
    expect(lock).toBeGreaterThanOrEqual(0);
    expect(sent.findIndex((s) => s.query.includes(`from "students"`))).toBeGreaterThan(lock);
  });
});

describe("requests arriving together", () => {
  it("one temporary pass, and the others are told why", async () => {
    const input = {
      term: "Mid Term" as const,
      studentId: "S-1",
      exam: "Maths",
      start: "2027-01-05",
      end: "2027-01-06",
    };
    const results = await Promise.all([1, 2, 3, 4].map(() => exams.requestPass(admin, input)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    for (const r of results.filter((x) => !x.ok))
      expect(r).toEqual({ ok: false, message: "This student already has a pass for the term" });
  });

  it("one discount of a kind per student", async () => {
    const input = {
      studentId: "S-1",
      discountType: "Sibling",
      applicableFor: "Tuition",
      mode: "%" as const,
      value: 10,
      reason: "Second child",
    };
    const results = await Promise.all(
      [1, 2, 3, 4].map(() => fees.recommendConcession(input, admin)),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const rows = await pg.query(`SELECT id FROM fee_concessions WHERE student_id='S-1'`);
    expect(rows.rows).toHaveLength(1);
  });
});
