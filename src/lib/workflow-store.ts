// Workflow & task engine (ROOH Developer Brief R1): roles + assignments, JD task templates,
// tasks with three independent statuses, requests with approval/acknowledgement, append-only audit log.
// Demo store (localStorage). The real server must enforce the same rules: no auto-approve, evidence before
// submit, comment on return/reject, re-approval when an approved payload changes, restricted incident access.
import { useSyncExternalStore } from "react";

export const ROLES = [
  { code: "CHAIRMAN", name: "Chairman", reportsTo: null },
  { code: "PRINCIPAL", name: "Principal", reportsTo: "CHAIRMAN" },
  { code: "SECTION_HEAD", name: "Section Head", reportsTo: "PRINCIPAL" },
  { code: "HEAD_OF_HIFZ", name: "Head of Hifz", reportsTo: "PRINCIPAL" },
  { code: "RESIDENTIAL_SUPERVISOR", name: "Residential Supervisor", reportsTo: "PRINCIPAL" },
  { code: "ADMIN_OFFICER", name: "Admin Officer", reportsTo: "PRINCIPAL" },
  { code: "ACCOUNTS_OFFICER", name: "Accounts Officer", reportsTo: "PRINCIPAL" },
  { code: "PARENT_SERVICE_LEAD", name: "Parent Service Lead", reportsTo: "PRINCIPAL" },
  { code: "CLASS_TEACHER", name: "Class Teacher", reportsTo: "SECTION_HEAD" },
  { code: "SUBJECT_TEACHER", name: "Subject Teacher", reportsTo: "SECTION_HEAD" },
  { code: "HIFZ_TEACHER", name: "Hifz Teacher", reportsTo: "HEAD_OF_HIFZ" },
  { code: "QUALITY_REVIEWER", name: "Quality Reviewer", reportsTo: "CHAIRMAN" },
] as const;
export type RoleCode = (typeof ROLES)[number]["code"];
export const roleName = (c: string) => ROLES.find((r) => r.code === c)?.name ?? c;

export type TaskStatus =
  "open" | "in_progress" | "blocked" | "submitted" | "returned" | "verified" | "cancelled";
export type AckStatus = "none" | "pending" | "seen" | "acknowledged";
export type ApprovalStatus = "none" | "pending" | "approved" | "rejected" | "returned_for_change";
export type EvidenceType = "none" | "note" | "checklist" | "number" | "file" | "linked_record";
export type Priority = "routine" | "important" | "urgent";
export type Confidentiality =
  "normal" | "restricted_hr" | "restricted_finance" | "restricted_safety";
export type RequestType =
  "absence" | "leave" | "purchase" | "complaint" | "incident" | "discount" | "warning";
export const DISCOUNT_POLICY_PCT = 20;
export const BREACHES = [
  "corporal_punishment",
  "child_abuse",
  "concealment",
  "financial_dishonesty",
  "falsification",
  "unapproved_purchase",
  "retaliation",
] as const;

export interface Assignment {
  id: string;
  empId: string;
  role: RoleCode;
  scope: string;
  start: string;
  end?: string | undefined;
  acting?: boolean | undefined;
  dsl?: boolean | undefined;
}
/** Tasks that finish themselves when the record already exists in another module (brief rule 1: write once). */
export type AutoCheck = "student_attendance" | "diary";
export const AUTO_LABEL: Record<AutoCheck, string> = {
  student_attendance: "attendance",
  diary: "class diary",
};
export interface Template {
  id: string;
  role: RoleCode;
  name: string;
  expected: string;
  frequency: "daily" | "weekly";
  evidence: EvidenceType;
  required: boolean;
  reviewerRole?: RoleCode | undefined;
  autoCheck?: AutoCheck | undefined;
  retired?: boolean | undefined;
}
export interface Evidence {
  type: EvidenceType;
  value: string;
  by: string;
  at: string;
}
export interface Task {
  id: string;
  templateId?: string | undefined;
  requestId?: string | undefined;
  title: string;
  expected: string;
  role: RoleCode;
  assignee: string;
  dueAt: string;
  priority: Priority;
  confidentiality: Confidentiality;
  status: TaskStatus;
  note: string;
  blockedReason?: string | undefined;
  blockedTold?: string | undefined;
  blockedSince?: string | undefined;
  reviewerRole?: RoleCode | undefined;
  reviewComment?: string | undefined;
  evidence: Evidence[];
  evidenceType: EvidenceType;
  evidenceRequired: boolean;
  source: "template" | "request" | "auto";
  createdAt: string;
}
export interface Decision {
  status: ApprovalStatus;
  approverRole: RoleCode;
  by?: string | undefined;
  at?: string | undefined;
  comment?: string | undefined;
  hash?: string | undefined;
}
export interface Ack {
  status: AckStatus;
  toRole: RoleCode;
  seenAt?: string | undefined;
  ackAt?: string | undefined;
  comment?: string | undefined;
}
export interface Request {
  id: string;
  type: RequestType;
  title: string;
  payload: Record<string, string>;
  requester: string;
  createdAt: string;
  priority: Priority;
  confidentiality: Confidentiality;
  approval?: Decision | undefined;
  ack?: Ack | undefined;
  closed?: boolean | undefined;
}
export interface Audit {
  id: string;
  entity: string;
  entityId: string;
  field: string;
  oldValue: string;
  newValue: string;
  by: string;
  at: string;
  reason?: string | undefined;
}
export interface Notice {
  id: string;
  toRole: RoleCode;
  level: "info" | "action" | "urgent";
  text: string;
  at: string;
  ref?: string | undefined;
}

interface State {
  assignments: Assignment[];
  templates: Template[];
  tasks: Task[];
  requests: Request[];
  audit: Audit[];
  notices: Notice[];
}
const KEY = "rooh-workflow-v1";
const today = () => new Date().toISOString().slice(0, 10);
const nowIso = () => new Date().toISOString();

const seed = (): State => ({
  assignments: [
    { id: "RA-1", empId: "EMP-000", role: "CHAIRMAN", scope: "SCHOOL", start: "2026-01-01" },
    {
      id: "RA-2",
      empId: "EMP-002",
      role: "PRINCIPAL",
      scope: "SCHOOL",
      start: "2026-01-01",
      acting: true,
      dsl: true,
    },
    { id: "RA-3", empId: "EMP-002", role: "ADMIN_OFFICER", scope: "SCHOOL", start: "2026-01-01" },
    { id: "RA-4", empId: "EMP-001", role: "CLASS_TEACHER", scope: "Grade 4", start: "2026-01-01" },
    {
      id: "RA-5",
      empId: "EMP-014",
      role: "ACCOUNTS_OFFICER",
      scope: "SCHOOL",
      start: "2026-01-01",
    },
  ],
  templates: [
    {
      id: "TT-1",
      role: "CLASS_TEACHER",
      name: "Confirm student attendance",
      expected: "Attendance recorded for the class before 1st period ends",
      frequency: "daily",
      evidence: "linked_record",
      required: false,
      autoCheck: "student_attendance",
    },
    {
      id: "TT-2",
      role: "CLASS_TEACHER",
      name: "Update guardian diary",
      expected: "Diary note written for today's class",
      frequency: "daily",
      evidence: "note",
      required: true,
      reviewerRole: "SECTION_HEAD",
      autoCheck: "diary",
    },
    {
      id: "TT-3",
      role: "ADMIN_OFFICER",
      name: "Check staff attendance & substitutes",
      expected: "Late/absent list checked and substitutes arranged",
      frequency: "daily",
      evidence: "number",
      required: true,
      reviewerRole: "PRINCIPAL",
    },
    {
      id: "TT-4",
      role: "ACCOUNTS_OFFICER",
      name: "Daily cash reconciliation",
      expected: "Cash book matches the day's receipts",
      frequency: "daily",
      evidence: "number",
      required: true,
      reviewerRole: "PRINCIPAL",
    },
    {
      id: "TT-5",
      role: "PRINCIPAL",
      name: "Walk-through & classroom observation",
      expected: "At least one class observed with a short note",
      frequency: "daily",
      evidence: "note",
      required: true,
    },
  ],
  tasks: [],
  requests: [
    {
      id: "RQ-1",
      type: "purchase",
      title: "Purchase: whiteboard markers (200 pcs)",
      payload: { item: "Whiteboard markers", qty: "200", amount: "6000", reason: "Term 2 stock" },
      requester: "EMP-002",
      createdAt: "2026-10-10T09:00:00.000Z",
      priority: "routine",
      confidentiality: "normal",
      approval: { status: "pending", approverRole: "CHAIRMAN" },
    },
  ],
  audit: [],
  notices: [],
});

let state: State | null = null;
const listeners = new Set<() => void>();
function load(): State {
  if (state) return state;
  if (typeof window === "undefined") return seed();
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? { ...seed(), ...JSON.parse(raw) } : seed();
  } catch {
    state = seed();
  }
  return state!;
}
function set(fn: (s: State) => State) {
  state = fn(load());
  if (typeof localStorage !== "undefined") localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}
const SERVER = seed();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export function useWorkflow<T>(sel: (s: State) => T): T {
  return sel(useSyncExternalStore(subscribe, load, () => SERVER));
}
export const getWorkflow = () => load();
export function __resetWorkflow() {
  state = null;
  if (typeof localStorage !== "undefined") localStorage.removeItem(KEY);
}
let n = 0;
const uid = (p: string) =>
  `${p}-${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 4)}`;

// ---------- roles ----------
const activeOn = (a: Assignment, d: string) => a.start <= d && (!a.end || a.end >= d);
export const rolesOf = (s: State, empId: string, d = today()) =>
  s.assignments.filter((a) => a.empId === empId && activeOn(a, d)).map((a) => a.role);
export const holderOf = (s: State, role: RoleCode, d = today()) =>
  s.assignments.find((a) => a.role === role && activeOn(a, d))?.empId;
/** Line manager role: walk reports_to until someone holds it (vacant posts roll up). */
export function managerRoleOf(s: State, role: RoleCode): RoleCode | null {
  let r = ROLES.find((x) => x.code === role)?.reportsTo as RoleCode | null;
  while (r && !holderOf(s, r)) r = ROLES.find((x) => x.code === r)?.reportsTo as RoleCode | null;
  return r;
}
const isDsl = (s: State, empId: string) =>
  s.assignments.some((a) => a.empId === empId && a.dsl && activeOn(a, today()));

// ---------- audit & notify ----------
const log = (s: State, e: Omit<Audit, "id" | "at">): Audit[] => [
  ...s.audit,
  { ...e, id: uid("AU"), at: nowIso() },
];
const notify = (
  s: State,
  toRole: RoleCode | null,
  level: Notice["level"],
  text: string,
  ref?: string,
): Notice[] =>
  toRole ? [{ id: uid("NO"), toRole, level, text, at: nowIso(), ref }, ...s.notices] : s.notices;

export const isOverdue = (t: Task, d = today()) =>
  t.dueAt < d && !["submitted", "verified", "cancelled"].includes(t.status);
const done = (t: Task) => t.status === "verified" || (t.status === "submitted" && !t.reviewerRole);

// ---------- scheduler ----------
/** Create today's tasks from templates for whoever holds the role today. Idempotent. */
type AutoCtx = { attendanceTaken?: boolean; diaryWritten?: boolean };
// Seed templates saved before auto-checks existed still get them.
const SEED_AUTO: Record<string, AutoCheck> = { "TT-1": "student_attendance", "TT-2": "diary" };
const autoOf = (t?: Template): AutoCheck | undefined =>
  t ? (t.autoCheck ?? SEED_AUTO[t.id]) : undefined;
const autoHit = (a: AutoCheck | undefined, ctx: AutoCtx) =>
  (a === "student_attendance" && !!ctx.attendanceTaken) || (a === "diary" && !!ctx.diaryWritten);
const autoNote = (a: AutoCheck) => `Completed from the ${AUTO_LABEL[a]} module`;

/** Create today's tasks from templates for whoever holds the role today. Idempotent. */
export function generateTasks(d = today(), ctx: AutoCtx = {}) {
  const s = load();
  const fresh: Task[] = [];
  for (const t of s.templates) {
    if (t.retired) continue;
    const who = holderOf(s, t.role, d);
    if (!who) continue;
    if (t.frequency === "weekly" && new Date(d + "T00:00:00").getDay() !== 0) continue;
    const id = `TK-${t.id}-${d}`;
    if (s.tasks.some((x) => x.id === id)) continue;
    const a = autoOf(t);
    const auto = autoHit(a, ctx);
    fresh.push({
      id,
      templateId: t.id,
      title: t.name,
      expected: t.expected,
      role: t.role,
      assignee: who,
      dueAt: d,
      priority: "routine",
      confidentiality: "normal",
      status: auto ? "submitted" : "open",
      note: auto && a ? autoNote(a) : "",
      reviewerRole: t.reviewerRole,
      evidence:
        auto && a
          ? [{ type: "linked_record", value: `${AUTO_LABEL[a]} ${d}`, by: "system", at: nowIso() }]
          : [],
      evidenceType: t.evidence,
      evidenceRequired: t.required,
      source: auto ? "auto" : "template",
      createdAt: nowIso(),
    });
  }
  if (fresh.length) set((st) => ({ ...st, tasks: [...st.tasks, ...fresh] }));
  autoComplete(d, ctx);
  return fresh.length;
}
/** Record exists in its module -> open/in-progress/returned tasks of that day submit themselves with a linked record.
 *  Reviewed tasks still go to the reviewer; nothing is ever auto-approved. */
export function autoComplete(d: string, ctx: AutoCtx) {
  const s = load();
  const hits = s.tasks.filter(
    (t) =>
      t.dueAt === d &&
      ["open", "in_progress", "returned"].includes(t.status) &&
      autoHit(autoOf(s.templates.find((x) => x.id === t.templateId)), ctx),
  );
  if (!hits.length) return 0;
  const ids = new Set(hits.map((t) => t.id));
  set((st) => ({
    ...st,
    tasks: st.tasks.map((t) => {
      if (!ids.has(t.id)) return t;
      const a = autoOf(st.templates.find((x) => x.id === t.templateId))!;
      return {
        ...t,
        status: "submitted" as const,
        source: "auto" as const,
        note: autoNote(a),
        blockedReason: undefined,
        blockedTold: undefined,
        blockedSince: undefined,
        evidence: [
          ...t.evidence,
          {
            type: "linked_record" as const,
            value: `${AUTO_LABEL[a]} ${d}`,
            by: "system",
            at: nowIso(),
          },
        ],
      };
    }),
    audit: hits.reduce(
      (au, t) => [
        ...au,
        {
          id: uid("AU"),
          at: nowIso(),
          entity: "Task",
          entityId: t.id,
          field: "status",
          oldValue: t.status,
          newValue: "submitted",
          by: "system",
          reason: "Record found in module",
        },
      ],
      st.audit,
    ),
  }));
  return hits.length;
}
/** Kept for older callers. */
export const autoCompleteAttendance = (d: string) => autoComplete(d, { attendanceTaken: true });

// ---------- task actions ----------
type Res = string | null;
function updateTask(id: string, by: string, patch: Partial<Task>, field: string, reason?: string) {
  set((s) => {
    const t = s.tasks.find((x) => x.id === id)!;
    return {
      ...s,
      tasks: s.tasks.map((x) => (x.id === id ? { ...x, ...patch } : x)),
      audit: log(s, {
        entity: "Task",
        entityId: id,
        field,
        oldValue: String(t[field as keyof Task] ?? ""),
        newValue: String(patch[field as keyof Task] ?? ""),
        by,
        reason,
      }),
    };
  });
}
const task = (id: string) => load().tasks.find((t) => t.id === id);

export function startTask(id: string, by: string): Res {
  const t = task(id);
  if (!t) return "Task not found";
  if (t.assignee !== by) return "Only the assignee can update this task";
  if (!["open", "returned", "blocked"].includes(t.status)) return "Task cannot be started now";
  updateTask(
    id,
    by,
    {
      status: "in_progress",
      blockedReason: undefined,
      blockedTold: undefined,
      blockedSince: undefined,
    },
    "status",
  );
  return null;
}
export function submitTask(id: string, by: string, ev: { value: string; note?: string }): Res {
  const t = task(id);
  if (!t) return "Task not found";
  if (t.assignee !== by) return "Only the assignee can update this task";
  if (["submitted", "verified", "cancelled"].includes(t.status)) return "Task is already closed";
  if (t.evidenceRequired && !ev.value.trim())
    return "This task needs evidence before it can be submitted";
  if (t.evidenceType === "number" && ev.value.trim() && Number.isNaN(Number(ev.value)))
    return "Enter a number";
  const evidence = ev.value.trim()
    ? [...t.evidence, { type: t.evidenceType, value: ev.value.trim(), by, at: nowIso() }]
    : t.evidence;
  updateTask(id, by, { status: "submitted", evidence, note: ev.note?.trim() ?? t.note }, "status");
  return null;
}
export function blockTask(id: string, by: string, reason: string, told: string): Res {
  const t = task(id);
  if (!t) return "Task not found";
  if (t.assignee !== by) return "Only the assignee can update this task";
  if (!reason.trim() || !told.trim()) return "Give the reason and who you informed";
  updateTask(
    id,
    by,
    {
      status: "blocked",
      blockedReason: reason.trim(),
      blockedTold: told.trim(),
      blockedSince: nowIso(),
    },
    "status",
    reason.trim(),
  );
  set((s) => ({
    ...s,
    notices: notify(
      s,
      managerRoleOf(s, t.role),
      "action",
      `Blocked: ${t.title} — ${reason.trim()}`,
      id,
    ),
  }));
  return null;
}
export function reviewTask(
  id: string,
  by: string,
  result: "accepted" | "returned",
  comment: string,
): Res {
  const s = load();
  const t = task(id);
  if (!t) return "Task not found";
  if (t.status !== "submitted" || !t.reviewerRole) return "Nothing to review";
  const canReview =
    rolesOf(s, by).includes(t.reviewerRole) ||
    (!holderOf(s, t.reviewerRole) &&
      rolesOf(s, by).includes(managerRoleOf(s, t.role) ?? "CHAIRMAN"));
  if (!canReview) return "You are not the reviewer of this task";
  if (t.assignee === by) return "You cannot review your own task";
  if (result === "returned" && !comment.trim()) return "Write a comment before returning";
  updateTask(
    id,
    by,
    {
      status: result === "accepted" ? "verified" : "returned",
      reviewComment: comment.trim() || undefined,
    },
    "status",
    comment.trim() || undefined,
  );
  return null;
}
export function cancelTask(id: string, by: string, reason: string): Res {
  const s = load();
  const t = task(id);
  if (!t) return "Task not found";
  if (!reason.trim()) return "Give a reason";
  const ok =
    rolesOf(s, by).includes("PRINCIPAL") ||
    (t.reviewerRole && rolesOf(s, by).includes(t.reviewerRole));
  if (!ok) return "Only the reviewer or Principal can cancel";
  updateTask(id, by, { status: "cancelled" }, "status", reason.trim());
  return null;
}
/** Tasks a reviewer should look at (own roles, plus vacant reviewer roles that roll up to them). */
export function reviewQueue(s: State, empId: string) {
  const mine = rolesOf(s, empId);
  return s.tasks.filter(
    (t) =>
      t.status === "submitted" &&
      t.reviewerRole &&
      t.assignee !== empId &&
      (mine.includes(t.reviewerRole) ||
        (!holderOf(s, t.reviewerRole) && mine.includes(managerRoleOf(s, t.role) ?? "CHAIRMAN"))),
  );
}

// ---------- requests ----------
export const hashOf = (p: Record<string, string>) =>
  JSON.stringify(
    Object.keys(p)
      .sort()
      .map((k) => [k, p[k]]),
  );
export const LEAVE_POLICY_DAYS = 3;

export function createRequest(type: RequestType, by: string, payload: Record<string, string>): Res {
  const s = load();
  const p = Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, v.trim()]));
  const role = rolesOf(s, by)[0] ?? "SUBJECT_TEACHER";
  const id = uid("RQ");
  const at = nowIso();
  const d = today();
  let req: Request;
  const tasks: Task[] = [];
  let notices = s.notices;
  const mk = (title: string, roleCode: RoleCode, extra: Partial<Task> = {}): Task => ({
    id: uid("TK"),
    requestId: id,
    title,
    expected: title,
    role: roleCode,
    assignee: holderOf(s, roleCode) ?? holderOf(s, managerRoleOf(s, roleCode) ?? "PRINCIPAL") ?? by,
    dueAt: d,
    priority: "important",
    confidentiality: "normal",
    status: "open",
    note: "",
    evidence: [],
    evidenceType: "note",
    evidenceRequired: true,
    source: "request",
    createdAt: at,
    ...extra,
  });
  if (type === "purchase") {
    if (!p["item"] || !p["amount"] || !(Number(p["amount"]) > 0))
      return "Enter item and a valid amount";
    req = {
      id,
      type,
      title: `Purchase: ${p["item"]}${p["qty"] ? ` (${p["qty"]})` : ""}`,
      payload: p,
      requester: by,
      createdAt: at,
      priority: "routine",
      confidentiality: "normal",
      approval: { status: "pending", approverRole: "CHAIRMAN" },
    };
    notices = notify({ ...s, notices }, "CHAIRMAN", "action", `Approval needed: ${req.title}`, id);
  } else if (type === "leave") {
    const days = Number(p["days"]);
    if (!p["from"] || !(days > 0)) return "Enter the start date and number of days";
    const approverRole =
      days > LEAVE_POLICY_DAYS ? "CHAIRMAN" : (managerRoleOf(s, role) ?? "PRINCIPAL");
    req = {
      id,
      type,
      title: `Leave: ${days} day${days > 1 ? "s" : ""} from ${p["from"]}`,
      payload: p,
      requester: by,
      createdAt: at,
      priority: "routine",
      confidentiality: "normal",
      approval: { status: "pending", approverRole },
    };
    notices = notify(
      { ...s, notices },
      approverRole,
      "action",
      `Leave to decide: ${req.title}`,
      id,
    );
  } else if (type === "absence") {
    if (!p["date"]) return "Choose the date";
    req = {
      id,
      type,
      title: `Teacher absence on ${p["date"]}`,
      payload: p,
      requester: by,
      createdAt: at,
      priority: "important",
      confidentiality: "normal",
      closed: false,
    };
    tasks.push(
      mk(
        `Arrange substitute for ${p["date"]}${p["periods"] ? ` (periods ${p["periods"]})` : ""}`,
        managerRoleOf(s, role) ?? "PRINCIPAL",
        { dueAt: p["date"] < d ? d : p["date"], evidenceType: "note" },
      ),
    );
  } else if (type === "complaint") {
    if (!p["details"]) return "Describe the complaint";
    req = {
      id,
      type,
      title: `Parent complaint: ${p["details"].slice(0, 50)}`,
      payload: p,
      requester: by,
      createdAt: at,
      priority: "important",
      confidentiality: "normal",
      closed: false,
    };
    tasks.push(mk(`Resolve complaint and inform the parent`, "PARENT_SERVICE_LEAD"));
  } else if (type === "discount") {
    const pct = Number(p["percent"]);
    if (!p["studentId"] || !(pct > 0 && pct <= 100))
      return "Enter Student ID and a discount % (1–100)";
    const approverRole: RoleCode = pct > DISCOUNT_POLICY_PCT ? "CHAIRMAN" : "PRINCIPAL";
    req = {
      id,
      type,
      title: `Fee discount ${pct}% · ${p["studentId"]}`,
      payload: p,
      requester: by,
      createdAt: at,
      priority: "routine",
      confidentiality: "normal",
      approval: { status: "pending", approverRole },
    };
    notices = notify(
      { ...s, notices },
      approverRole,
      "action",
      `Discount to decide: ${req.title}`,
      id,
    );
  } else if (type === "warning") {
    const zt = p["severity"] === "zero_tolerance";
    if (!p["staffId"] || !p["details"]) return "Enter staff ID and what happened";
    if (zt && !(BREACHES as readonly string[]).includes(p["breach"] ?? ""))
      return "Choose the breach category";
    const since = new Date(Date.now() - 183 * 864e5).toISOString();
    const prior = s.requests.filter(
      (r) =>
        r.type === "warning" &&
        r.payload["staffId"] === p["staffId"] &&
        r.createdAt >= since &&
        r.approval?.status === "approved",
    ).length;
    p["priorWarnings"] = String(prior);
    const approverRole: RoleCode = zt || prior > 0 ? "CHAIRMAN" : "PRINCIPAL";
    req = {
      id,
      type,
      title: `${zt ? "Zero-tolerance" : prior ? "Final" : "First"} warning · ${p["staffId"]}`,
      payload: p,
      requester: by,
      createdAt: at,
      priority: zt ? "urgent" : "important",
      confidentiality: "restricted_hr",
      approval: { status: "pending", approverRole },
    };
    if (zt) {
      const plus = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
      tasks.push(
        mk("Record suspension (zero-tolerance)", "PRINCIPAL", {
          priority: "urgent",
          confidentiality: "restricted_hr",
        }),
      );
      tasks.push({
        ...mk("Reply to show-cause notice", "PRINCIPAL", {
          priority: "urgent",
          confidentiality: "restricted_hr",
          dueAt: plus(3),
        }),
        assignee: p["staffId"]!.toUpperCase(),
      });
      notices = notify(
        { ...s, notices },
        "CHAIRMAN",
        "urgent",
        `Zero-tolerance case: ${p["breach"]}`,
        id,
      );
    } else
      notices = notify(
        { ...s, notices },
        approverRole,
        "action",
        `Warning to decide: ${req.title}`,
        id,
      );
  } else {
    if (!p["details"]) return "Describe the concern";
    req = {
      id,
      type,
      title: "Child-safety concern",
      payload: p,
      requester: by,
      createdAt: at,
      priority: "urgent",
      confidentiality: "restricted_safety",
      ack: { status: "pending", toRole: "CHAIRMAN" },
    };
    tasks.push(
      mk("DSL review of safety concern", "PRINCIPAL", {
        priority: "urgent",
        confidentiality: "restricted_safety",
        title: "DSL review of safety concern",
      }),
    );
    notices = notify({ ...s, notices }, "PRINCIPAL", "urgent", "Child-safety concern reported", id);
    notices = notify({ ...s, notices }, "CHAIRMAN", "urgent", "Child-safety concern reported", id);
  }
  set((st) => ({
    ...st,
    requests: [req, ...st.requests],
    tasks: [...st.tasks, ...tasks],
    notices,
    audit: log(st, {
      entity: "Request",
      entityId: id,
      field: "created",
      oldValue: "",
      newValue: req.title,
      by,
    }),
  }));
  return null;
}

/** Approve / reject / return. Never automatic; reject and return need a comment. */
export function decide(
  id: string,
  by: string,
  decision: "approved" | "rejected" | "returned_for_change",
  comment = "",
): Res {
  const s = load();
  const r = s.requests.find((x) => x.id === id);
  if (!r?.approval) return "Nothing to decide";
  if (r.approval.status !== "pending") return "Already decided";
  if (!rolesOf(s, by).includes(r.approval.approverRole)) return "You cannot decide this request";
  if (r.requester === by) return "You cannot approve your own request";
  if (decision !== "approved" && !comment.trim()) return "Write a reason";
  set((st) => ({
    ...st,
    requests: st.requests.map((x) =>
      x.id === id
        ? {
            ...x,
            approval: {
              ...x.approval!,
              status: decision,
              by,
              at: nowIso(),
              comment: comment.trim() || undefined,
              hash: decision === "approved" ? hashOf(x.payload) : undefined,
            },
          }
        : x,
    ),
    audit: log(st, {
      entity: "Request",
      entityId: id,
      field: "approval_status",
      oldValue: "pending",
      newValue: decision,
      by,
      reason: comment.trim() || undefined,
    }),
  }));
  return null;
}
/** Edit a request; if an approved payload changes, approval goes back to pending. */
export function editRequest(id: string, by: string, payload: Record<string, string>): Res {
  const s = load();
  const r = s.requests.find((x) => x.id === id);
  if (!r) return "Not found";
  if (r.requester !== by) return "Only the requester can edit";
  const next = { ...r.payload, ...payload };
  const changed = Object.keys(next).filter((k) => next[k] !== r.payload[k]);
  if (!changed.length) return null;
  const reopen = r.approval && r.approval.status !== "pending" && r.approval.hash !== hashOf(next);
  set((st) => ({
    ...st,
    requests: st.requests.map((x) =>
      x.id === id
        ? {
            ...x,
            payload: next,
            approval:
              reopen || x.approval?.status === "returned_for_change"
                ? {
                    ...x.approval!,
                    status: "pending",
                    by: undefined,
                    at: undefined,
                    hash: undefined,
                  }
                : x.approval,
          }
        : x,
    ),
    audit: [
      ...st.audit,
      ...changed.map((k) => ({
        id: uid("AU"),
        entity: "Request",
        entityId: id,
        field: k,
        oldValue: r.payload[k] ?? "",
        newValue: next[k] ?? "",
        by,
        at: nowIso(),
      })),
    ],
  }));
  return null;
}
export function markSeen(id: string, by: string) {
  const s = load();
  const r = s.requests.find((x) => x.id === id);
  if (!r?.ack || r.ack.status !== "pending" || !rolesOf(s, by).includes(r.ack.toRole)) return;
  set((st) => ({
    ...st,
    requests: st.requests.map((x) =>
      x.id === id ? { ...x, ack: { ...x.ack!, status: "seen", seenAt: nowIso() } } : x,
    ),
    audit: log(st, {
      entity: "Request",
      entityId: id,
      field: "ack_status",
      oldValue: "pending",
      newValue: "seen",
      by,
    }),
  }));
}
/** Acknowledge never changes approval. */
export function acknowledge(id: string, by: string, comment = ""): Res {
  const s = load();
  const r = s.requests.find((x) => x.id === id);
  if (!r?.ack) return "Nothing to acknowledge";
  if (!rolesOf(s, by).includes(r.ack.toRole)) return "Not yours to acknowledge";
  if (r.ack.status === "acknowledged") return "Already acknowledged";
  set((st) => ({
    ...st,
    requests: st.requests.map((x) =>
      x.id === id
        ? {
            ...x,
            ack: {
              ...x.ack!,
              status: "acknowledged",
              seenAt: x.ack!.seenAt ?? nowIso(),
              ackAt: nowIso(),
              comment: comment.trim() || undefined,
            },
          }
        : x,
    ),
    audit: log(st, {
      entity: "Request",
      entityId: id,
      field: "ack_status",
      oldValue: r.ack!.status,
      newValue: "acknowledged",
      by,
      reason: comment.trim() || undefined,
    }),
  }));
  return null;
}

// ---------- visibility ----------
/** Restricted safety records: reporter, DSL and Chairman only; never the accused. */
export function canSee(s: State, empId: string, r: Request) {
  if (r.confidentiality === "restricted_hr") {
    const rs = rolesOf(s, empId);
    return (
      r.requester === empId ||
      rs.includes("CHAIRMAN") ||
      rs.includes("PRINCIPAL") ||
      r.payload["staffId"]?.toUpperCase() === empId.toUpperCase()
    );
  }
  if (r.confidentiality !== "restricted_safety") return true;
  if (r.payload["accusedId"] && r.payload["accusedId"].toUpperCase() === empId.toUpperCase())
    return false;
  return r.requester === empId || isDsl(s, empId) || rolesOf(s, empId).includes("CHAIRMAN");
}
export function canSeeTask(s: State, empId: string, t: Task) {
  if (t.confidentiality === "normal") return true;
  const r = t.requestId ? s.requests.find((x) => x.id === t.requestId) : undefined;
  return r
    ? canSee(s, empId, r) && (t.assignee === empId || rolesOf(s, empId).includes("CHAIRMAN"))
    : t.assignee === empId;
}
export function logOpen(entityId: string, by: string) {
  set((s) => ({
    ...s,
    audit: log(s, {
      entity: "Request",
      entityId,
      field: "opened_restricted",
      oldValue: "",
      newValue: "viewed",
      by,
    }),
  }));
}

// ---------- dashboards ----------
export function chairmanView(s: State, empId: string) {
  const roles = rolesOf(s, empId);
  const visible = s.requests.filter((r) => canSee(s, empId, r));
  const urgent = [
    ...visible
      .filter((r) => r.priority === "urgent" && !r.closed && r.ack?.status !== "acknowledged")
      .map((r) => ({ id: r.id, text: r.title, at: r.createdAt })),
    ...s.tasks
      .filter(
        (t) =>
          t.status === "blocked" &&
          t.blockedSince &&
          Date.now() - Date.parse(t.blockedSince) > 24 * 3600e3 &&
          t.confidentiality === "normal",
      )
      .map((t) => ({ id: t.id, text: `Blocked over 24h: ${t.title}`, at: t.blockedSince! })),
  ];
  const decisions = visible
    .filter((r) => r.approval?.status === "pending" && roles.includes(r.approval.approverRole))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const acks = visible.filter(
    (r) => r.ack && r.ack.status !== "acknowledged" && roles.includes(r.ack.toRole),
  );
  return { urgent, decisions, acks };
}
export function executionStats(s: State, from: string, to: string) {
  const ts = s.tasks.filter(
    (t) =>
      t.dueAt >= from &&
      t.dueAt <= to &&
      t.status !== "cancelled" &&
      t.confidentiality === "normal",
  );
  const doneN = ts.filter(done).length;
  return {
    total: ts.length,
    done: doneN,
    pct: ts.length ? Math.round((doneN / ts.length) * 100) : 0,
    overdue: ts.filter((t) => isOverdue(t)).length,
    blocked: ts.filter((t) => t.status === "blocked").length,
  };
}
export const workingDaysSince = (iso: string) => {
  let d = new Date(iso);
  let c = 0;
  const end = new Date();
  while (d < end) {
    d = new Date(d.getTime() + 864e5);
    if (d.getDay() !== 5 && d <= end) c++;
  }
  return c;
};

// ---------- role & JD admin (Principal edits, Chairman approves JD) ----------
const isAdmin = (s: State, by: string) =>
  rolesOf(s, by).some((r) => r === "CHAIRMAN" || r === "PRINCIPAL");
export function assignRole(
  by: string,
  a: {
    empId: string;
    role: RoleCode;
    scope: string;
    start: string;
    end?: string;
    acting?: boolean;
    dsl?: boolean;
  },
): Res {
  const s = load();
  if (!isAdmin(s, by)) return "Only the Chairman or Principal can assign posts";
  if (!a.empId.trim() || !a.start) return "Choose the person and start date";
  if (a.end && a.end < a.start) return "End date is before start date";
  const id = uid("RA");
  const clean = Object.fromEntries(
    Object.entries({
      ...a,
      empId: a.empId.trim().toUpperCase(),
      scope: a.scope.trim() || "SCHOOL",
    }).filter(([, v]) => v !== undefined && v !== ""),
  ) as unknown as Assignment;
  set((st) => ({
    ...st,
    assignments: [...st.assignments, { ...clean, id }],
    audit: log(st, {
      entity: "RoleAssignment",
      entityId: id,
      field: "created",
      oldValue: "",
      newValue: `${clean.empId} → ${a.role}${a.acting ? " (acting)" : ""}`,
      by,
    }),
  }));
  return null;
}
/** Ending an assignment keeps the row (history); open tasks move to the new holder or line manager. */
export function endAssignment(id: string, by: string, end = today()): Res {
  const s = load();
  if (!isAdmin(s, by)) return "Only the Chairman or Principal can end posts";
  const a = s.assignments.find((x) => x.id === id);
  if (!a) return "Not found";
  set((st) => {
    const assignments = st.assignments.map((x) => (x.id === id ? { ...x, end } : x));
    const next = { ...st, assignments };
    const tomorrow = new Date(Date.parse(end) + 864e5).toISOString().slice(0, 10);
    const heir =
      holderOf(next, a.role, tomorrow) ??
      holderOf(next, managerRoleOf(next, a.role) ?? "CHAIRMAN", tomorrow);
    return {
      ...next,
      tasks: st.tasks.map((t) =>
        t.assignee === a.empId &&
        t.role === a.role &&
        !["submitted", "verified", "cancelled"].includes(t.status) &&
        heir
          ? { ...t, assignee: heir }
          : t,
      ),
      audit: log(st, {
        entity: "RoleAssignment",
        entityId: id,
        field: "end",
        oldValue: a.end ?? "",
        newValue: end,
        by,
      }),
    };
  });
  return null;
}
export function addTemplate(by: string, t: Omit<Template, "id">): Res {
  const s = load();
  if (!isAdmin(s, by)) return "Only the Chairman or Principal can edit JD tasks";
  if (!t.name.trim() || !t.expected.trim()) return "Enter task name and expected result";
  const id = uid("TT");
  const clean = Object.fromEntries(
    Object.entries({ ...t, name: t.name.trim(), expected: t.expected.trim() }).filter(
      ([, v]) => v !== undefined && v !== "",
    ),
  ) as unknown as Template;
  set((st) => ({
    ...st,
    templates: [...st.templates, { ...clean, id }],
    audit: log(st, {
      entity: "TaskTemplate",
      entityId: id,
      field: "created",
      oldValue: "",
      newValue: t.name.trim(),
      by,
    }),
  }));
  return null;
}
/** Retire, never delete: old tasks stay linked to the old template. */
export function retireTemplate(id: string, by: string): Res {
  const s = load();
  if (!isAdmin(s, by)) return "Only the Chairman or Principal can edit JD tasks";
  set((st) => ({
    ...st,
    templates: st.templates.map((t) => (t.id === id ? { ...t, retired: true } : t)),
    audit: log(st, {
      entity: "TaskTemplate",
      entityId: id,
      field: "retired",
      oldValue: "false",
      newValue: "true",
      by,
    }),
  }));
  return null;
}

// ---------- safeguarding (DSL) case log ----------
export const SEVERITIES = ["Low", "Medium", "High", "Immediate danger"] as const;
/** Adds a DSL action note (and optional severity / follow-up date); closing needs an outcome. DSL or Chairman only. */
export function updateSafetyCase(
  id: string,
  by: string,
  u: { action: string; severity?: string; followUp?: string; close?: boolean },
): Res {
  const s = load();
  const r = s.requests.find((x) => x.id === id && x.type === "incident");
  if (!r) return "Case not found";
  if (!(isDsl(s, by) || rolesOf(s, by).includes("CHAIRMAN")))
    return "Only the DSL or Chairman can update safety cases";
  if (r.closed) return "Case is already closed";
  const action = u.action.trim();
  if (action.length < 5) return "Write the action taken (at least 5 characters)";
  if (u.severity && !(SEVERITIES as readonly string[]).includes(u.severity))
    return "Choose a valid severity";
  const n = Object.keys(r.payload).filter((k) => k.startsWith("action_")).length + 1;
  const payload: Record<string, string> = {
    ...r.payload,
    [`action_${n}`]: `${nowIso()} · ${by} · ${action}`,
  };
  if (u.severity) payload["severity"] = u.severity;
  if (u.followUp) payload["followUp"] = u.followUp;
  set((st) => ({
    ...st,
    requests: st.requests.map((x) => (x.id === id ? { ...x, payload, closed: !!u.close } : x)),
    audit: log(st, {
      entity: "Request",
      entityId: id,
      field: u.close ? "case_closed" : "dsl_action",
      oldValue: "",
      newValue: action,
      by,
    }),
  }));
  return null;
}
