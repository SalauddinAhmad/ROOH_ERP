import { describe, it, expect, beforeAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { EVAL_CRITERIA, INTERVIEW_CRITERIA } from "./talent-rules";
import { LEAD_SOURCES } from "./lead-rules";
import { COMPLAINT_TYPES } from "./front-rules";

// Batch 5 (talent, front office, leads) on the server, on an in-memory PostgreSQL with every committed
// migration applied (including 0032). PGlite runs one connection, so the repeat-submit cases are
// sequential: they prove the replay path, not multi-connection lock contention.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const who = (employeeId: string, name: string, role: string): StaffIdentity => ({
  employeeId,
  name,
  role,
});
const chairman = who("EMP-104", "Chairman", "super_admin");
const principal = who("EMP-103", "Principal", "hr_admin"); // module.hr + module.front-office
const teacher = who("EMP-101", "Subject Teacher", "teacher"); // neither

const idOf = (r: { ok: boolean; id?: string }): string => r.id ?? "";
const replayedOf = (r: object): boolean => (r as { replayed?: boolean }).replayed === true;
const msgOf = (r: { ok: boolean; message?: string }): string => r.message ?? "";
const q = async <T>(sql: string) => (await pg.query<T>(sql)).rows;

let talent: typeof import("./talent.server");
let front: typeof import("./front.server");
let lead: typeof import("./lead.server");

const adminLines = EVAL_CRITERIA["admin-hr"].map((criterion) => ({
  criterion,
  rating: "Excellent" as const,
}));
const post = {
  requester: "Head of Primary",
  designation: "Coordinator",
  department: "Primary",
  type: "Academic",
};
const sheet = {
  interviewDate: "2027-01-10",
  demoDate: "2027-01-11",
  expectedSalary: 25000,
  noticeDays: 30,
  strengths: "",
  concerns: "",
};
const ivScores = Object.fromEntries(INTERVIEW_CRITERIA.map((c) => [c, 5]));

describe("Batch 5 on the server", () => {
  beforeAll(async () => {
    const files = readdirSync(DRIZZLE_DIR)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const f of files) {
      const sql = readFileSync(join(DRIZZLE_DIR, f), "utf8");
      await pg.exec(sql.split("--> statement-breakpoint").join("\n"));
    }
    await pg.query(`INSERT INTO employees (employee_id, name, username, role, login_active) VALUES
      ('EMP-000', 'Managing Director', 'md.admin', 'super_admin', true),
      ('EMP-101', 'Subject Teacher', NULL, 'teacher', true),
      ('EMP-102', 'Section Head', NULL, 'teacher', true),
      ('EMP-103', 'Principal', NULL, 'hr_admin', true),
      ('EMP-104', 'Chairman', NULL, 'super_admin', true),
      ('EMP-106', 'Accountant', NULL, 'accountant', true),
      ('EMP-107', 'Outsider', NULL, 'staff', true),
      ('EMP-108', 'Locked Staff', NULL, 'staff', false),
      ('EMP-109', 'Second HR', NULL, 'hr_admin', true)`);
    await pg.query(`INSERT INTO applicants (form_no, status) VALUES ('FRM-2027-001', 'Applied')`);
    await pg.query(
      `INSERT INTO students (student_id, name) VALUES ('RIS-2027-001', 'Admitted Child')`,
    );
    talent = await import("./talent.server");
    front = await import("./front.server");
    lead = await import("./lead.server");
  });

  // ---------- HR talent ----------

  it("refuses a self-evaluation", async () => {
    const r = await talent.submitEvaluation(
      {
        kind: "admin-hr",
        targetId: "EMP-103",
        month: "2027-01",
        shareDate: "",
        lines: adminLines,
        idempotencyKey: "EV-SELF-0001",
      },
      principal,
    );
    expect(r.ok).toBe(false);
    expect(msgOf(r)).toBe("You cannot evaluate yourself");
  });

  it("saves an admin-hr evaluation as Pending with the spec score (all Excellent = 100, Excellent band)", async () => {
    const r = await talent.submitEvaluation(
      {
        kind: "admin-hr",
        targetId: "EMP-101",
        month: "2027-01",
        shareDate: "",
        lines: adminLines,
        idempotencyKey: "EV-ADMIN-0001",
      },
      principal,
    );
    expect(r.ok).toBe(true);
    const [row] = await q<{ score: number; band: string; approval: string }>(
      `SELECT score, band, approval FROM hr_evaluations WHERE id='${idOf(r)}'`,
    );
    expect(row).toEqual({ score: 100, band: "Excellent", approval: "Pending" });
  });

  it("saves each of the four other evaluation kinds as Approved with no decider", async () => {
    for (const kind of ["teacher-hod", "teacher-coord", "hod-teacher", "coord-teacher"] as const) {
      const r = await talent.submitEvaluation(
        {
          kind,
          targetId: "EMP-101",
          month: "2027-01",
          shareDate: "",
          lines: EVAL_CRITERIA[kind].map((criterion) => ({
            criterion,
            rating: "Excellent" as const,
          })),
          idempotencyKey: `EV-KIND-${kind}`,
        },
        principal,
      );
      expect(msgOf(r)).toBe("");
      const [row] = await q<{ approval: string; decided_by: string | null }>(
        `SELECT approval, decided_by FROM hr_evaluations WHERE id='${idOf(r)}'`,
      );
      expect(row).toEqual({ approval: "Approved", decided_by: null });
    }
    // An admin-hr evaluation still cannot be Approved without a decider.
    await expect(
      pg.query(
        `INSERT INTO hr_evaluations (id, kind, target_id, by_id, month, lines, score, band, approval)
         VALUES ('EV-X','admin-hr','EMP-102','EMP-103','2027-02','[]',100,'Excellent','Approved')`,
      ),
    ).rejects.toThrow(/hr_evals_decision_ck/);
  });

  it("allows only one evaluation per (kind, target, evaluator, month)", async () => {
    const r = await talent.submitEvaluation(
      {
        kind: "admin-hr",
        targetId: "EMP-101",
        month: "2027-01",
        shareDate: "",
        lines: adminLines,
        idempotencyKey: "EV-ADMIN-0002",
      },
      principal,
    );
    expect(r.ok).toBe(false);
    expect(msgOf(r)).toBe("This person already evaluated that employee for the month");
  });

  it("refuses an evaluation from a login without module.hr", async () => {
    const r = await talent.submitEvaluation(
      {
        kind: "admin-hr",
        targetId: "EMP-103",
        month: "2027-01",
        shareDate: "",
        lines: adminLines,
        idempotencyKey: "EV-TEACH-0001",
      },
      teacher,
    );
    expect(r.ok).toBe(false);
    expect(msgOf(r)).toBe("You do not have access to this section");
  });

  it("lets a different manager decide a Pending evaluation, but never the evaluator", async () => {
    const id = (
      await q<{ id: string }>(
        `SELECT id FROM hr_evaluations WHERE by_id='EMP-103' AND target_id='EMP-101'`,
      )
    )[0]!.id;
    const own = await talent.decideEvaluation(
      { id, decision: "Approved", idempotencyKey: "DEC-OWN-0001" },
      principal,
    );
    expect(own.ok).toBe(false);
    expect(msgOf(own)).toBe("Only a Super Admin can approve evaluations");

    const ok = await talent.decideEvaluation(
      { id, decision: "Approved", idempotencyKey: "DEC-CHK-0001" },
      chairman,
    );
    expect(ok.ok).toBe(true);
    const [row] = await q<{ approval: string; decided_by: string }>(
      `SELECT approval, decided_by FROM hr_evaluations WHERE id='${id}'`,
    );
    expect(row).toEqual({ approval: "Approved", decided_by: "EMP-104" });

    const again = await talent.decideEvaluation(
      { id, decision: "Rejected", idempotencyKey: "DEC-AGAIN-0001" },
      chairman,
    );
    expect(again.ok).toBe(false);
    expect(msgOf(again)).toBe("This evaluation is already decided");
  });

  it("replays the same key and payload, and refuses the same key with a different payload", async () => {
    const first = await talent.createRecRequest(
      { ...post, count: 2, deadline: "2099-03-01", idempotencyKey: "RR-REPLAY-0001" },
      principal,
    );
    const again = await talent.createRecRequest(
      { ...post, count: 2, deadline: "2099-03-01", idempotencyKey: "RR-REPLAY-0001" },
      principal,
    );
    expect(first.ok).toBe(true);
    expect(again.ok).toBe(true);
    expect(replayedOf(again)).toBe(true);
    expect(idOf(again)).toBe(idOf(first));

    const changed = await talent.createRecRequest(
      { ...post, count: 5, deadline: "2099-03-01", idempotencyKey: "RR-REPLAY-0001" },
      principal,
    );
    expect(changed.ok).toBe(false);
    expect(msgOf(changed)).toBe("This request key was already used for a different entry");
  });

  it("scores an applicant's interview and moves Pending to Interview Done", async () => {
    const app = await talent.addApplicant(
      {
        name: "Rahim Uddin",
        type: "Teacher",
        applyFor: "Maths",
        department: "Primary",
        date: "2027-01-02",
        careOf: "",
        idempotencyKey: "AP-ADD-0001",
      },
      principal,
    );
    expect(app.ok).toBe(true);
    const save = await talent.saveInterview(
      {
        ...sheet,
        applicantId: idOf(app),
        scores: ivScores,
        recommendation: "Recruit",
        idempotencyKey: "IV-SAVE-0001",
      },
      principal,
    );
    expect(save.ok).toBe(true);
    const [row] = await q<{ status: string }>(
      `SELECT status FROM rec_applicants WHERE id='${idOf(app)}'`,
    );
    expect(row?.status).toBe("Interview Done");
  });

  it("refuses an interview score outside 0 to 5", async () => {
    const r = await talent.saveInterview(
      {
        ...sheet,
        applicantId: "AP-missing",
        scores: { [INTERVIEW_CRITERIA[0]!]: 6 },
        recommendation: "",
        idempotencyKey: "IV-BAD-0001",
      },
      principal,
    );
    expect(r.ok).toBe(false);
    expect(msgOf(r)).toBe("Each interview score must be 0 to 5");
  });

  it("refuses a task for an inactive login", async () => {
    const r = await talent.createTask(
      {
        assigneeId: "EMP-108",
        date: "2027-01-02",
        due: "2027-02-01",
        remark: "",
        task: "Check the register",
        priority: "Normal",
        idempotencyKey: "TK-LOCK-0001",
      },
      principal,
    );
    expect(r.ok).toBe(false);
    expect(msgOf(r)).toBe("Assignee not found or inactive");
  });

  it("gives Principal Approval to a Super Admin only", async () => {
    await talent.submitEvaluation(
      {
        kind: "admin-hr",
        targetId: "emp-107",
        month: "2027-02",
        shareDate: "2027-03-05",
        lines: adminLines,
        comment: "Steady work",
        idempotencyKey: "EV-CASE-0001",
      },
      principal,
    );
    const [row] = await q<{ id: string; target_id: string }>(
      `SELECT id, target_id FROM hr_evaluations WHERE month='2027-02'`,
    );
    // The Employee ID is stored as issued, whatever case was sent.
    expect(row?.target_id).toBe("EMP-107");
    const byHr = await talent.decideEvaluation(
      { id: row!.id, decision: "Approved", idempotencyKey: "DEC-HR-0001" },
      who("EMP-109", "Second HR", "hr_admin"),
    );
    expect(msgOf(byHr)).toBe("Only a Super Admin can approve evaluations");

    // Even a Super Admin cannot approve what they wrote.
    const mine = await talent.submitEvaluation(
      {
        kind: "admin-hr",
        targetId: "EMP-106",
        month: "2027-03",
        shareDate: "",
        lines: adminLines,
        idempotencyKey: "EV-OWN-0001",
      },
      chairman,
    );
    const own = await talent.decideEvaluation(
      { id: idOf(mine), decision: "Approved", idempotencyKey: "DEC-OWN-0002" },
      chairman,
    );
    expect(msgOf(own)).toBe("The evaluator cannot approve their own evaluation");
  });

  it("archives an evaluation, keeps the row and frees the month", async () => {
    const [row] = await q<{ id: string }>(`SELECT id FROM hr_evaluations WHERE month='2027-02'`);
    const gone = await talent.archiveEvaluation(
      { id: row!.id, idempotencyKey: "EV-ARCH-0001" },
      principal,
    );
    expect(gone.ok).toBe(true);
    const again = await talent.submitEvaluation(
      {
        kind: "admin-hr",
        targetId: "EMP-107",
        month: "2027-02",
        shareDate: "",
        lines: adminLines,
        idempotencyKey: "EV-ARCH-0002",
      },
      principal,
    );
    expect(again.ok).toBe(true);
    const data = await talent.loadTalent(principal);
    expect(data?.evaluations.filter((e) => e.month === "2027-02").map((e) => e.id)).toEqual([
      idOf(again),
    ]);
    const [count] = await q<{ n: number }>(
      `SELECT count(*)::int AS n FROM hr_evaluations WHERE month='2027-02'`,
    );
    expect(count?.n).toBe(2);
  });

  it("keeps a feedback file out of the list and gives it only to HR", async () => {
    const saved = await talent.addFeedback(
      {
        term: "Mid Term",
        department: "Primary",
        className: "Class 1",
        section: "A",
        teacherId: "EMP-101",
        file: { name: "sheet.pdf", type: "application/pdf", size: 6, data: "JVBERi0x" },
        idempotencyKey: "SF-ADD-0001",
      },
      principal,
    );
    expect(saved.ok).toBe(true);
    const data = await talent.loadTalent(principal);
    expect(data?.feedback[0]?.file).toEqual({
      name: "sheet.pdf",
      type: "application/pdf",
      size: 6,
    });
    expect(await talent.talentFile({ list: "feedback", id: idOf(saved) }, teacher)).toBeNull();
    const file = await talent.talentFile({ list: "feedback", id: idOf(saved) }, principal);
    expect(file?.data).toBe("JVBERi0x");
    expect(await talent.loadTalent(teacher)).toBeNull();
  });

  it("does not let the requester approve their own recruitment request", async () => {
    const made = await talent.createRecRequest(
      { ...post, count: 1, deadline: "2099-03-01", idempotencyKey: "RR-SELF-0001" },
      principal,
    );
    const own = await talent.setRequestStatus(
      { id: idOf(made), status: "Approved", idempotencyKey: "RR-SELF-0002" },
      principal,
    );
    expect(msgOf(own)).toBe("You cannot decide your own request");
    const ok = await talent.setRequestStatus(
      { id: idOf(made), status: "Approved", idempotencyKey: "RR-SELF-0003" },
      chairman,
    );
    expect(ok.ok).toBe(true);
    const filled = await talent.setRequestStatus(
      { id: idOf(made), status: "Filled", idempotencyKey: "RR-SELF-0004" },
      principal,
    );
    expect(filled.ok).toBe(true);
    const [row] = await q<{ status: string; decided_by: string }>(
      `SELECT status, decided_by FROM rec_requests WHERE id='${idOf(made)}'`,
    );
    expect(row).toEqual({ status: "Filled", decided_by: "EMP-104" });
  });

  it("changes only the applicant field sent, and archives instead of deleting", async () => {
    const [app] = await q<{ id: string }>(`SELECT id FROM rec_applicants LIMIT 1`);
    await talent.updateApplicant(
      { id: app!.id, feedback: "Good demo class", idempotencyKey: "AP-UPD-0001" },
      principal,
    );
    const [row] = await q<{ status: string; feedback: string; evaluator_id: string }>(
      `SELECT status, feedback, evaluator_id FROM rec_applicants WHERE id='${app!.id}'`,
    );
    expect(row).toEqual({
      status: "Interview Done",
      feedback: "Good demo class",
      evaluator_id: "EMP-103",
    });
    await talent.archiveApplicant({ id: app!.id, idempotencyKey: "AP-ARCH-0001" }, principal);
    expect((await talent.loadTalent(principal))?.applicants).toEqual([]);
    const [count] = await q<{ n: number }>(`SELECT count(*)::int AS n FROM rec_applicants`);
    expect(count?.n).toBe(1);
  });

  it("lets the assignee read and move their own task, and nobody else without module.hr", async () => {
    const made = await talent.createTask(
      {
        assigneeId: "emp-101",
        date: "2027-01-02",
        due: "2027-01-05",
        task: "Update the diary",
        remark: "Class 1",
        priority: "High",
        idempotencyKey: "TK-OWN-0001",
      },
      principal,
    );
    const id = idOf(made);
    const other = await talent.setTaskStatus(
      { id, status: "Done", idempotencyKey: "TK-OWN-0002" },
      who("EMP-107", "Outsider", "staff"),
    );
    expect(msgOf(other)).toBe("You can only update your own task");
    const own = await talent.setTaskStatus(
      { id, status: "Done", doneNote: "Entered", idempotencyKey: "TK-OWN-0003" },
      teacher,
    );
    expect(own.ok).toBe(true);
    const mine = await talent.myTasks(teacher);
    expect(mine.tasks).toMatchObject([
      { id, empId: "EMP-101", status: "Done", doneNote: "Entered", remark: "Class 1" },
    ]);
    expect((await talent.myTasks(who("EMP-107", "Outsider", "staff"))).tasks).toEqual([]);
    const notManager = await talent.archiveTask({ id, idempotencyKey: "TK-OWN-0004" }, teacher);
    expect(msgOf(notManager)).toBe("You do not have access to this section");
    await talent.archiveTask({ id, idempotencyKey: "TK-OWN-0005" }, principal);
    expect((await talent.myTasks(teacher)).tasks).toEqual([]);
  });

  // ---------- Front office ----------

  it("records an SMS notice as Waiting for SMS service, never sends it", async () => {
    const r = await front.saveNotice(
      {
        audience: "Student",
        name: "Holiday",
        description: "School closed",
        from: "2027-02-21",
        to: "2027-02-21",
        sms: true,
        idempotencyKey: "NT-SMS-0001",
      },
      principal,
    );
    expect(r.ok).toBe(true);
    const [row] = await q<{ sms_status: string }>(
      `SELECT sms_status FROM fo_notices WHERE id='${idOf(r)}'`,
    );
    expect(row?.sms_status).toBe("Waiting for SMS service");
  });

  it("checks a visitor out once, and only after the in time", async () => {
    const v = await front.saveVisitor(
      {
        date: "2026-12-31",
        name: "Visitor A",
        purpose: "Admission enquiry",
        mobile: "01711111111",
        meet: "Principal",
        inTime: "10:00",
        outTime: "",
        idempotencyKey: "VS-IN-0001",
      },
      principal,
    );
    expect(v.ok).toBe(true);
    const early = await front.checkOutVisitor(
      { id: idOf(v), outTime: "09:00", idempotencyKey: "VS-OUT-EARLY" },
      principal,
    );
    expect(early.ok).toBe(false);
    expect(msgOf(early)).toBe("Out time must be after in time");
    const out = await front.checkOutVisitor(
      { id: idOf(v), outTime: "10:30", idempotencyKey: "VS-OUT-0001" },
      principal,
    );
    expect(out.ok).toBe(true);
    const twice = await front.checkOutVisitor(
      { id: idOf(v), outTime: "11:00", idempotencyKey: "VS-OUT-0002" },
      principal,
    );
    expect(twice.ok).toBe(false);
    expect(msgOf(twice)).toBe("Already checked out");
  });

  it("refuses a second event on the same venue at an overlapping time", async () => {
    const base = {
      type: "Sports" as const,
      date: "2027-02-10",
      venue: "Main Field",
      organizer: "PE",
      audience: "All",
      description: "",
    };
    const first = await front.saveEvent(
      { ...base, name: "Sports Day", start: "09:00", end: "11:00", idempotencyKey: "EVT-A-0001" },
      principal,
    );
    expect(first.ok).toBe(true);
    const clash = await front.saveEvent(
      { ...base, name: "Prize Giving", start: "10:00", end: "12:00", idempotencyKey: "EVT-B-0001" },
      principal,
    );
    expect(clash.ok).toBe(false);
    expect(msgOf(clash)).toContain("already booked");
    const ok = await front.saveEvent(
      { ...base, name: "Prize Giving", start: "11:00", end: "12:00", idempotencyKey: "EVT-C-0001" },
      principal,
    );
    expect(ok.ok).toBe(true);
  });

  it("treats a venue with a trailing space as the same venue (no double booking)", async () => {
    const base = {
      type: "Sports" as const,
      date: "2027-02-11",
      organizer: "PE",
      audience: "All",
      description: "",
    };
    const first = await front.saveEvent(
      {
        ...base,
        name: "Trials",
        venue: "Hall 2",
        start: "09:00",
        end: "11:00",
        idempotencyKey: "EVT-T-0001",
      },
      principal,
    );
    expect(first.ok).toBe(true);
    const clash = await front.saveEvent(
      {
        ...base,
        name: "Practice",
        venue: "Hall 2 ",
        start: "10:00",
        end: "12:00",
        idempotencyKey: "EVT-T-0002",
      },
      principal,
    );
    expect(clash.ok).toBe(false);
    expect(msgOf(clash)).toContain("already booked");
  });

  it("refuses a date that has the right shape but is not a real day", async () => {
    const r = await front.saveVisitor(
      {
        date: "2026-02-30",
        name: "Visitor B",
        purpose: "Enquiry",
        mobile: "01733333333",
        meet: "Principal",
        inTime: "10:00",
        outTime: "",
        idempotencyKey: "VS-BADDATE-0001",
      },
      principal,
    );
    expect(r.ok).toBe(false);
    expect(msgOf(r)).toBe("Enter a valid date");
  });

  it("refuses a front office write from a login without module.front-office", async () => {
    const r = await front.saveComplaint(
      {
        date: "2026-12-31",
        type: COMPLAINT_TYPES[0]!,
        by: "Parent",
        mobile: "01722222222",
        details: "Noise",
        status: "Open",
        resolution: "",
        idempotencyKey: "CP-TEACH-0001",
      },
      teacher,
    );
    expect(r.ok).toBe(false);
    expect(msgOf(r)).toBe("You do not have access to this section");
    expect((await q<{ n: number }>(`SELECT count(*)::int AS n FROM fo_complaints`))[0]?.n).toBe(0);
  });

  // ---------- Admission leads ----------

  const leadInput = (phone: string, key: string) => ({
    source: LEAD_SOURCES[0]!,
    campaign: "",
    guardian: "Karim",
    phone,
    email: "",
    child: "",
    classWanted: "",
    area: "",
    nextFollowUp: "",
    idempotencyKey: key,
  });

  it("dedupes a lead by normalised phone (+880 form matches 017…)", async () => {
    const first = await lead.createLead(leadInput("01712345678", "LD-ADD-0001"), principal);
    expect(first.ok).toBe(true);
    const dupe = await lead.createLead(leadInput("+8801712345678", "LD-ADD-0002"), principal);
    expect(dupe.ok).toBe(false);
    expect(msgOf(dupe)).toContain(`already belongs to lead ${idOf(first)}`);
  });

  it("moves New to Contacted on a call, but a note does not move the stage", async () => {
    const created = await lead.createLead(leadInput("01812345678", "LD-STAGE-0001"), principal);
    const id = idOf(created);
    await lead.logActivity(
      {
        leadId: id,
        kind: "Note",
        outcome: "",
        note: "Interested in Class 1",
        nextFollowUp: "",
        idempotencyKey: "LA-NOTE-0001",
      },
      principal,
    );
    expect(
      (await q<{ stage: string }>(`SELECT stage FROM lead_leads WHERE id='${id}'`))[0]?.stage,
    ).toBe("New");
    await lead.logActivity(
      {
        leadId: id,
        kind: "Call",
        outcome: "",
        note: "",
        nextFollowUp: "",
        idempotencyKey: "LA-CALL-0001",
      },
      principal,
    );
    expect(
      (await q<{ stage: string }>(`SELECT stage FROM lead_leads WHERE id='${id}'`))[0]?.stage,
    ).toBe("Contacted");
  });

  it("refuses Applied without a valid Form No, and Admitted without a valid Student ID", async () => {
    const created = await lead.createLead(leadInput("01912345678", "LD-HAND-0001"), principal);
    const id = idOf(created);
    const noForm = await lead.moveLead(
      {
        leadId: id,
        target: "Applied",
        lostReason: "",
        applicantId: "FRM-NOPE",
        studentId: "",
        idempotencyKey: "MV-APP-BAD",
      },
      principal,
    );
    expect(noForm.ok).toBe(false);
    expect(msgOf(noForm)).toBe("Enter a valid admission Form No from Admissions");

    const applied = await lead.moveLead(
      {
        leadId: id,
        target: "Applied",
        lostReason: "",
        applicantId: "FRM-2027-001",
        studentId: "",
        idempotencyKey: "MV-APP-0001",
      },
      principal,
    );
    expect(applied.ok).toBe(true);

    const noStudent = await lead.moveLead(
      {
        leadId: id,
        target: "Admitted",
        lostReason: "",
        applicantId: "",
        studentId: "RIS-9999-999",
        idempotencyKey: "MV-ADM-BAD",
      },
      principal,
    );
    expect(msgOf(noStudent)).toBe("Enter the Student ID given at admission");

    const admitted = await lead.moveLead(
      {
        leadId: id,
        target: "Admitted",
        lostReason: "",
        applicantId: "FRM-2027-001",
        studentId: "RIS-2027-001",
        idempotencyKey: "MV-ADM-0001",
      },
      principal,
    );
    expect(admitted.ok).toBe(true);
  });

  it("keeps the Form No link when an Admitted move leaves the Form No blank", async () => {
    const created = await lead.createLead(leadInput("01912345690", "LD-KEEP-0001"), principal);
    const id = idOf(created);
    const applied = await lead.moveLead(
      {
        leadId: id,
        target: "Applied",
        lostReason: "",
        applicantId: "FRM-2027-001",
        studentId: "",
        idempotencyKey: "MV-KEEP-APP",
      },
      principal,
    );
    expect(applied.ok).toBe(true);
    const admitted = await lead.moveLead(
      {
        leadId: id,
        target: "Admitted",
        lostReason: "",
        applicantId: "",
        studentId: "RIS-2027-001",
        idempotencyKey: "MV-KEEP-ADM",
      },
      principal,
    );
    expect(admitted.ok).toBe(true);
    const row = await q<{ applicant_form_no: string | null; stage: string }>(
      `SELECT applicant_form_no, stage FROM lead_leads WHERE id='${id}'`,
    );
    expect(row[0]?.stage).toBe("Admitted");
    expect(row[0]?.applicant_form_no).toBe("FRM-2027-001");
  });

  it("keeps an admitted lead closed: no further stage move", async () => {
    const id = (
      await q<{ id: string }>(`SELECT id FROM lead_leads WHERE phone_norm='01912345678'`)
    )[0]!.id;
    const r = await lead.moveLead(
      {
        leadId: id,
        target: "Lost",
        lostReason: "changed mind",
        applicantId: "",
        studentId: "",
        idempotencyKey: "MV-CLOSED-0001",
      },
      principal,
    );
    expect(r.ok).toBe(false);
    expect(msgOf(r)).toBe("An admitted lead is closed");
  });

  const count = async () =>
    (await q<{ n: number }>(`SELECT count(*)::int AS n FROM lead_leads`))[0]!.n;
  const rowOf = async (id: string) =>
    (await q<Record<string, unknown>>(`SELECT * FROM lead_leads WHERE id='${id}'`))[0]!;
  const timelineOf = (id: string) =>
    q<{ kind: string; note: string; by_id: string }>(
      `SELECT kind, note, by_id FROM lead_activities WHERE lead_id='${id}' ORDER BY at`,
    );

  it("imports a CSV, skipping invalid and duplicate rows and stripping formulas", async () => {
    const before = await count();
    // 01712345678 is already on file; 01555000111 is repeated inside the file.
    const text = [
      "full_name,phone_number,email,campaign_name,created_time",
      "Rina,+8801555000111,,Admission 2027,2026-12-20T10:00:00Z",
      "=HYPERLINK(),01555000222,,@ads,",
      "Bad,123,,,",
      "Dup,01712345678,,,",
      "Rina again,01555000111,,,",
    ].join("\n");
    const input = { text, source: "Facebook Ads", idempotencyKey: "IMP-CSV-0001" };
    const r = await lead.importLeads(input, principal);
    expect(r).toMatchObject({ ok: true, added: 2, duplicates: 2, invalid: 1 });
    expect(await count()).toBe(before + 2);
    const rows = await q<Record<string, string>>(
      `SELECT id, guardian, campaign, assigned_to, created_at::date::text AS day FROM lead_leads
       WHERE phone_norm LIKE '01555%' ORDER BY phone_norm`,
    );
    expect(rows[0]).toMatchObject({ guardian: "Rina", assigned_to: "EMP-103", day: "2026-12-20" });
    expect(rows[1]).toMatchObject({ guardian: "HYPERLINK()", campaign: "ads" });
    expect(await timelineOf(rows[0]!["id"]!)).toEqual([
      { kind: "Import", note: "Imported from Facebook Ads file", by_id: "EMP-103" },
    ]);
    // A resend is not a second import.
    const again = await lead.importLeads(input, principal);
    expect(replayedOf(again)).toBe(true);
    expect(await count()).toBe(before + 2);
  });

  it("refuses an import without a phone column, and one from somebody without access", async () => {
    const bad = await lead.importLeads(
      { text: "x,y\n1,2", source: "Website", idempotencyKey: "IMP-HEAD-0001" },
      principal,
    );
    expect(msgOf(bad)).toBe("File needs a name column and a phone column");
    const denied = await lead.importLeads(
      { text: "name,phone\nA,01555000333", source: "Website", idempotencyKey: "IMP-DENY-001" },
      teacher,
    );
    expect(msgOf(denied)).toBe("You do not have access to this section");
    expect(await lead.listLeads(teacher)).toBeNull();
    expect(await lead.studentLead("RIS-2027-001", teacher)).toBeNull();
  });

  it("numbers leads, writes the timeline for created and stage moves, and stores the assignee", async () => {
    const r = await lead.createLead(
      { ...leadInput("+880 1312-345678", "LD-TIME-0001"), assignedTo: "EMP-104" },
      principal,
    );
    const id = idOf(r);
    expect(id).toMatch(/^LD-\d{4}$/);
    expect(await rowOf(id)).toMatchObject({ phone: "01312345678", assigned_to: "EMP-104" });
    await lead.moveLead(
      {
        leadId: id,
        target: "Lost",
        lostReason: "Moved away",
        applicantId: "",
        studentId: "",
        idempotencyKey: "MV-TIME-0001",
      },
      principal,
    );
    expect((await timelineOf(id)).map((a) => [a.kind, a.note])).toEqual([
      ["Created", "Lead added"],
      ["Stage", "New → Lost · Moved away"],
    ]);
    const unknown = await lead.createLead(
      { ...leadInput("01312345679", "LD-TIME-0002"), assignedTo: "EMP-999" },
      principal,
    );
    expect(msgOf(unknown)).toBe("Choose a staff member from the list");
  });

  it("admits without a Form No and stores the Student ID as issued", async () => {
    const id = idOf(await lead.createLead(leadInput("01322345678", "LD-CASE-0001"), principal));
    const r = await lead.moveLead(
      {
        leadId: id,
        target: "Admitted",
        lostReason: "",
        applicantId: "",
        studentId: "ris-2027-001",
        idempotencyKey: "MV-CASE-0001",
      },
      principal,
    );
    expect(r.ok).toBe(true);
    expect(await rowOf(id)).toMatchObject({ stage: "Admitted", student_id: "RIS-2027-001" });
    const card = await lead.studentLead("RIS-2027-001", principal);
    expect(card?.lead).toMatchObject({ id, contacts: 0 });
  });

  it("edits a lead but never onto another lead's number", async () => {
    const id = idOf(await lead.createLead(leadInput("01332345678", "LD-EDIT-0001"), principal));
    const taken = await lead.updateLead(
      { ...leadInput("01712345678", "LD-EDIT-0002"), id },
      principal,
    );
    expect(msgOf(taken)).toContain("already belongs to lead");
    const saved = await lead.updateLead(
      {
        ...leadInput("01332345678", "LD-EDIT-0003"),
        id,
        guardian: "Nadia",
        assignedTo: "EMP-101",
      },
      principal,
    );
    expect(saved.ok).toBe(true);
    expect(await rowOf(id)).toMatchObject({
      guardian: "Nadia",
      assigned_to: "EMP-101",
      stage: "New",
    });
  });

  it("archives a lead: hidden, kept, closed to changes, and its number free again", async () => {
    const id = idOf(await lead.createLead(leadInput("01342345678", "LD-ARCH-0001"), principal));
    const r = await lead.archiveLead({ leadId: id, idempotencyKey: "LD-ARCH-DEL1" }, principal);
    expect(r.ok).toBe(true);
    expect(await rowOf(id)).toMatchObject({ archived_by: "EMP-103" });
    const listed = await lead.listLeads(principal);
    expect(listed?.leads.some((l) => l.id === id)).toBe(false);
    const late = await lead.logActivity(
      {
        leadId: id,
        kind: "Call",
        outcome: "",
        note: "",
        nextFollowUp: "",
        idempotencyKey: "LA-ARCH-0001",
      },
      principal,
    );
    expect(msgOf(late)).toBe("Lead not found");
    const again = await lead.createLead(leadInput("01342345678", "LD-ARCH-0002"), principal);
    expect(again.ok).toBe(true);
    expect(idOf(again)).not.toBe(id);
    const audit = await q<{ n: number }>(
      `SELECT count(*)::int AS n FROM audit_log WHERE action='lead.archive' AND entity_id='${id}'`,
    );
    expect(audit[0]?.n).toBe(1);
  });

  // ---------- Database guards ----------

  it("the database refuses a self-evaluation even if the server check were skipped", async () => {
    await expect(
      pg.query(
        `INSERT INTO hr_evaluations (id, kind, target_id, by_id, month, lines, score, band, approval)
         VALUES ('EV-RAW-SELF','teacher-hod','EMP-101','EMP-101','2027-01','[]',50,'Fair','Approved')`,
      ),
    ).rejects.toThrow();
  });

  it("the database refuses a lead phone duplicate and a non-Bangladesh phone", async () => {
    await expect(
      pg.query(
        `INSERT INTO lead_leads (id, source, guardian, phone, phone_norm) VALUES ('LD-RAW-1','x','G','01712345678','01712345678')`,
      ),
    ).rejects.toThrow();
    await expect(
      pg.query(
        `INSERT INTO lead_leads (id, source, guardian, phone, phone_norm) VALUES ('LD-RAW-2','x','G','123','123')`,
      ),
    ).rejects.toThrow();
  });

  it("write_keys and lead_activities are append-only: no UPDATE or DELETE", async () => {
    await expect(pg.query(`UPDATE write_keys SET scope='tampered'`)).rejects.toThrow();
    await expect(pg.query(`DELETE FROM lead_activities`)).rejects.toThrow();
  });
});
