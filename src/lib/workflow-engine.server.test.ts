import { describe, it, expect, beforeAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { addDays, today } from "./dates";

// The workflow engine on an in-memory PostgreSQL with every committed migration, starting from a
// school that has no posts yet. The tests run in order and build on each other. PGlite has one
// connection, so repeat calls prove replay and uniqueness, not lock contention.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const who = (employeeId: string, role: string): StaffIdentity => ({
  employeeId,
  name: employeeId,
  role,
});
const owner = who("EMP-000", "super_admin");
const chairman = who("EMP-104", "teacher");
const principal = who("EMP-103", "hr_admin");
const teacher = who("EMP-101", "teacher");
const cover = who("EMP-102", "teacher");
const accounts = who("EMP-106", "accountant");
const plain = who("EMP-107", "staff");
const dsl = who("EMP-108", "staff");

let wf: typeof import("./workflow.server");
let daily: typeof import("./workflow-daily.server");
let reads: typeof import("./workflow-reads.server");

const q = async <T>(sql: string) => (await pg.query<T>(sql)).rows;
const count = async (from: string) =>
  Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM ${from}`))[0]?.n);
const idOf = (r: { ok: boolean; id?: string }) => r.id ?? "";
const day = today();
const START = "2000-01-01";
const key = (() => {
  let n = 0;
  return () => `engine-key-${++n}`;
})();
const assign = (empId: string, role: string, by: StaffIdentity, extra: object = {}) =>
  wf.assignRole({ empId, role, startsOn: START, idempotencyKey: key(), ...extra }, by);
const taskOf = async (templateId: string) =>
  (
    await q<{ id: string; assignee_id: string; task_status: string; source: string }>(
      `SELECT id, assignee_id, task_status, source FROM wf_tasks WHERE template_id='${templateId}' AND due_on='${day}'`,
    )
  )[0];

describe("workflow engine on the server", () => {
  beforeAll(async () => {
    const dir = join(process.cwd(), "drizzle");
    for (const f of readdirSync(dir)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort())
      await pg.exec(
        readFileSync(join(dir, f), "utf8").split("--> statement-breakpoint").join("\n"),
      );
    await pg.query(`INSERT INTO employees (employee_id, name, role, login_active) VALUES
      ('EMP-000', 'Owner', 'super_admin', true), ('EMP-101', 'Teacher', 'teacher', true),
      ('EMP-102', 'Cover', 'teacher', true), ('EMP-103', 'Principal', 'hr_admin', true),
      ('EMP-104', 'Chairman', 'teacher', true), ('EMP-106', 'Accounts', 'accountant', true),
      ('EMP-107', 'Plain', 'staff', true), ('EMP-108', 'DSL', 'staff', true)`);
    await pg.query(`INSERT INTO students (student_id, name) VALUES ('S-1', 'Test Student')`);
    wf = await import("./workflow.server");
    daily = await import("./workflow-daily.server");
    reads = await import("./workflow-reads.server");
  });

  it("only the owner login can fill the Chairman and Principal posts of an empty school", async () => {
    expect((await assign("EMP-104", "CHAIRMAN", plain)).ok).toBe(false);
    expect((await assign("EMP-101", "CLASS_TEACHER", owner)).ok).toBe(false);
    expect((await assign("EMP-104", "CHAIRMAN", owner)).ok).toBe(true);
    expect((await assign("EMP-103", "PRINCIPAL", owner)).ok).toBe(true);
    expect((await assign("EMP-101", "CLASS_TEACHER", principal)).ok).toBe(true);
    expect((await assign("EMP-108", "ADMIN_OFFICER", chairman, { dsl: true })).ok).toBe(true);
    expect((await assign("EMP-106", "ACCOUNTS_OFFICER", chairman)).ok).toBe(true);
  });

  it("a post has one permanent holder over any date range; acting cover is extra", async () => {
    const dated = await assign("EMP-102", "CLASS_TEACHER", principal, { endsOn: "2099-12-31" });
    expect(dated).toEqual({
      ok: false,
      message: "This role already has a holder; end the current assignment first",
    });
    expect((await assign("EMP-102", "CLASS_TEACHER", principal, { acting: true })).ok).toBe(true);
  });

  it("a repeated assignment with the same key is recorded once", async () => {
    const input = {
      empId: "EMP-107",
      role: "HIFZ_TEACHER",
      startsOn: START,
      idempotencyKey: "engine-same-key",
    };
    const first = await wf.assignRole(input, principal);
    const again = await wf.assignRole(input, principal);
    expect(again).toEqual({ ok: true, id: idOf(first), replayed: true });
    expect(await count("wf_assignments WHERE role='HIFZ_TEACHER'")).toBe(1);
  });

  it("today's tasks are generated once per template, for the permanent holder", async () => {
    const first = await daily.syncDailyTasks(plain);
    // TT-1, TT-2 (class teacher), TT-3, TT-4, TT-5: every post they name is filled.
    expect(first).toEqual({ ok: true, created: 5, completed: 0 });
    expect(await daily.syncDailyTasks(teacher)).toEqual({ ok: true, created: 0, completed: 0 });
    expect(await count("wf_tasks")).toBe(5);
    expect((await taskOf("TT-1"))?.assignee_id).toBe("EMP-101");
  });

  it("a second manual assignment of the same template and date is refused", async () => {
    const r = await wf.createTaskFromTemplate(
      { templateId: "TT-1", assigneeId: "EMP-101", dueOn: day },
      principal,
    );
    expect(r).toEqual({ ok: false, message: "This task is already assigned for that date" });
  });

  it("attendance and diary records submit their tasks, and never approve them", async () => {
    await pg.query(
      `INSERT INTO attendance (student_id, day, status) VALUES ('S-1', '${day}', 'present')`,
    );
    await pg.query(
      `INSERT INTO academic_diary (id, class_name, section, entry_date, term, subject, note, added_by)
       VALUES ('D-1', 'One', 'A', '${day}', 'Mid Term', 'Math', 'Read page 4', 'EMP-101')`,
    );
    expect(await daily.syncDailyTasks(teacher)).toEqual({ ok: true, created: 0, completed: 2 });
    const diary = await taskOf("TT-2");
    expect(diary).toMatchObject({ task_status: "submitted", source: "auto" });
    expect(
      (
        await q<{ approval_status: string; approval_by_id: string | null }>(
          `SELECT approval_status, approval_by_id FROM wf_tasks WHERE id='${diary!.id}'`,
        )
      )[0],
    ).toEqual({ approval_status: "pending", approval_by_id: null });
    // A returned task stays returned although the diary note is still there.
    const head = await assign("EMP-102", "SECTION_HEAD", principal);
    expect(head.ok).toBe(true);
    await wf.reviewTask({ id: diary!.id, result: "returned", comment: "Add homework" }, cover);
    expect(await daily.syncDailyTasks(teacher)).toEqual({ ok: true, created: 0, completed: 0 });
    expect((await taskOf("TT-2"))?.task_status).toBe("returned");
  });

  it("ending a post moves its open tasks to the acting holder", async () => {
    const [a] = await q<{ id: string }>(
      `SELECT id FROM wf_assignments WHERE role='CLASS_TEACHER' AND acting=false`,
    );
    const end = await wf.endAssignment({ id: a!.id, endsOn: addDays(day, -1) }, principal);
    expect(end.ok).toBe(true);
    expect(await taskOf("TT-2")).toMatchObject({ assignee_id: "EMP-102" });
    // Submitted work stays with the person who did it.
    expect(await taskOf("TT-1")).toMatchObject({ assignee_id: "EMP-101" });
  });

  it("a discount needs a real student and is hidden from HR and other staff before the limit", async () => {
    const bad = await wf.createRequest(
      { type: "discount", payload: { studentId: "S-9", percent: "10" }, idempotencyKey: key() },
      teacher,
    );
    expect(bad).toEqual({ ok: false, message: "Student ID not found" });
    await wf.createRequest(
      {
        type: "purchase",
        payload: { item: "Chalk", amount: "100" },
        idempotencyKey: key(),
      },
      plain,
    );
    const discount = idOf(
      await wf.createRequest(
        { type: "discount", payload: { studentId: "S-1", percent: "30" }, idempotencyKey: key() },
        teacher,
      ),
    );
    // The newest request is restricted: a limit of 1 must still return the older visible one.
    const forPlain = await reads.listRequests(principal, 1);
    expect(forPlain.map((r) => r.type)).toEqual(["purchase"]);
    for (const viewer of [teacher, chairman, accounts])
      expect((await reads.listRequests(viewer)).some((r) => r.id === discount)).toBe(true);
    const seen = await reads.loadWorkflow(plain);
    expect(seen!.requests.some((r) => r.id === discount)).toBe(false);
    const audit = await reads.listAudit(principal);
    expect(audit!.some((a) => a.entityId === discount)).toBe(false);
    expect((await reads.listAudit(chairman))!.some((a) => a.entityId === discount)).toBe(true);
    expect(await reads.listAudit(plain)).toBeNull();
  });

  it("a concern is closed only by the DSL or Chairman, and its opening is logged", async () => {
    const id = idOf(
      await wf.createRequest(
        {
          type: "incident",
          payload: { details: "Seen in the yard", accusedId: "emp-103" },
          idempotencyKey: key(),
        },
        teacher,
      ),
    );
    // About the Principal: the review goes to the Chairman, and the Principal is not alerted.
    expect(
      (
        await q<{ assignee_id: string }>(
          `SELECT assignee_id FROM wf_tasks WHERE request_id='${id}'`,
        )
      ).map((r) => r.assignee_id),
    ).toEqual(["EMP-104"]);
    expect(await reads.urgentAlerts(principal)).toEqual([]);
    expect(await reads.urgentAlerts(chairman)).toEqual([
      { id, text: "Child-safety concern reported" },
    ]);
    expect(await reads.markAlertsHeard([id], plain)).toBe(0);
    expect(await reads.markAlertsHeard([id], chairman)).toBe(1);
    expect(await reads.urgentAlerts(chairman)).toEqual([]);

    expect(
      (await reads.loadWorkflow(chairman))!.requests.find((r) => r.id === id)?.payload,
    ).toEqual({});
    expect(await reads.listSafetyCases(plain)).toBeNull();
    expect(await reads.listSafetyCases(principal)).toBeNull();
    const cases = await reads.listSafetyCases(dsl);
    expect(cases!.map((c) => c.payload["details"])).toEqual(["Seen in the yard"]);
    expect(
      await count(
        `wf_audit WHERE entity_id='${id}' AND field='opened_restricted' AND by_id='EMP-108'`,
      ),
    ).toBe(1);

    const update = { id, action: "Spoke with the reporter", close: true, idempotencyKey: "case-1" };
    expect((await wf.updateSafetyCase(update, principal)).ok).toBe(false);
    expect((await wf.updateSafetyCase({ ...update, action: "ok" }, dsl)).ok).toBe(false);
    expect((await wf.updateSafetyCase(update, dsl)).ok).toBe(true);
    expect(await wf.updateSafetyCase(update, dsl)).toMatchObject({ ok: true, replayed: true });
    expect((await wf.updateSafetyCase({ ...update, idempotencyKey: "case-2" }, dsl)).ok).toBe(
      false,
    );
  });

  it("refuses a Chairman's warning about the Principal while no second Chairman can decide it", async () => {
    const warn = (idempotencyKey: string) =>
      wf.createRequest(
        { type: "warning", payload: { staffId: "emp-103", details: "Late" }, idempotencyKey },
        chairman,
      );
    const before = await count("wf_requests WHERE type='warning'");
    expect(await warn("warn-principal-1")).toEqual({
      ok: false,
      message:
        "No second approver is set up for a warning the Chairman raises about the Principal, so it cannot be decided",
    });
    expect(await count("wf_requests WHERE type='warning'")).toBe(before);

    // With an acting Chairman there is someone to decide it.
    const acting = await assign("EMP-107", "CHAIRMAN", chairman, { acting: true });
    expect(acting.ok).toBe(true);
    const id = idOf(await warn("warn-principal-2"));
    expect(await wf.decideRequest({ id, decision: "approved", comment: "" }, plain)).toMatchObject({
      ok: true,
    });
    expect(
      (await wf.endAssignment({ id: idOf(acting), endsOn: addDays(day, -1) }, chairman)).ok,
    ).toBe(true);
  });

  it("never cuts the viewer's review queue, however many newer tasks the school has", async () => {
    // Older than everything else: one for the Principal's role, one for a vacant post that rolls up.
    await pg.query(`INSERT INTO wf_tasks
      (id, title, role, assignee_id, due_on, task_status, reviewer_role, created_by) VALUES
      ('TK-mine', 'Old report', 'CLASS_TEACHER', 'EMP-101', '2001-01-01', 'submitted', 'PRINCIPAL', 'EMP-000'),
      ('TK-cover', 'Old log', 'ADMIN_OFFICER', 'EMP-108', '2001-01-01', 'submitted', 'HEAD_OF_HIFZ', 'EMP-000'),
      ('TK-notmine', 'Old other', 'CLASS_TEACHER', 'EMP-101', '2001-01-01', 'submitted', 'CHAIRMAN', 'EMP-000')`);
    await pg.query(`INSERT INTO wf_tasks (id, title, role, assignee_id, due_on, created_by)
      SELECT 'TK-bulk-' || n, 'Bulk', 'CLASS_TEACHER', 'EMP-101', '${day}', 'EMP-000'
      FROM generate_series(1, 2000) AS n`);
    const seen = (await reads.loadWorkflow(principal))!;
    expect(seen.tasksTruncated).toBe(true);
    const ids = seen.tasks.map((t) => t.id);
    expect(ids).toEqual(expect.arrayContaining(["TK-mine", "TK-cover"]));
    expect(ids).not.toContain("TK-notmine");
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("the workflow audit cannot be edited or deleted", async () => {
    await expect(pg.query("UPDATE wf_audit SET new_value='x'")).rejects.toThrow(/append-only/);
    await expect(pg.query("DELETE FROM wf_audit")).rejects.toThrow(/append-only/);
  });
});
