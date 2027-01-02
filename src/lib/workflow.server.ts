// Server-only: workflow (Batch 4): roles and assignments, JD task templates, tasks, requests and the
// append-only audit trail. Every write runs in one transaction and locks the rows it changes. Keyed
// writes (requests, task submits with evidence) store a payload fingerprint: a retry returns the first
// result, and the same key with a different payload is refused. Nothing is approved automatically; the
// approver must hold the role and must not be the requester or the assignee (also a DB CHECK).
// Restricted records are filtered here, not in the browser. Callers must already be signed in
// (workflow.functions.ts).
import { and, desc, eq, gte, isNull, lte, or, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  auditLog,
  employees,
  wfAssignments,
  wfAudit,
  wfEvidence,
  wfRequests,
  wfTasks,
  wfTemplates,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { addDays, today } from "./dates";
import { fingerprintOf } from "./ops.server";
import {
  approverFor,
  canSeeRequest,
  EVIDENCE_TYPES,
  FINANCE_APP_ROLES,
  managerRoleOf,
  REQUEST_TYPES,
  submitProblem,
  WARNING_LOOKBACK_DAYS,
  WF_ROLE_CODES,
  type RequestType,
  type Viewer,
} from "./workflow-rules";

export type WfResult =
  | { ok: true; id?: string; replayed?: boolean; taskIds?: string[] }
  | { ok: false; message: string };
export type WfRead = { ok: true; request: WfRequestView } | { ok: false; message: string };
export interface WfRequestView {
  id: string;
  type: string;
  title: string;
  payload: Record<string, string>;
  requesterId: string;
  priority: string;
  confidentiality: string;
  approverRole: string | null;
  approvalStatus: string;
  ackToRole: string | null;
  ackStatus: string;
  createdAt: string;
}

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["db"]["transaction"]>[0]>[0];
type NewTask = Omit<typeof wfTasks.$inferInsert, "id" | "createdBy" | "requestId" | "source">;
const fail = (message: string): WfResult => ({ ok: false, message });
const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const CLOSED_TASK: readonly string[] = ["submitted", "verified", "cancelled"];

/** Serialises every write that carries the same key or touches the same row. */
async function lockKey(tx: Tx, scope: string, key: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`wf:${scope}:${key}`}))`);
}

/** Same payload returns the first result; a different payload under the same key is refused. */
function replayOf(
  existing: { id: string; fingerprint: string } | undefined,
  fingerprint: string,
): WfResult | null {
  if (!existing) return null;
  if (existing.fingerprint !== fingerprint)
    return fail("This request key was already used for a different entry");
  return { ok: true, id: existing.id, replayed: true };
}

/** The signed-in employee must still have an active login. Returns their Employee ID or null. */
async function actorOf(tx: Tx, identity: StaffIdentity): Promise<string | null> {
  const [row] = await tx
    .select({ loginActive: employees.loginActive })
    .from(employees)
    .where(eq(employees.employeeId, identity.employeeId));
  return row?.loginActive ? identity.employeeId : null;
}

const activeOn = (day: string) =>
  and(
    lte(wfAssignments.startsOn, day),
    or(isNull(wfAssignments.endsOn), gte(wfAssignments.endsOn, day)),
  );

interface Snapshot {
  viewer: Viewer;
  holders: Set<string>;
  holderOf(role: string): string | undefined;
}

/** Who holds which workflow role today. Vacant roles roll up through managerRoleOf. */
async function snapshot(tx: Tx, empId: string, day = today()): Promise<Snapshot> {
  const rows = await tx
    .select({
      employeeId: wfAssignments.employeeId,
      role: wfAssignments.role,
      dsl: wfAssignments.dsl,
    })
    .from(wfAssignments)
    .where(activeOn(day));
  const mine = rows.filter((r) => r.employeeId === empId);
  const [emp] = await tx
    .select({ role: employees.role })
    .from(employees)
    .where(eq(employees.employeeId, empId));
  return {
    viewer: {
      empId,
      roles: mine.map((r) => r.role),
      dsl: mine.some((r) => r.dsl),
      finance: (FINANCE_APP_ROLES as readonly string[]).includes(emp?.role ?? ""),
    },
    holders: new Set(rows.map((r) => r.role)),
    holderOf: (role) => rows.find((r) => r.role === role)?.employeeId,
  };
}

/** One audit row per changed field, plus one audit_log row for the action. */
async function fieldLog(
  tx: Tx,
  byId: string,
  entityId: string,
  entity: string,
  changes: { field: string; oldValue?: string; newValue?: string; reason?: string | undefined }[],
) {
  if (changes.length === 0) return;
  await tx.insert(wfAudit).values(
    changes.map((c) => ({
      entity,
      entityId,
      field: c.field,
      oldValue: c.oldValue ?? "",
      newValue: c.newValue ?? "",
      byId,
      reason: c.reason ?? null,
    })),
  );
}

async function auditLine(
  tx: Tx,
  actorId: string,
  action: string,
  entityId: string,
  details: Record<string, unknown>,
) {
  await tx.insert(auditLog).values({ actorId, action, entity: "workflow", entityId, details });
}

async function requestRow(tx: Tx, id: string) {
  const [row] = await tx.select().from(wfRequests).where(eq(wfRequests.id, id)).for("update");
  return row;
}

function viewOf(r: typeof wfRequests.$inferSelect): WfRequestView {
  return {
    id: r.id,
    type: r.type,
    title: r.title,
    payload: r.payload as Record<string, string>,
    requesterId: r.requesterId,
    priority: r.priority,
    confidentiality: r.confidentiality,
    approverRole: r.approverRole,
    approvalStatus: r.approvalStatus,
    ackToRole: r.ackToRole,
    ackStatus: r.ackStatus,
    createdAt: r.createdAt.toISOString(),
  };
}

// ---------- requests ----------

export interface RequestInput {
  type: RequestType;
  payload: Record<string, string>;
  idempotencyKey: string;
}

/** Raises a request and the tasks it creates. Approval starts as Pending and is never automatic. */
export async function createRequest(
  input: RequestInput,
  identity: StaffIdentity,
): Promise<WfResult> {
  if (!(REQUEST_TYPES as readonly string[]).includes(input.type))
    return fail("Unknown request type");
  const payload = Object.fromEntries(Object.entries(input.payload).map(([k, v]) => [k, v.trim()]));
  const fingerprint = fingerprintOf({ type: input.type, payload });
  const { db } = getDb();
  return db.transaction(async (tx) => {
    await lockKey(tx, "request", input.idempotencyKey);
    const [existing] = await tx
      .select({ id: wfRequests.id, fingerprint: wfRequests.fingerprint })
      .from(wfRequests)
      .where(eq(wfRequests.idempotencyKey, input.idempotencyKey));
    const replay = replayOf(existing, fingerprint);
    if (replay) return replay;

    const empId = await actorOf(tx, identity);
    if (!empId) return fail("You cannot do this");
    const snap = await snapshot(tx, empId);
    // A requester with no workflow role routes to the Principal (managerRoleOf returns null).
    const requesterRole = snap.viewer.roles[0] ?? "";
    const id = newId("RQ");
    const day = today();
    const taskRows: NewTask[] = [];
    let row: Omit<
      typeof wfRequests.$inferInsert,
      "id" | "requesterId" | "fingerprint" | "idempotencyKey" | "payload"
    >;

    if (input.type === "purchase" || input.type === "leave" || input.type === "discount") {
      const decided = approverFor(input.type, payload, requesterRole, snap.holders, 0);
      if ("problem" in decided) return fail(decided.problem);
      const title =
        input.type === "purchase"
          ? `Purchase: ${payload["item"]}${payload["qty"] ? ` (${payload["qty"]})` : ""}`
          : input.type === "leave"
            ? `Leave: ${payload["days"]} day${Number(payload["days"]) > 1 ? "s" : ""} from ${payload["from"]}`
            : `Fee discount ${payload["percent"]}% · ${payload["studentId"]}`;
      row = {
        type: input.type,
        title,
        // A discount names a student's fee concession, which HR and other staff may not see.
        confidentiality: input.type === "discount" ? "restricted_finance" : "normal",
        priority: "routine",
        approverRole: decided.approverRole,
        approvalStatus: "pending",
      };
    } else if (input.type === "warning") {
      const staffId = (payload["staffId"] ?? "").toUpperCase();
      if (!staffId || !payload["details"]) return fail("Enter staff ID and what happened");
      const [staff] = await tx
        .select({ id: employees.employeeId })
        .from(employees)
        .where(eq(employees.employeeId, staffId));
      if (!staff) return fail("Staff ID not found");
      const [priorRow] = await tx
        .select({ prior: sql<number>`count(*)::int` })
        .from(wfRequests)
        .where(
          and(
            eq(wfRequests.type, "warning"),
            eq(wfRequests.approvalStatus, "approved"),
            sql`${wfRequests.payload}->>'staffId' = ${staffId}`,
            sql`${wfRequests.createdAt} >= now() - (${WARNING_LOOKBACK_DAYS} || ' days')::interval`,
          ),
        );
      const prior = priorRow?.prior ?? 0;
      const decided = approverFor(
        input.type,
        { ...payload, staffId },
        requesterRole,
        snap.holders,
        prior,
      );
      if ("problem" in decided) return fail(decided.problem);
      const zeroTolerance = payload["severity"] === "zero_tolerance";
      payload["staffId"] = staffId;
      payload["priorWarnings"] = String(prior);
      row = {
        type: input.type,
        title: `${zeroTolerance ? "Zero-tolerance" : prior ? "Final" : "First"} warning · ${staffId}`,
        confidentiality: "restricted_hr",
        priority: zeroTolerance ? "urgent" : "important",
        approverRole: decided.approverRole,
        approvalStatus: "pending",
      };
      if (zeroTolerance) {
        taskRows.push({
          title: "Record suspension (zero-tolerance)",
          expected: "Record suspension (zero-tolerance)",
          role: "PRINCIPAL",
          assigneeId: snap.holderOf("PRINCIPAL") ?? empId,
          dueOn: day,
          priority: "urgent",
          confidentiality: "restricted_hr",
          evidenceType: "note",
          evidenceRequired: true,
          ackStatus: "pending",
        });
        taskRows.push({
          title: "Reply to show-cause notice",
          expected: "Reply to show-cause notice",
          role: "PRINCIPAL",
          assigneeId: staffId,
          dueOn: addDays(day, 3),
          priority: "urgent",
          confidentiality: "restricted_hr",
          evidenceType: "note",
          evidenceRequired: true,
          ackStatus: "pending",
        });
      }
    } else if (input.type === "absence") {
      const date = payload["date"] ?? "";
      if (!DAY_RE.test(date)) return fail("Choose the date");
      row = {
        type: input.type,
        title: `Teacher absence on ${date}`,
        confidentiality: "normal",
        priority: "important",
        closed: false,
      };
      const role = managerRoleOf(requesterRole, snap.holders) ?? "PRINCIPAL";
      taskRows.push({
        title: `Arrange substitute for ${date}${payload["periods"] ? ` (periods ${payload["periods"]})` : ""}`,
        expected: `Arrange substitute for ${date}`,
        role,
        assigneeId: snap.holderOf(role) ?? snap.holderOf("PRINCIPAL") ?? empId,
        dueOn: date < day ? day : date,
        priority: "important",
        confidentiality: "normal",
        evidenceType: "note",
        evidenceRequired: true,
        ackStatus: "pending",
      });
    } else if (input.type === "complaint") {
      if (!payload["details"]) return fail("Describe the complaint");
      row = {
        type: input.type,
        title: `Parent complaint: ${payload["details"].slice(0, 50)}`,
        confidentiality: "normal",
        priority: "important",
        closed: false,
      };
      taskRows.push({
        title: "Resolve complaint and inform the parent",
        expected: "Resolve complaint and inform the parent",
        role: "PARENT_SERVICE_LEAD",
        assigneeId: snap.holderOf("PARENT_SERVICE_LEAD") ?? snap.holderOf("PRINCIPAL") ?? empId,
        dueOn: day,
        priority: "important",
        confidentiality: "normal",
        evidenceType: "note",
        evidenceRequired: true,
        ackStatus: "pending",
      });
    } else {
      // incident: child-safety concern. Restricted; the accused never sees it; the Chairman acknowledges.
      if (!payload["details"]) return fail("Describe the concern");
      const accused = (payload["accusedId"] ?? "").toUpperCase();
      const [accusedDsl] = accused
        ? await tx
            .select({ id: wfAssignments.id })
            .from(wfAssignments)
            .where(
              and(
                eq(wfAssignments.employeeId, accused),
                eq(wfAssignments.dsl, true),
                activeOn(day),
              ),
            )
        : [];
      const role = accusedDsl ? "CHAIRMAN" : "PRINCIPAL";
      row = {
        type: input.type,
        title: "Child-safety concern",
        confidentiality: "restricted_safety",
        priority: "urgent",
        ackToRole: "CHAIRMAN",
        ackStatus: "pending",
        closed: false,
      };
      taskRows.push({
        title: "DSL review of safety concern",
        expected: "DSL review of safety concern",
        role,
        assigneeId: snap.holderOf(role) ?? empId,
        dueOn: day,
        priority: "urgent",
        confidentiality: "restricted_safety",
        evidenceType: "note",
        evidenceRequired: true,
        ackStatus: "pending",
      });
    }

    await tx.insert(wfRequests).values({
      ...row,
      id,
      requesterId: empId,
      payload,
      fingerprint,
      idempotencyKey: input.idempotencyKey,
    });
    const taskIds: string[] = [];
    for (const t of taskRows) {
      const taskId = newId("TK");
      taskIds.push(taskId);
      await tx.insert(wfTasks).values({
        ...t,
        id: taskId,
        requestId: id,
        source: "request",
        createdBy: empId,
      });
    }
    await fieldLog(tx, empId, id, "Request", [{ field: "created", newValue: row.title ?? "" }]);
    await auditLine(tx, empId, "workflow.request_created", id, { type: input.type });
    return { ok: true, id, taskIds };
  });
}

/** Approve, reject or return a request. Approver must hold the role, and must not be the requester. */
export async function decideRequest(
  input: { id: string; decision: "approved" | "rejected" | "returned_for_change"; comment: string },
  identity: StaffIdentity,
): Promise<WfResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const empId = await actorOf(tx, identity);
    if (!empId) return fail("You cannot do this");
    const r = await requestRow(tx, input.id);
    if (!r?.approverRole) return fail("Nothing to decide");
    if (r.approvalStatus !== "pending") return fail("Already decided");
    const snap = await snapshot(tx, empId);
    if (!canSeeRequest(viewOf(r), snap.viewer)) return fail("Nothing to decide");
    if (!snap.viewer.roles.includes(r.approverRole)) return fail("You cannot decide this request");
    if (r.requesterId === empId) return fail("You cannot approve your own request");
    if (input.decision !== "approved" && !input.comment.trim()) return fail("Write a reason");
    const comment = input.comment.trim() || null;
    await tx
      .update(wfRequests)
      .set({
        approvalStatus: input.decision,
        approvalById: empId,
        approvalAt: new Date(),
        approvalComment: comment,
        approvedHash: input.decision === "approved" ? fingerprintOf(r.payload) : null,
      })
      .where(eq(wfRequests.id, input.id));
    await fieldLog(tx, empId, input.id, "Request", [
      {
        field: "approval_status",
        oldValue: "pending",
        newValue: input.decision,
        reason: comment ?? undefined,
      },
    ]);
    await auditLine(tx, empId, "workflow.request_decided", input.id, { decision: input.decision });
    return { ok: true, id: input.id };
  });
}

/** Acknowledgement records that someone has seen it. It never changes approval. */
export async function acknowledgeRequest(
  input: { id: string; comment: string },
  identity: StaffIdentity,
): Promise<WfResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const empId = await actorOf(tx, identity);
    if (!empId) return fail("You cannot do this");
    const r = await requestRow(tx, input.id);
    if (!r?.ackToRole) return fail("Nothing to acknowledge");
    const snap = await snapshot(tx, empId);
    if (!canSeeRequest(viewOf(r), snap.viewer)) return fail("Nothing to acknowledge");
    if (!snap.viewer.roles.includes(r.ackToRole)) return fail("Not yours to acknowledge");
    if (r.ackStatus === "acknowledged") return fail("Already acknowledged");
    const comment = input.comment.trim() || null;
    await tx
      .update(wfRequests)
      .set({
        ackStatus: "acknowledged",
        ackSeenAt: r.ackSeenAt ?? new Date(),
        ackAt: new Date(),
        ackById: empId,
        ackComment: comment,
      })
      .where(eq(wfRequests.id, input.id));
    await fieldLog(tx, empId, input.id, "Request", [
      {
        field: "ack_status",
        oldValue: r.ackStatus,
        newValue: "acknowledged",
        reason: comment ?? undefined,
      },
    ]);
    await auditLine(tx, empId, "workflow.request_acknowledged", input.id, {});
    return { ok: true, id: input.id };
  });
}

/** Reads one request if the viewer may see it. Restricted reads are written to the audit trail. */
export async function readRequest(id: string, identity: StaffIdentity): Promise<WfRead> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const empId = await actorOf(tx, identity);
    if (!empId) return { ok: false, message: "Not found" } as const;
    const [r] = await tx.select().from(wfRequests).where(eq(wfRequests.id, id));
    if (!r) return { ok: false, message: "Not found" } as const;
    const snap = await snapshot(tx, empId);
    // A request the viewer may not see reads as "Not found", so its existence is not revealed.
    if (!canSeeRequest(viewOf(r), snap.viewer)) return { ok: false, message: "Not found" } as const;
    if (r.confidentiality !== "normal") {
      await fieldLog(tx, empId, id, "Request", [
        { field: "opened_restricted", newValue: "viewed" },
      ]);
      await auditLine(tx, empId, "workflow.read_restricted", id, {
        confidentiality: r.confidentiality,
      });
    }
    return { ok: true, request: viewOf(r) } as const;
  });
}

/** Requests the viewer may see, newest first. Visibility is applied before the list is returned. */
export async function listRequests(identity: StaffIdentity, limit = 200): Promise<WfRequestView[]> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const empId = await actorOf(tx, identity);
    if (!empId) return [];
    const snap = await snapshot(tx, empId);
    const rows = await tx
      .select()
      .from(wfRequests)
      .orderBy(desc(wfRequests.createdAt))
      .limit(limit);
    return rows.map(viewOf).filter((r) => canSeeRequest(r, snap.viewer));
  });
}

// ---------- tasks ----------

async function taskRow(tx: Tx, id: string) {
  const [row] = await tx.select().from(wfTasks).where(eq(wfTasks.id, id)).for("update");
  return row;
}

/** A task the viewer may act on: its assignee, or anyone who may see its restricted request. */
async function canSeeTask(
  tx: Tx,
  t: typeof wfTasks.$inferSelect,
  viewer: Viewer,
): Promise<boolean> {
  if (t.assigneeId === viewer.empId) return true;
  if (!t.requestId) return t.confidentiality === "normal";
  const [r] = await tx.select().from(wfRequests).where(eq(wfRequests.id, t.requestId));
  return !!r && canSeeRequest(viewOf(r), viewer);
}

export async function startTask(id: string, identity: StaffIdentity): Promise<WfResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const empId = await actorOf(tx, identity);
    if (!empId) return fail("You cannot do this");
    const t = await taskRow(tx, id);
    if (!t) return fail("Task not found");
    if (t.assigneeId !== empId) return fail("Only the assignee can update this task");
    if (!["open", "returned", "blocked"].includes(t.taskStatus))
      return fail("Task cannot be started now");
    await tx
      .update(wfTasks)
      .set({
        taskStatus: "in_progress",
        blockedReason: null,
        blockedTold: null,
        blockedSince: null,
      })
      .where(eq(wfTasks.id, id));
    await fieldLog(tx, empId, id, "Task", [
      { field: "task_status", oldValue: t.taskStatus, newValue: "in_progress" },
    ]);
    return { ok: true, id };
  });
}

export async function blockTask(
  input: { id: string; reason: string; told: string },
  identity: StaffIdentity,
): Promise<WfResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const empId = await actorOf(tx, identity);
    if (!empId) return fail("You cannot do this");
    const t = await taskRow(tx, input.id);
    if (!t) return fail("Task not found");
    if (t.assigneeId !== empId) return fail("Only the assignee can update this task");
    if (CLOSED_TASK.includes(t.taskStatus)) return fail("Task is already closed");
    if (!input.reason.trim() || !input.told.trim())
      return fail("Give the reason and who you informed");
    await tx
      .update(wfTasks)
      .set({
        taskStatus: "blocked",
        blockedReason: input.reason.trim(),
        blockedTold: input.told.trim(),
        blockedSince: new Date(),
      })
      .where(eq(wfTasks.id, input.id));
    await fieldLog(tx, empId, input.id, "Task", [
      {
        field: "task_status",
        oldValue: t.taskStatus,
        newValue: "blocked",
        reason: input.reason.trim(),
      },
    ]);
    return { ok: true, id: input.id };
  });
}

/**
 * Submit with evidence. A task that needs evidence is refused without it. The evidence row carries
 * an idempotency key and a fingerprint, so a retry of the same submit returns the first result.
 */
export async function submitTask(
  input: { id: string; value: string; note: string; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<WfResult> {
  const value = input.value.trim();
  const fingerprint = fingerprintOf({ taskId: input.id, value, note: input.note.trim() });
  const { db } = getDb();
  return db.transaction(async (tx) => {
    await lockKey(tx, "submit", input.idempotencyKey);
    const [existing] = await tx
      .select({ id: wfEvidence.taskId, fingerprint: wfEvidence.fingerprint })
      .from(wfEvidence)
      .where(eq(wfEvidence.idempotencyKey, input.idempotencyKey));
    const replay = replayOf(
      existing ? { id: existing.id, fingerprint: existing.fingerprint } : undefined,
      fingerprint,
    );
    if (replay) return replay;

    const empId = await actorOf(tx, identity);
    if (!empId) return fail("You cannot do this");
    const t = await taskRow(tx, input.id);
    if (!t) return fail("Task not found");
    if (t.assigneeId !== empId) return fail("Only the assignee can update this task");
    if (CLOSED_TASK.includes(t.taskStatus)) return fail("Task is already closed");
    const problem = submitProblem(t, value);
    if (problem) return fail(problem);
    if (t.evidenceType === "none" && value) return fail("This task does not take evidence");
    if (value) {
      await tx.insert(wfEvidence).values({
        id: newId("EV"),
        taskId: input.id,
        type: t.evidenceType,
        value,
        byId: empId,
        fingerprint,
        idempotencyKey: input.idempotencyKey,
      });
    }
    await tx
      .update(wfTasks)
      .set({
        taskStatus: "submitted",
        note: input.note.trim() || t.note,
        approvalStatus: t.reviewerRole ? "pending" : "none",
      })
      .where(eq(wfTasks.id, input.id));
    await fieldLog(tx, empId, input.id, "Task", [
      { field: "task_status", oldValue: t.taskStatus, newValue: "submitted" },
    ]);
    return { ok: true, id: input.id };
  });
}

/** Reviewer accepts or returns a submitted task. The assignee never reviews their own task. */
export async function reviewTask(
  input: { id: string; result: "accepted" | "returned"; comment: string },
  identity: StaffIdentity,
): Promise<WfResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const empId = await actorOf(tx, identity);
    if (!empId) return fail("You cannot do this");
    const t = await taskRow(tx, input.id);
    if (!t || t.taskStatus !== "submitted" || !t.reviewerRole) return fail("Nothing to review");
    const snap = await snapshot(tx, empId);
    if (!(await canSeeTask(tx, t, snap.viewer))) return fail("Nothing to review");
    const mine = snap.viewer.roles.includes(t.reviewerRole);
    const coverFor =
      !snap.holders.has(t.reviewerRole) &&
      snap.viewer.roles.includes(managerRoleOf(t.role, snap.holders) ?? "CHAIRMAN");
    if (!mine && !coverFor) return fail("You are not the reviewer of this task");
    if (t.assigneeId === empId) return fail("You cannot review your own task");
    if (input.result === "returned" && !input.comment.trim())
      return fail("Write a comment before returning");
    const comment = input.comment.trim() || null;
    await tx
      .update(wfTasks)
      .set({
        taskStatus: input.result === "accepted" ? "verified" : "returned",
        approvalStatus: input.result === "accepted" ? "approved" : "returned_for_change",
        approvalById: empId,
        approvalAt: new Date(),
        reviewComment: comment,
      })
      .where(eq(wfTasks.id, input.id));
    await fieldLog(tx, empId, input.id, "Task", [
      {
        field: "approval_status",
        oldValue: t.approvalStatus,
        newValue: input.result === "accepted" ? "approved" : "returned_for_change",
        reason: comment ?? undefined,
      },
    ]);
    return { ok: true, id: input.id };
  });
}

/** The assignee acknowledges a task raised for them. Work status and approval do not change. */
export async function acknowledgeTask(id: string, identity: StaffIdentity): Promise<WfResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const empId = await actorOf(tx, identity);
    if (!empId) return fail("You cannot do this");
    const t = await taskRow(tx, id);
    if (!t) return fail("Task not found");
    if (t.assigneeId !== empId) return fail("Not yours to acknowledge");
    if (t.ackStatus === "none") return fail("Nothing to acknowledge");
    if (t.ackStatus === "acknowledged") return fail("Already acknowledged");
    await tx.update(wfTasks).set({ ackStatus: "acknowledged" }).where(eq(wfTasks.id, id));
    await fieldLog(tx, empId, id, "Task", [
      { field: "ack_status", oldValue: t.ackStatus, newValue: "acknowledged" },
    ]);
    return { ok: true, id };
  });
}

// ---------- templates and assignments (Chairman or Principal) ----------

async function requireTopRole(tx: Tx, identity: StaffIdentity): Promise<string | Error> {
  const empId = await actorOf(tx, identity);
  if (!empId) return new Error("You cannot do this");
  const snap = await snapshot(tx, empId);
  if (!snap.viewer.roles.includes("CHAIRMAN") && !snap.viewer.roles.includes("PRINCIPAL"))
    return new Error("Only the Chairman or Principal can change roles and templates");
  return empId;
}

export interface TemplateInput {
  role: string;
  name: string;
  expected: string;
  frequency: "daily" | "weekly";
  evidenceType: string;
  evidenceRequired: boolean;
  reviewerRole?: string | null | undefined;
}

export async function addTemplate(
  input: TemplateInput,
  identity: StaffIdentity,
): Promise<WfResult> {
  if (!WF_ROLE_CODES.includes(input.role)) return fail("Choose a valid role");
  if (!input.name.trim() || !input.expected.trim())
    return fail("Enter the task name and what is expected");
  if (!(EVIDENCE_TYPES as readonly string[]).includes(input.evidenceType))
    return fail("Choose the evidence type");
  if (input.reviewerRole && !WF_ROLE_CODES.includes(input.reviewerRole))
    return fail("Choose a valid reviewer");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await requireTopRole(tx, identity);
    if (actor instanceof Error) return fail(actor.message);
    const id = newId("TP");
    await tx.insert(wfTemplates).values({
      id,
      role: input.role,
      name: input.name.trim(),
      expected: input.expected.trim(),
      frequency: input.frequency,
      evidenceType: input.evidenceType,
      evidenceRequired: input.evidenceRequired,
      reviewerRole: input.reviewerRole ?? null,
      createdBy: actor,
    });
    await fieldLog(tx, actor, id, "Template", [{ field: "created", newValue: input.name.trim() }]);
    await auditLine(tx, actor, "workflow.template_added", id, { role: input.role });
    return { ok: true, id };
  });
}

/** Retires a template: it stops generating tasks, but the row stays. Nothing is deleted. */
export async function retireTemplate(id: string, identity: StaffIdentity): Promise<WfResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await requireTopRole(tx, identity);
    if (actor instanceof Error) return fail(actor.message);
    const [t] = await tx.select().from(wfTemplates).where(eq(wfTemplates.id, id)).for("update");
    if (!t) return fail("Template not found");
    if (t.retired) return fail("Template is already retired");
    await tx.update(wfTemplates).set({ retired: true }).where(eq(wfTemplates.id, id));
    await fieldLog(tx, actor, id, "Template", [
      { field: "retired", oldValue: "false", newValue: "true" },
    ]);
    await auditLine(tx, actor, "workflow.template_retired", id, {});
    return { ok: true, id };
  });
}

/**
 * Assigns a template task to a person who holds the template's role on the due date.
 * Allowed for the Chairman, the Principal, or the line manager of the role.
 */
export async function createTaskFromTemplate(
  input: { templateId: string; assigneeId: string; dueOn: string },
  identity: StaffIdentity,
): Promise<WfResult> {
  if (!DAY_RE.test(input.dueOn)) return fail("Choose the due date");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const empId = await actorOf(tx, identity);
    if (!empId) return fail("You cannot do this");
    const [tpl] = await tx.select().from(wfTemplates).where(eq(wfTemplates.id, input.templateId));
    if (!tpl || tpl.retired) return fail("Template not found");
    const snap = await snapshot(tx, empId, input.dueOn);
    const manager = managerRoleOf(tpl.role, snap.holders) ?? "CHAIRMAN";
    const allowed =
      snap.viewer.roles.includes("CHAIRMAN") ||
      snap.viewer.roles.includes("PRINCIPAL") ||
      snap.viewer.roles.includes(manager);
    if (!allowed) return fail("Only the line manager of this role can assign this task");
    const assignee = await snapshot(tx, input.assigneeId, input.dueOn);
    if (!assignee.viewer.roles.includes(tpl.role))
      return fail("The assignee does not hold this role on the due date");
    const id = newId("TK");
    await tx.insert(wfTasks).values({
      id,
      templateId: tpl.id,
      title: tpl.name,
      expected: tpl.expected,
      role: tpl.role,
      assigneeId: input.assigneeId,
      dueOn: input.dueOn,
      evidenceType: tpl.evidenceType,
      evidenceRequired: tpl.evidenceRequired,
      reviewerRole: tpl.reviewerRole,
      source: "template",
      createdBy: empId,
    });
    await fieldLog(tx, empId, id, "Task", [{ field: "created", newValue: tpl.name }]);
    await auditLine(tx, empId, "workflow.task_assigned", id, {
      templateId: tpl.id,
      assigneeId: input.assigneeId,
    });
    return { ok: true, id };
  });
}

export interface AssignRoleInput {
  empId: string;
  role: string;
  startsOn: string;
  endsOn?: string | null | undefined;
  acting?: boolean | undefined;
  dsl?: boolean | undefined;
  scope?: string | undefined;
}

/** Gives a person a workflow role. One permanent holder per role and scope; acting cover is extra. */
export async function assignRole(
  input: AssignRoleInput,
  identity: StaffIdentity,
): Promise<WfResult> {
  if (!WF_ROLE_CODES.includes(input.role)) return fail("Choose a valid role");
  if (!DAY_RE.test(input.startsOn)) return fail("Choose the start date");
  if (input.endsOn && (!DAY_RE.test(input.endsOn) || input.endsOn < input.startsOn))
    return fail("End date must be on or after the start date");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await requireTopRole(tx, identity);
    if (actor instanceof Error) return fail(actor.message);
    const [person] = await tx
      .select({ id: employees.employeeId })
      .from(employees)
      .where(eq(employees.employeeId, input.empId));
    if (!person) return fail("Employee not found");
    const scope = input.scope ?? "school";
    await lockKey(tx, "role", `${scope}:${input.role}`);
    if (!input.acting && !input.endsOn) {
      const [holder] = await tx
        .select({ id: wfAssignments.id })
        .from(wfAssignments)
        .where(
          and(
            eq(wfAssignments.role, input.role),
            eq(wfAssignments.scope, scope),
            isNull(wfAssignments.endsOn),
            eq(wfAssignments.acting, false),
          ),
        );
      if (holder) return fail("This role already has a holder; end the current assignment first");
    }
    const id = newId("AS");
    await tx.insert(wfAssignments).values({
      id,
      employeeId: input.empId,
      role: input.role,
      scope,
      startsOn: input.startsOn,
      endsOn: input.endsOn ?? null,
      acting: input.acting ?? false,
      dsl: input.dsl ?? false,
      createdBy: actor,
    });
    await fieldLog(tx, actor, id, "Assignment", [
      { field: "created", newValue: `${input.role} → ${input.empId}` },
    ]);
    await auditLine(tx, actor, "workflow.role_assigned", id, {
      role: input.role,
      empId: input.empId,
    });
    return { ok: true, id };
  });
}

/** Ends an assignment on a date. Nothing is deleted, so past decisions still show who held the role. */
export async function endAssignment(
  input: { id: string; endsOn?: string | undefined },
  identity: StaffIdentity,
): Promise<WfResult> {
  const endsOn = input.endsOn ?? today();
  if (!DAY_RE.test(endsOn)) return fail("Choose the end date");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await requireTopRole(tx, identity);
    if (actor instanceof Error) return fail(actor.message);
    const [a] = await tx
      .select()
      .from(wfAssignments)
      .where(eq(wfAssignments.id, input.id))
      .for("update");
    if (!a) return fail("Assignment not found");
    if (a.endsOn) return fail("Assignment already ended");
    if (endsOn < a.startsOn) return fail("End date is before the start date");
    await tx.update(wfAssignments).set({ endsOn }).where(eq(wfAssignments.id, input.id));
    await fieldLog(tx, actor, input.id, "Assignment", [
      { field: "ends_on", oldValue: "", newValue: endsOn },
    ]);
    await auditLine(tx, actor, "workflow.role_ended", input.id, { endsOn });
    return { ok: true, id: input.id };
  });
}
