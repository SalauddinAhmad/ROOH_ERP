// Server-only: what the workflow screens read. Visibility is applied in the query, before any limit,
// and fails closed: an unknown confidentiality value matches no rule. Callers must already be signed in.
import { and, asc, desc, eq, gte, inArray, ne, notInArray, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  employees,
  wfAssignments,
  wfAudit,
  wfEvidence,
  wfNoticeReads,
  wfRequests,
  wfTasks,
  wfTemplates,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { addDays, today } from "./dates";
import {
  assignableRoles,
  managerRoleOf,
  WF_ROLE_CODES,
  type UrgentAlert,
  type Viewer,
  type WfAuditView,
  type WfRequestView,
  type WorkflowData,
} from "./workflow-rules";
import { actorOf, auditLine, fieldLog, snapshot, viewOf, type Tx } from "./workflow.server";

const LIMIT = 200;
const AUDIT_LIMIT = 500;
const OTHER_TASKS_LIMIT = 2000;
const OVERSEER_ROLES = ["CHAIRMAN", "PRINCIPAL", "QUALITY_REVIEWER"];

const flag = (on: boolean) => (on ? sql`true` : sql`false`);

/** canSeeRequest() as a database condition. */
function visibleTo(v: Viewer): SQL {
  const me = v.empId.toUpperCase();
  const r = wfRequests;
  const mine = eq(r.requesterId, v.empId);
  const approves = v.roles.length ? inArray(r.approverRole, [...v.roles]) : sql`false`;
  const chairman = v.roles.includes("CHAIRMAN");
  const notDiscount = ne(r.type, "discount");
  const about = (key: string) => sql`upper(coalesce(${r.payload}->>${key}::text, ''))`;
  return or(
    and(eq(r.confidentiality, "normal"), notDiscount),
    and(
      or(eq(r.type, "discount"), eq(r.confidentiality, "restricted_finance")),
      or(mine, approves, flag(chairman || v.finance || v.roles.includes("ACCOUNTS_OFFICER"))),
    ),
    and(
      eq(r.confidentiality, "restricted_hr"),
      notDiscount,
      or(
        mine,
        approves,
        flag(chairman || v.roles.includes("PRINCIPAL")),
        sql`${about("staffId")} = ${me}`,
      ),
    ),
    and(
      eq(r.confidentiality, "restricted_safety"),
      notDiscount,
      sql`${about("accusedId")} <> ${me}`,
      or(mine, flag(v.dsl || chairman)),
    ),
  )!;
}

/** A child-safety case travels without its details; those are read through listSafetyCases. */
const listed = (r: typeof wfRequests.$inferSelect): WfRequestView => {
  const view = viewOf(r);
  return view.confidentiality === "restricted_safety" ? { ...view, payload: {} } : view;
};

async function requestRows(tx: Tx, where: SQL, limit: number) {
  return tx
    .select()
    .from(wfRequests)
    .where(where)
    .orderBy(desc(wfRequests.createdAt), desc(wfRequests.id))
    .limit(limit);
}

/**
 * Of the requests the viewer may see, those that concern them: their own, restricted records, what
 * they must decide or acknowledge, and for an overseer the school's.
 */
function concerns(v: Viewer, overseer: boolean): SQL {
  const r = wfRequests;
  return or(
    eq(r.requesterId, v.empId),
    ne(r.confidentiality, "normal"),
    v.roles.length ? inArray(r.approverRole, [...v.roles]) : sql`false`,
    v.roles.length ? inArray(r.ackToRole, [...v.roles]) : sql`false`,
    flag(overseer),
  )!;
}

const isOverseer = (appRole: string, roles: readonly string[]) =>
  appRole === "super_admin" || roles.some((r) => OVERSEER_ROLES.includes(r));

/** Requests that concern the viewer, newest first. */
export async function listRequests(
  identity: StaffIdentity,
  limit = LIMIT,
): Promise<WfRequestView[]> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const empId = await actorOf(tx, identity);
    if (!empId) return [];
    const snap = await snapshot(tx, empId);
    const overseer = isOverseer(await appRoleOf(tx, empId), snap.viewer.roles);
    const where = and(visibleTo(snap.viewer), concerns(snap.viewer, overseer))!;
    return (await requestRows(tx, where, limit)).map(listed);
  });
}

async function appRoleOf(tx: Tx, empId: string) {
  const [row] = await tx
    .select({ role: employees.role })
    .from(employees)
    .where(eq(employees.employeeId, empId));
  return row?.role ?? "";
}

/**
 * Everything the workflow screens show to this person. The Chairman, Principal, Quality Reviewer and
 * the owner login see the school's normal tasks and requests; everyone else sees their own, what they
 * must decide, acknowledge or review, and the restricted records they are entitled to.
 */
export async function loadWorkflow(identity: StaffIdentity): Promise<WorkflowData | null> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const empId = await actorOf(tx, identity);
    if (!empId) return null;
    const day = today();
    const snap = await snapshot(tx, empId, day);
    const { roles, dsl } = snap.viewer;
    const appRole = await appRoleOf(tx, empId);
    const overseer = isOverseer(appRole, roles);

    const r = wfRequests;
    // Open items are never pushed out of the list by newer closed ones.
    const requests = (
      await tx
        .select()
        .from(wfRequests)
        .where(and(visibleTo(snap.viewer), concerns(snap.viewer, overseer)))
        .orderBy(
          sql`(${r.approvalStatus} = 'pending' or ${r.closed} = false and ${r.type} in ('complaint','incident') or ${r.ackStatus} in ('pending','seen')) desc`,
          desc(r.createdAt),
          desc(r.id),
        )
        .limit(LIMIT)
    )
      .map(listed)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const t = wfTasks;
    const openStatus = inArray(t.taskStatus, ["open", "in_progress", "blocked", "returned"]);
    const recent = gte(t.dueOn, addDays(day, -13));
    // My own, never cut: everything still open, what waits for review, and the last two weeks.
    const own = await tx
      .select()
      .from(wfTasks)
      .where(and(eq(t.assigneeId, empId), or(openStatus, eq(t.taskStatus, "submitted"), recent)));
    // Other people's. Restricted tasks of other people are never listed.
    // The review queue (reviewQueue's rule: my roles, and vacant posts that roll up to me) is never cut.
    const covered = WF_ROLE_CODES.filter((role) =>
      roles.includes(managerRoleOf(role, snap.holders) ?? "CHAIRMAN"),
    );
    const vacant = snap.holders.size ? notInArray(t.reviewerRole, [...snap.holders]) : sql`true`;
    const waiting = and(eq(t.taskStatus, "submitted"), sql`${t.reviewerRole} is not null`)!;
    const mineToReview = and(
      waiting,
      or(
        roles.length ? inArray(t.reviewerRole, [...roles]) : sql`false`,
        covered.length ? and(inArray(t.role, covered), vacant) : sql`false`,
      ),
    )!;
    const theirs = and(ne(t.assigneeId, empId), eq(t.confidentiality, "normal"))!;
    const queue = await tx.select().from(wfTasks).where(and(theirs, mineToReview));
    // An overseer also sees the rest of the school's.
    const others = overseer
      ? await tx
          .select()
          .from(wfTasks)
          .where(
            and(theirs, sql`not coalesce(${mineToReview}, false)`, or(waiting, openStatus, recent)),
          )
          // Newest first, so a long backlog cannot push today's tasks out.
          .orderBy(desc(t.dueOn), desc(t.createdAt), desc(t.id))
          .limit(OTHER_TASKS_LIMIT + 1)
      : [];
    const tasksTruncated = others.length > OTHER_TASKS_LIMIT;
    const tasks = [...own, ...queue, ...others.slice(0, OTHER_TASKS_LIMIT)].sort(
      (a, b) =>
        a.dueOn.localeCompare(b.dueOn) ||
        a.createdAt.getTime() - b.createdAt.getTime() ||
        a.id.localeCompare(b.id),
    );
    const evidence = tasks.length
      ? await tx
          .select()
          .from(wfEvidence)
          .where(
            inArray(
              wfEvidence.taskId,
              tasks.map((x) => x.id),
            ),
          )
          .orderBy(asc(wfEvidence.at))
      : [];

    const assignments = await tx
      .select()
      .from(wfAssignments)
      .orderBy(asc(wfAssignments.acting), asc(wfAssignments.createdAt), asc(wfAssignments.id));
    const templates = await tx
      .select()
      .from(wfTemplates)
      .orderBy(asc(wfTemplates.createdAt), asc(wfTemplates.id));
    const [incidents] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(wfRequests)
      .where(
        and(
          eq(r.type, "incident"),
          eq(r.closed, false),
          overseer ? undefined : visibleTo(snap.viewer),
        ),
      );

    const top = roles.includes("CHAIRMAN") || roles.includes("PRINCIPAL");
    const canAssign = [...assignableRoles(roles, appRole)];
    const named = [
      empId,
      ...requests.map((x) => x.requesterId),
      ...tasks.map((x) => x.assigneeId),
      ...assignments.map((x) => x.employeeId),
    ];
    const people = (
      await tx
        .select({
          id: employees.employeeId,
          name: employees.name,
          status: employees.status,
          profile: employees.profile,
        })
        .from(employees)
        .where(
          overseer || canAssign.length
            ? undefined
            : inArray(employees.employeeId, [...new Set(named)]),
        )
        .orderBy(asc(employees.employeeId))
    ).map((x) => ({
      id: x.id,
      name: x.name,
      department: String((x.profile as Record<string, unknown> | null)?.["department"] ?? ""),
      active: x.status === "active",
    }));
    return {
      me: empId,
      today: day,
      roles: [...roles],
      dsl,
      overseer,
      canAssign,
      people,
      tasksTruncated,
      canEditTemplates: top,
      openIncidents: incidents?.n ?? 0,
      assignments: assignments.map((a) => ({
        id: a.id,
        empId: a.employeeId,
        role: a.role,
        scope: a.scope,
        startsOn: a.startsOn,
        endsOn: a.endsOn,
        acting: a.acting,
        dsl: a.dsl,
      })),
      templates: templates.map((x) => ({
        id: x.id,
        role: x.role,
        name: x.name,
        expected: x.expected,
        frequency: x.frequency,
        evidenceType: x.evidenceType,
        evidenceRequired: x.evidenceRequired,
        reviewerRole: x.reviewerRole,
        autoCheck: x.autoCheck,
        retired: x.retired,
      })),
      tasks: tasks.map((x) => ({
        id: x.id,
        requestId: x.requestId,
        title: x.title,
        expected: x.expected,
        role: x.role,
        assigneeId: x.assigneeId,
        dueOn: x.dueOn,
        priority: x.priority,
        confidentiality: x.confidentiality,
        status: x.taskStatus,
        note: x.note,
        blockedReason: x.blockedReason,
        blockedTold: x.blockedTold,
        blockedSince: x.blockedSince?.toISOString() ?? null,
        reviewerRole: x.reviewerRole,
        reviewComment: x.reviewComment,
        evidenceType: x.evidenceType,
        evidenceRequired: x.evidenceRequired,
        source: x.source,
        evidence: evidence
          .filter((e) => e.taskId === x.id)
          .map((e) => ({ value: e.value, at: e.at.toISOString() })),
      })),
      requests,
    };
  });
}

/**
 * The audit trail for the Chairman, Principal and Quality Reviewer; null for anyone else. Entries of
 * a restricted record (and of its tasks) show only to a Chairman who may see that record.
 */
export async function listAudit(
  identity: StaffIdentity,
  limit = AUDIT_LIMIT,
): Promise<WfAuditView[] | null> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const empId = await actorOf(tx, identity);
    if (!empId) return null;
    const snap = await snapshot(tx, empId);
    if (!snap.viewer.roles.some((r) => OVERSEER_ROLES.includes(r))) return null;
    const open = snap.viewer.roles.includes("CHAIRMAN")
      ? visibleTo(snap.viewer)
      : and(eq(wfRequests.confidentiality, "normal"), ne(wfRequests.type, "discount"))!;
    const hidden = sql`exists (
      select 1 from ${wfRequests}
      where (${wfRequests.id} = ${wfAudit.entityId}
        or ${wfRequests.id} in (select ${wfTasks.requestId} from ${wfTasks} where ${wfTasks.id} = ${wfAudit.entityId}))
      and not coalesce(${open}, false))`;
    const rows = await tx
      .select()
      .from(wfAudit)
      .where(sql`not ${hidden}`)
      .orderBy(desc(wfAudit.id))
      .limit(limit);
    return rows.map((a) => ({
      id: a.id,
      entity: a.entity,
      entityId: a.entityId,
      field: a.field,
      oldValue: a.oldValue,
      newValue: a.newValue,
      by: a.byId ?? "system",
      at: a.at.toISOString(),
      reason: a.reason ?? "",
    }));
  });
}

/**
 * Child-safety cases with their details, for the DSL and Chairman only (never a case that names
 * them). Every case returned is written to the audit trail as opened.
 */
export async function listSafetyCases(identity: StaffIdentity): Promise<WfRequestView[] | null> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const empId = await actorOf(tx, identity);
    if (!empId) return null;
    const snap = await snapshot(tx, empId);
    if (!snap.viewer.dsl && !snap.viewer.roles.includes("CHAIRMAN")) return null;
    const rows = await requestRows(
      tx,
      and(eq(wfRequests.type, "incident"), visibleTo(snap.viewer))!,
      LIMIT,
    );
    for (const r of rows) {
      await fieldLog(tx, empId, r.id, "Request", [
        { field: "opened_restricted", newValue: "viewed" },
      ]);
      await auditLine(tx, empId, "workflow.read_restricted", r.id, {
        confidentiality: r.confidentiality,
      });
    }
    return rows.map(viewOf);
  });
}

/** Urgent alerts addressed to this person that they have not been shown yet. */
async function alertsFor(tx: Tx, empId: string): Promise<UrgentAlert[]> {
  const snap = await snapshot(tx, empId);
  const { roles } = snap.viewer;
  const chairman = roles.includes("CHAIRMAN");
  const principal = roles.includes("PRINCIPAL");
  if (!chairman && !principal) return [];
  const rows = await tx
    .select()
    .from(wfRequests)
    .where(
      and(
        eq(wfRequests.priority, "urgent"),
        eq(wfRequests.closed, false),
        sql`not exists (select 1 from ${wfNoticeReads} where ${wfNoticeReads.requestId} = ${wfRequests.id} and ${wfNoticeReads.employeeId} = ${empId})`,
      ),
    )
    .orderBy(asc(wfRequests.createdAt));
  const out: UrgentAlert[] = [];
  for (const r of rows) {
    const payload = r.payload as Record<string, string>;
    if ((payload["accusedId"] ?? "").toUpperCase() === empId.toUpperCase()) continue;
    if (r.type === "incident") {
      // The Principal is told only when the review was given to the Principal.
      const [review] = await tx
        .select({ role: wfTasks.role })
        .from(wfTasks)
        .where(eq(wfTasks.requestId, r.id))
        .limit(1);
      if (chairman || (principal && review?.role === "PRINCIPAL"))
        out.push({ id: r.id, text: "Child-safety concern reported" });
    } else if (r.type === "warning" && chairman) {
      out.push({ id: r.id, text: `Zero-tolerance case: ${payload["breach"] ?? ""}` });
    }
  }
  return out;
}

export async function urgentAlerts(identity: StaffIdentity): Promise<UrgentAlert[]> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const empId = await actorOf(tx, identity);
    return empId ? alertsFor(tx, empId) : [];
  });
}

/** Remembers that this person was shown these alerts. Only alerts addressed to them are recorded. */
export async function markAlertsHeard(ids: string[], identity: StaffIdentity): Promise<number> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const empId = await actorOf(tx, identity);
    if (!empId) return 0;
    const mine = (await alertsFor(tx, empId)).filter((a) => ids.includes(a.id));
    if (!mine.length) return 0;
    const rows = await tx
      .insert(wfNoticeReads)
      .values(mine.map((a) => ({ employeeId: empId, requestId: a.id })))
      .onConflictDoNothing()
      .returning({ id: wfNoticeReads.requestId });
    if (rows.length)
      await auditLine(tx, empId, "workflow.alerts_heard", empId, {
        requests: rows.map((r) => r.id),
      });
    return rows.length;
  });
}
