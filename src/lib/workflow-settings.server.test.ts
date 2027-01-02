import { describe, it, expect, beforeAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Workflow and settings on the server, on an in-memory PostgreSQL with every committed migration
// applied (including 0031). PGlite runs one connection, so the repeat-submit cases are sequential:
// they prove the replay path, not multi-connection lock contention.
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
const principal = who("EMP-103", "Principal", "hr_admin");
const sectionHead = who("EMP-102", "Section Head", "teacher");
const teacher = who("EMP-101", "Subject Teacher", "teacher");
const outsider = who("EMP-107", "Outsider", "staff");
const dsl = who("EMP-108", "DSL Officer", "staff");

// Results are a union; the id is read only from a successful result.
const idOf = (r: { ok: boolean; id?: string }): string => r.id ?? "";
// Replay flag exists on successful results only.
const replayedOf = (r: object): boolean => (r as { replayed?: boolean }).replayed === true;

let wf: typeof import("./workflow.server");
let reads: typeof import("./workflow-reads.server");
let st: typeof import("./settings.server");

const q = async <T>(sql: string) => (await pg.query<T>(sql)).rows;
const requestRow = async (id: string) =>
  (
    await q<{ approval_status: string; approver_role: string; confidentiality: string }>(
      `SELECT approval_status, approver_role, confidentiality FROM wf_requests WHERE id='${id}'`,
    )
  )[0]!;
const sessionCount = async (sql: string) => Number((await q<{ n: number }>(sql))[0]?.n);

describe("workflow and settings on the server", () => {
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
      ('EMP-108', 'DSL Officer', NULL, 'staff', true)`);
    // Workflow roles: one permanent holder each (created_by is the Chairman).
    await pg.query(`INSERT INTO wf_assignments (id, employee_id, role, scope, starts_on, acting, dsl, created_by) VALUES
      ('AS-1', 'EMP-101', 'SUBJECT_TEACHER', 'school', '2000-01-01', false, false, 'EMP-104'),
      ('AS-2', 'EMP-102', 'SECTION_HEAD', 'school', '2000-01-01', false, false, 'EMP-104'),
      ('AS-3', 'EMP-103', 'PRINCIPAL', 'school', '2000-01-01', false, false, 'EMP-104'),
      ('AS-4', 'EMP-104', 'CHAIRMAN', 'school', '2000-01-01', false, false, 'EMP-104'),
      ('AS-5', 'EMP-108', 'ADMIN_OFFICER', 'school', '2000-01-01', false, true, 'EMP-104')`);
    wf = await import("./workflow.server");
    reads = await import("./workflow-reads.server");
    st = await import("./settings.server");
  });

  // ---------- Workflow ----------

  it("a purchase is never auto-approved and routes to the Chairman", async () => {
    const r = await wf.createRequest(
      {
        type: "purchase",
        payload: { item: "Chairs", amount: "5000", qty: "10" },
        idempotencyKey: "REQ-PURCHASE-0001",
      },
      teacher,
    );
    expect(r.ok).toBe(true);
    const row = await requestRow(idOf(r));
    expect(row.approval_status).toBe("pending");
    expect(row.approver_role).toBe("CHAIRMAN");
  });

  it("a requester cannot decide their own request, and the wrong approver is refused", async () => {
    const r = await wf.createRequest(
      {
        type: "purchase",
        payload: { item: "Desks", amount: "9000" },
        idempotencyKey: "REQ-DECIDE-0001",
      },
      teacher,
    );
    const id = idOf(r);
    expect((await wf.decideRequest({ id, decision: "approved", comment: "" }, teacher)).ok).toBe(
      false,
    );
    expect((await wf.decideRequest({ id, decision: "approved", comment: "" }, principal)).ok).toBe(
      false,
    );
    expect((await requestRow(id)).approval_status).toBe("pending");
    expect(
      (await wf.decideRequest({ id, decision: "approved", comment: "Approved" }, chairman)).ok,
    ).toBe(true);
    expect((await requestRow(id)).approval_status).toBe("approved");
  });

  it("leave of 3 days or less goes to the manager; longer leave goes to the Chairman", async () => {
    const short = await wf.createRequest(
      {
        type: "leave",
        payload: { from: "2027-02-01", days: "2" },
        idempotencyKey: "REQ-LEAVE-SHORT",
      },
      teacher,
    );
    const long = await wf.createRequest(
      {
        type: "leave",
        payload: { from: "2027-02-10", days: "5" },
        idempotencyKey: "REQ-LEAVE-LONG",
      },
      teacher,
    );
    expect((await requestRow(idOf(short))).approver_role).toBe("SECTION_HEAD");
    expect((await requestRow(idOf(long))).approver_role).toBe("CHAIRMAN");
  });

  it("evidence is required before a task can be submitted", async () => {
    const tpl = await wf.addTemplate(
      {
        role: "SUBJECT_TEACHER",
        name: "Lesson plan",
        expected: "Plan uploaded",
        frequency: "daily",
        evidenceType: "note",
        evidenceRequired: true,
        reviewerRole: "SECTION_HEAD",
      },
      chairman,
    );
    expect(tpl.ok).toBe(true);
    const task = await wf.createTaskFromTemplate(
      { templateId: idOf(tpl), assigneeId: "EMP-101", dueOn: "2099-12-31" },
      chairman,
    );
    expect(task.ok).toBe(true);
    const taskId = idOf(task);
    expect((await wf.startTask(taskId, teacher)).ok).toBe(true);
    const empty = await wf.submitTask(
      { id: taskId, value: "", note: "", idempotencyKey: "SUBMIT-EMPTY-0001" },
      teacher,
    );
    expect(empty.ok).toBe(false);
    const filled = await wf.submitTask(
      { id: taskId, value: "Week 1 plan", note: "", idempotencyKey: "SUBMIT-FILLED-0001" },
      teacher,
    );
    expect(filled.ok).toBe(true);
    // The reviewer accepts; a stranger cannot review.
    expect(
      (await wf.reviewTask({ id: taskId, result: "accepted", comment: "" }, outsider)).ok,
    ).toBe(false);
    expect(
      (await wf.reviewTask({ id: taskId, result: "accepted", comment: "" }, sectionHead)).ok,
    ).toBe(true);
  });

  it("maker ≠ checker: the assignee cannot review their own task", async () => {
    const tpl = await wf.addTemplate(
      {
        role: "SECTION_HEAD",
        name: "Section report",
        expected: "Report filed",
        frequency: "weekly",
        evidenceType: "note",
        evidenceRequired: true,
        reviewerRole: "SECTION_HEAD",
      },
      chairman,
    );
    const task = await wf.createTaskFromTemplate(
      { templateId: idOf(tpl), assigneeId: "EMP-102", dueOn: "2099-12-31" },
      chairman,
    );
    const taskId = idOf(task);
    await wf.startTask(taskId, sectionHead);
    await wf.submitTask(
      { id: taskId, value: "Filed", note: "", idempotencyKey: "SUBMIT-SELF-0001" },
      sectionHead,
    );
    expect(
      (await wf.reviewTask({ id: taskId, result: "accepted", comment: "" }, sectionHead)).ok,
    ).toBe(false);
  });

  it("a warning about a staff member is visible to the subject, requester, approver, Chairman and Principal only", async () => {
    const r = await wf.createRequest(
      {
        type: "warning",
        payload: { staffId: "EMP-101", details: "Late to class three times", severity: "normal" },
        idempotencyKey: "REQ-WARNING-0001",
      },
      sectionHead,
    );
    expect(r.ok).toBe(true);
    const id = idOf(r);
    expect((await requestRow(id)).confidentiality).toBe("restricted_hr");
    expect((await wf.readRequest(id, teacher)).ok).toBe(true);
    expect((await wf.readRequest(id, sectionHead)).ok).toBe(true);
    expect((await wf.readRequest(id, principal)).ok).toBe(true);
    expect((await wf.readRequest(id, chairman)).ok).toBe(true);
    expect((await wf.readRequest(id, outsider)).ok).toBe(false);
    expect((await wf.readRequest(id, dsl)).ok).toBe(false);
  });

  it("a child-safety incident is hidden from the accused and visible to the DSL, requester and Chairman", async () => {
    const r = await wf.createRequest(
      {
        type: "incident",
        payload: { accusedId: "EMP-101", details: "Concern raised about conduct" },
        idempotencyKey: "REQ-INCIDENT-0001",
      },
      sectionHead,
    );
    expect(r.ok).toBe(true);
    const id = idOf(r);
    expect((await requestRow(id)).confidentiality).toBe("restricted_safety");
    expect((await wf.readRequest(id, teacher)).ok).toBe(false);
    expect((await wf.readRequest(id, dsl)).ok).toBe(true);
    expect((await wf.readRequest(id, sectionHead)).ok).toBe(true);
    expect((await wf.readRequest(id, chairman)).ok).toBe(true);
    expect((await wf.readRequest(id, outsider)).ok).toBe(false);
  });

  it("idempotency: a replay returns the same request; the same key with another payload is refused", async () => {
    const first = await wf.createRequest(
      {
        type: "leave",
        payload: { from: "2027-03-01", days: "1" },
        idempotencyKey: "REQ-IDEM-0001",
      },
      teacher,
    );
    const replay = await wf.createRequest(
      {
        type: "leave",
        payload: { from: "2027-03-01", days: "1" },
        idempotencyKey: "REQ-IDEM-0001",
      },
      teacher,
    );
    expect(replay.ok).toBe(true);
    expect(idOf(replay)).toBe(idOf(first));
    expect(replayedOf(replay)).toBe(true);
    const mismatch = await wf.createRequest(
      {
        type: "leave",
        payload: { from: "2027-03-01", days: "4" },
        idempotencyKey: "REQ-IDEM-0001",
      },
      teacher,
    );
    expect(mismatch.ok).toBe(false);
  });

  // ---------- Settings ----------

  it("a duplicate username is refused and a login change bumps auth_version", async () => {
    const before = await q<{ v: number }>(
      `SELECT auth_version AS v FROM employees WHERE employee_id='EMP-101'`,
    );
    const ok = await st.saveStaffLogin(
      {
        employeeId: "EMP-101",
        username: "subject.teacher",
        role: "teacher",
        loginActive: true,
        password: "Secret-pass-123",
        idempotencyKey: "LOGIN-EMP101-0001",
      },
      chairman,
    );
    expect(ok.ok).toBe(true);
    const dup = await st.saveStaffLogin(
      {
        employeeId: "EMP-102",
        username: "subject.teacher",
        role: "teacher",
        loginActive: true,
        password: "Another-pass-1",
        idempotencyKey: "LOGIN-EMP102-0001",
      },
      chairman,
    );
    expect(dup.ok).toBe(false);
    const after = await q<{ v: number }>(
      `SELECT auth_version AS v FROM employees WHERE employee_id='EMP-101'`,
    );
    expect(after[0]!.v).toBe(before[0]!.v + 1);
  });

  it("the password is never written to audit_log", async () => {
    const rows = await q<{ details: string }>(
      `SELECT details::text AS details FROM audit_log WHERE action = 'settings.login.save'`,
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.details).not.toContain("Secret-pass-123");
  });

  it("the Managing Director login cannot be disabled or demoted", async () => {
    const disabled = await st.saveStaffLogin(
      {
        employeeId: "EMP-000",
        username: "md.admin",
        role: "super_admin",
        loginActive: false,
        password: "",
        idempotencyKey: "LOGIN-MD-0001",
      },
      chairman,
    );
    const demoted = await st.saveStaffLogin(
      {
        employeeId: "EMP-000",
        username: "md.admin",
        role: "hr_admin",
        loginActive: true,
        password: "",
        idempotencyKey: "LOGIN-MD-0002",
      },
      chairman,
    );
    expect(disabled.ok).toBe(false);
    expect(demoted.ok).toBe(false);
  });

  it("a password is at least 8 characters, and a new login needs one", async () => {
    const short = await st.saveStaffLogin(
      {
        employeeId: "EMP-106",
        username: "accounts.1",
        role: "accountant",
        loginActive: true,
        password: "short",
        idempotencyKey: "LOGIN-SHORT-0001",
      },
      chairman,
    );
    const none = await st.saveStaffLogin(
      {
        employeeId: "EMP-106",
        username: "accounts.1",
        role: "accountant",
        loginActive: true,
        password: "",
        idempotencyKey: "LOGIN-NONE-0001",
      },
      chairman,
    );
    expect(short.ok).toBe(false);
    expect(none.ok).toBe(false);
  });

  it("a staff member without module.settings cannot write settings", async () => {
    const r = await st.saveSchool(
      {
        name: "New Branch",
        type: "",
        phone: "",
        email: "",
        address: "",
        active: true,
        idempotencyKey: "SCH-OUTSIDER-0001",
      },
      outsider,
    );
    expect(r.ok).toBe(false);
  });

  it("a second active session is refused by the database; an overlapping session is refused", async () => {
    const first = await st.saveSession(
      {
        startsOn: "2026-04-01",
        endsOn: "2027-03-31",
        active: true,
        idempotencyKey: "SES-FIRST-0001",
      },
      chairman,
    );
    expect(first.ok).toBe(true);
    const overlap = await st.saveSession(
      {
        startsOn: "2026-10-01",
        endsOn: "2027-09-30",
        active: false,
        idempotencyKey: "SES-OVERLAP-0001",
      },
      chairman,
    );
    expect(overlap.ok).toBe(false);
    await expect(
      pg.query(
        `INSERT INTO st_sessions (id, name, starts_on, ends_on, active) VALUES ('SES-RAW', '2040-2041', '2040-04-01', '2041-03-31', true)`,
      ),
    ).rejects.toThrow();
    const next = await st.saveSession(
      {
        startsOn: "2027-04-01",
        endsOn: "2028-03-31",
        active: true,
        idempotencyKey: "SES-NEXT-0001",
      },
      chairman,
    );
    expect(next.ok).toBe(true);
    expect(await sessionCount(`SELECT count(*)::int AS n FROM st_sessions WHERE active`)).toBe(1);
  });

  it("settings writes are idempotent: a replay returns the same row, another payload is refused", async () => {
    const first = await st.saveSchool(
      {
        name: "ROOH International School",
        type: "School",
        phone: "",
        email: "",
        address: "Uttara",
        active: true,
        idempotencyKey: "SCH-KEY-0000001",
      },
      chairman,
    );
    const replay = await st.saveSchool(
      {
        name: "ROOH International School",
        type: "School",
        phone: "",
        email: "",
        address: "Uttara",
        active: true,
        idempotencyKey: "SCH-KEY-0000001",
      },
      chairman,
    );
    expect(replay.ok).toBe(true);
    expect(idOf(replay)).toBe(idOf(first));
    expect(replayedOf(replay)).toBe(true);
    const mismatch = await st.saveSchool(
      {
        name: "Another School",
        type: "School",
        phone: "",
        email: "",
        address: "",
        active: true,
        idempotencyKey: "SCH-KEY-0000001",
      },
      chairman,
    );
    expect(mismatch.ok).toBe(false);
  });

  it("attendance periods: unique name per session and end after start", async () => {
    const ok = await st.savePeriod(
      {
        name: "Period 1",
        startTime: "08:00",
        endTime: "08:45",
        sessionName: "2027-2028",
        idempotencyKey: "PER-OK-0000001",
      },
      chairman,
    );
    expect(ok.ok).toBe(true);
    const dup = await st.savePeriod(
      {
        name: "period 1",
        startTime: "09:00",
        endTime: "09:45",
        sessionName: "2027-2028",
        idempotencyKey: "PER-DUP-0000001",
      },
      chairman,
    );
    expect(dup.ok).toBe(false);
    const backwards = await st.savePeriod(
      {
        name: "Period 2",
        startTime: "10:00",
        endTime: "09:00",
        sessionName: "2027-2028",
        idempotencyKey: "PER-BACK-0000001",
      },
      chairman,
    );
    expect(backwards.ok).toBe(false);
  });

  it("ID prefixes: one per type and session (saving again updates it); the format is checked", async () => {
    const first = await st.savePrefix(
      {
        type: "Student",
        prefix: "ROH",
        sessionName: "2027-2028",
        idempotencyKey: "PFX-FIRST-0001",
      },
      chairman,
    );
    expect(first.ok).toBe(true);
    const again = await st.savePrefix(
      { type: "Student", prefix: "rh", sessionName: "2027-2028", idempotencyKey: "PFX-AGAIN-0001" },
      chairman,
    );
    expect(again.ok).toBe(true);
    expect(idOf(again)).toBe(idOf(first));
    expect(
      await sessionCount(`SELECT count(*)::int AS n FROM st_id_prefixes WHERE type='Student'`),
    ).toBe(1);
    const bad = await st.savePrefix(
      { type: "Student", prefix: "a", sessionName: "2027-2028", idempotencyKey: "PFX-BAD-0000001" },
      chairman,
    );
    expect(bad.ok).toBe(false);
  });

  it("nobody decides a warning about themselves; one about the Principal goes to the Chairman", async () => {
    const warn = (staffId: string, key: string) =>
      wf.createRequest(
        {
          type: "warning",
          payload: { staffId, details: "Missed the duty", severity: "minor" },
          idempotencyKey: key,
        },
        sectionHead,
      );
    const about = idOf(await warn("EMP-103", "warn-principal-1"));
    expect((await requestRow(about)).approver_role).toBe("CHAIRMAN");
    const decide = (id: string, by: StaffIdentity) =>
      wf.decideRequest({ id, decision: "rejected", comment: "No" }, by);
    expect((await decide(about, principal)).ok).toBe(false);
    // Even when the subject holds the approver's post.
    await pg.query(`UPDATE wf_requests SET approver_role='PRINCIPAL' WHERE id='${about}'`);
    expect(await decide(about, principal)).toEqual({
      ok: false,
      message: "You cannot decide a request about yourself",
    });
    expect((await requestRow(about)).approval_status).toBe("pending");
  });

  it("the reporter of a safety concern never receives the investigation notes", async () => {
    const id = idOf(
      await wf.createRequest(
        {
          type: "incident",
          payload: { details: "Seen at the gate" },
          idempotencyKey: "safety-notes-1",
        },
        teacher,
      ),
    );
    const note = "Interviewed the child; family suspected";
    expect(
      (await wf.updateSafetyCase({ id, action: note, close: false, idempotencyKey: "sn-1" }, dsl))
        .ok,
    ).toBe(true);
    const mine = await wf.readRequest(id, teacher);
    expect(mine.ok && mine.request.payload).toEqual({});
    const theirs = await wf.readRequest(id, dsl);
    expect(theirs.ok && JSON.stringify(theirs.request.payload)).toContain(note);
  });

  it("another person's submitted task reaches only its reviewer and the overseers", async () => {
    await pg.query(`INSERT INTO wf_tasks (id, title, expected, role, assignee_id, due_on, task_status,
        reviewer_role, note, source, created_by)
      VALUES ('TK-VIS', 'Cash', 'Count', 'ACCOUNTS_OFFICER', 'EMP-106', '2000-01-03', 'submitted',
        'PRINCIPAL', 'Bank short by 500', 'template', 'EMP-104')`);
    const sees = async (viewer: StaffIdentity) =>
      (await reads.loadWorkflow(viewer))!.tasks.some((t) => t.id === "TK-VIS");
    expect(await sees(outsider)).toBe(false);
    expect(await sees(teacher)).toBe(false);
    expect(await sees(sectionHead)).toBe(false);
    expect(await sees(principal)).toBe(true);
    expect(await sees(chairman)).toBe(true);
    // A vacant reviewer post rolls up to the line manager of the task's role.
    await pg.query(`UPDATE wf_tasks SET role='CLASS_TEACHER', reviewer_role='HEAD_OF_HIFZ'
      WHERE id='TK-VIS'`);
    expect(await sees(sectionHead)).toBe(true);
    expect(await sees(outsider)).toBe(false);
  });

  it("a long backlog of old tasks never pushes out the viewer's own task for today", async () => {
    await pg.query(`INSERT INTO wf_tasks (id, title, expected, role, assignee_id, due_on, task_status,
        reviewer_role, source, created_by)
      SELECT 'TK-OLD-' || n, 'Old', 'Old', 'ADMIN_OFFICER', 'EMP-108', '2000-01-04', 'submitted',
        'PRINCIPAL', 'template', 'EMP-104' FROM generate_series(1, 2001) n`);
    await pg.query(`INSERT INTO wf_tasks (id, title, expected, role, assignee_id, due_on, source,
        created_by)
      VALUES ('TK-MINE', 'Today', 'Today', 'PRINCIPAL', 'EMP-103', '2099-01-01', 'template',
        'EMP-104')`);
    const data = (await reads.loadWorkflow(principal))!;
    // The whole backlog waits for this viewer's review, so none of it is cut either.
    expect(data.tasksTruncated).toBe(false);
    expect(data.tasks.filter((t) => t.id.startsWith("TK-OLD-"))).toHaveLength(2001);
    expect(data.tasks.some((t) => t.id === "TK-MINE")).toBe(true);
    // Names and departments come with the data, from the server's staff records.
    expect(data.people.find((p) => p.id === "EMP-101")).toMatchObject({ name: "Subject Teacher" });
    const few = (await reads.loadWorkflow(outsider))!;
    expect(few.tasksTruncated).toBe(false);
    expect(few.people.some((p) => p.id === "EMP-106")).toBe(false);
  });

  it("a fee discount request is hidden from HR and other staff, old rows included", async () => {
    const hr = who("EMP-107", "Outsider", "hr_admin");
    await pg.query(`INSERT INTO students (student_id, name) VALUES ('S-77', 'Test Student')`);
    const made = await wf.createRequest(
      {
        type: "discount",
        payload: { studentId: "S-77", percent: "40" },
        idempotencyKey: "disc-private-1",
      },
      teacher,
    );
    const id = idOf(made);
    expect((await requestRow(id)).confidentiality).toBe("restricted_finance");
    const seenBy = async (viewer: StaffIdentity) =>
      (await reads.listRequests(viewer)).some((r) => r.id === id);
    expect(await seenBy(hr)).toBe(false);
    expect(await wf.readRequest(id, hr)).toEqual({ ok: false, message: "Not found" });
    expect(await seenBy(teacher)).toBe(true);
    expect(await seenBy(chairman)).toBe(true);

    await pg.query(`UPDATE wf_requests SET confidentiality='normal' WHERE id='${id}'`);
    await pg.exec(readFileSync(join(DRIZZLE_DIR, "0044_discount_requests_restricted.sql"), "utf8"));
    expect(await seenBy(hr)).toBe(false);
  });
});
