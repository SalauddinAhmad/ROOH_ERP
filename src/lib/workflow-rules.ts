// Pure workflow rules (Batch 4). No database, no I/O: the server (workflow*.server.ts) calls these
// inside its transaction, the DB CHECKs repeat the enum lists below, and the screens use the same
// read-only selectors on what the server sent.

export const WF_ROLES = [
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
export type WfRole = (typeof WF_ROLES)[number]["code"];
export const WF_ROLE_CODES: readonly string[] = WF_ROLES.map((r) => r.code);
export const roleName = (code: string) => WF_ROLES.find((r) => r.code === code)?.name ?? code;

/** The app super_admin may fill only these two posts, so an empty school can be set up. */
export const BOOTSTRAP_ROLES: readonly string[] = ["CHAIRMAN", "PRINCIPAL"];

/** Which posts this person may assign or end: the Chairman and Principal all, the owner login two. */
export function assignableRoles(roles: readonly string[], appRole: string): readonly string[] {
  if (roles.includes("CHAIRMAN") || roles.includes("PRINCIPAL")) return WF_ROLE_CODES;
  return appRole === "super_admin" ? BOOTSTRAP_ROLES : [];
}

export const TASK_STATUSES = [
  "open",
  "in_progress",
  "blocked",
  "submitted",
  "returned",
  "verified",
  "cancelled",
] as const;
export const ACK_STATUSES = ["none", "pending", "seen", "acknowledged"] as const;
export const APPROVAL_STATUSES = [
  "none",
  "pending",
  "approved",
  "rejected",
  "returned_for_change",
] as const;
export const EVIDENCE_TYPES = [
  "none",
  "note",
  "checklist",
  "number",
  "file",
  "linked_record",
] as const;
export const PRIORITIES = ["routine", "important", "urgent"] as const;
export const CONFIDENTIALITIES = [
  "normal",
  "restricted_hr",
  "restricted_finance",
  "restricted_safety",
] as const;
export const REQUEST_TYPES = [
  "absence",
  "leave",
  "purchase",
  "complaint",
  "incident",
  "discount",
  "warning",
] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

export const DISCOUNT_POLICY_PCT = 20;
export const LEAVE_POLICY_DAYS = 3;
export const WARNING_LOOKBACK_DAYS = 183;
export const BREACHES = [
  "corporal_punishment",
  "child_abuse",
  "concealment",
  "financial_dishonesty",
  "falsification",
  "unapproved_purchase",
  "retaliation",
] as const;

/** The line manager role: walk reports_to until a role has a holder (vacant posts roll up). */
export function managerRoleOf(role: string, holders: ReadonlySet<string>): WfRole | null {
  let next = WF_ROLES.find((r) => r.code === role)?.reportsTo ?? null;
  while (next && !holders.has(next)) {
    next = WF_ROLES.find((r) => r.code === next)?.reportsTo ?? null;
  }
  return (next as WfRole | null) ?? null;
}

/** Evidence before submit: a task that needs evidence cannot be submitted with an empty value. */
export function submitProblem(
  task: { evidenceRequired: boolean; evidenceType: string },
  value: string,
): string | null {
  const v = value.trim();
  if (task.evidenceRequired && !v) return "This task needs evidence before it can be submitted";
  if (task.evidenceType === "number" && v && Number.isNaN(Number(v))) return "Enter a number";
  return null;
}

/** Who must approve a request, and why it is refused when the input is not valid. */
export function approverFor(
  type: RequestType,
  payload: Record<string, string>,
  requesterRole: string,
  holders: ReadonlySet<string>,
  priorApprovedWarnings: number,
): { approverRole: WfRole } | { problem: string } {
  const manager = managerRoleOf(requesterRole, holders) ?? "PRINCIPAL";
  if (type === "purchase") {
    if (!payload["item"] || !payload["amount"] || !(Number(payload["amount"]) > 0))
      return { problem: "Enter item and a valid amount" };
    return { approverRole: "CHAIRMAN" };
  }
  if (type === "leave") {
    const days = Number(payload["days"]);
    if (!payload["from"] || !(days > 0))
      return { problem: "Enter the start date and number of days" };
    return { approverRole: days > LEAVE_POLICY_DAYS ? "CHAIRMAN" : manager };
  }
  if (type === "discount") {
    const pct = Number(payload["percent"]);
    if (!payload["studentId"] || !(pct > 0 && pct <= 100))
      return { problem: "Enter Student ID and a discount % (1–100)" };
    return { approverRole: pct > DISCOUNT_POLICY_PCT ? "CHAIRMAN" : "PRINCIPAL" };
  }
  if (type === "warning") {
    const zeroTolerance = payload["severity"] === "zero_tolerance";
    if (!payload["staffId"] || !payload["details"])
      return { problem: "Enter staff ID and what happened" };
    if (zeroTolerance && !(BREACHES as readonly string[]).includes(payload["breach"] ?? ""))
      return { problem: "Choose the breach category" };
    return {
      approverRole: zeroTolerance || priorApprovedWarnings > 0 ? "CHAIRMAN" : "PRINCIPAL",
    };
  }
  throw new Error(`no approver rule for ${type}`);
}

/** App roles (employees.role) that may see restricted finance records, besides the workflow roles. */
export const FINANCE_APP_ROLES = ["super_admin", "head_accountant", "accountant"] as const;

/** True when the request is about this person (the staff member warned, or the accused). */
export const isAbout = (payload: Record<string, string>, empId: string) =>
  [payload["staffId"], payload["accusedId"]].some(
    (id) => !!id && id.toUpperCase() === empId.toUpperCase(),
  );

export interface RequestVisibility {
  type?: string;
  confidentiality: string;
  requesterId: string;
  approverRole: string | null;
  payload: Record<string, string>;
}
export interface Viewer {
  empId: string;
  roles: readonly string[];
  dsl: boolean;
  /** True when the viewer's app role is in FINANCE_APP_ROLES. */
  finance: boolean;
}

/**
 * Who may read a request. Fails closed: an unknown confidentiality value is hidden.
 * - normal: everyone signed in.
 * - restricted_hr: requester, approver, Chairman, Principal, and the staff member it is about.
 * - restricted_finance: requester, approver, Chairman, Accounts Officer, finance app roles.
 * - restricted_safety: requester, DSL, Chairman. The accused never sees it.
 */
export function canSeeRequest(r: RequestVisibility, viewer: Viewer): boolean {
  const me = viewer.empId.toUpperCase();
  const mine = r.requesterId === viewer.empId;
  const approves = !!r.approverRole && viewer.roles.includes(r.approverRole);
  const chairman = viewer.roles.includes("CHAIRMAN");
  // A discount names a student's fee concession, also one saved before it was marked restricted.
  switch (r.type === "discount" ? "restricted_finance" : r.confidentiality) {
    case "normal":
      return true;
    case "restricted_hr":
      return (
        mine ||
        approves ||
        chairman ||
        viewer.roles.includes("PRINCIPAL") ||
        (r.payload["staffId"] ?? "").toUpperCase() === me
      );
    case "restricted_finance":
      return (
        mine || approves || chairman || viewer.finance || viewer.roles.includes("ACCOUNTS_OFFICER")
      );
    case "restricted_safety":
      if ((r.payload["accusedId"] ?? "").toUpperCase() === me) return false;
      return mine || viewer.dsl || chairman;
    default:
      return false;
  }
}

// ---------- shapes the server sends ----------

/** Tasks that finish themselves when the record already exists in another module. */
export const AUTO_CHECKS = ["student_attendance", "diary"] as const;
export type AutoCheck = (typeof AUTO_CHECKS)[number];
export const AUTO_LABEL: Record<AutoCheck, string> = {
  student_attendance: "attendance",
  diary: "class diary",
};
export const SEVERITIES = ["Low", "Medium", "High", "Immediate danger"] as const;

/** The standard routine tasks. They are added once; a retired one stays retired. */
export const SEED_TEMPLATES = [
  {
    id: "TT-1",
    role: "CLASS_TEACHER",
    name: "Confirm student attendance",
    expected: "Attendance recorded for the class before 1st period ends",
    evidenceType: "linked_record",
    evidenceRequired: false,
    reviewerRole: null,
    autoCheck: "student_attendance",
  },
  {
    id: "TT-2",
    role: "CLASS_TEACHER",
    name: "Update guardian diary",
    expected: "Diary note written for today's class",
    evidenceType: "note",
    evidenceRequired: true,
    reviewerRole: "SECTION_HEAD",
    autoCheck: "diary",
  },
  {
    id: "TT-3",
    role: "ADMIN_OFFICER",
    name: "Check staff attendance & substitutes",
    expected: "Late/absent list checked and substitutes arranged",
    evidenceType: "number",
    evidenceRequired: true,
    reviewerRole: "PRINCIPAL",
    autoCheck: null,
  },
  {
    id: "TT-4",
    role: "ACCOUNTS_OFFICER",
    name: "Daily cash reconciliation",
    expected: "Cash book matches the day's receipts",
    evidenceType: "number",
    evidenceRequired: true,
    reviewerRole: "PRINCIPAL",
    autoCheck: null,
  },
  {
    id: "TT-5",
    role: "PRINCIPAL",
    name: "Walk-through & classroom observation",
    expected: "At least one class observed with a short note",
    evidenceType: "note",
    evidenceRequired: true,
    reviewerRole: null,
    autoCheck: null,
  },
] as const;

/** Weekly tasks fall on Sunday. `day` is YYYY-MM-DD. */
export const runsOn = (frequency: string, day: string) =>
  frequency !== "weekly" || new Date(`${day}T00:00:00Z`).getUTCDay() === 0;

export interface WfAssignmentView {
  id: string;
  empId: string;
  role: string;
  scope: string;
  startsOn: string;
  endsOn: string | null;
  acting: boolean;
  dsl: boolean;
}
export interface WfTemplateView {
  id: string;
  role: string;
  name: string;
  expected: string;
  frequency: string;
  evidenceType: string;
  evidenceRequired: boolean;
  reviewerRole: string | null;
  autoCheck: string | null;
  retired: boolean;
}
export interface WfTaskView {
  id: string;
  requestId: string | null;
  title: string;
  expected: string;
  role: string;
  assigneeId: string;
  dueOn: string;
  priority: string;
  confidentiality: string;
  status: string;
  note: string;
  blockedReason: string | null;
  blockedTold: string | null;
  blockedSince: string | null;
  reviewerRole: string | null;
  reviewComment: string | null;
  evidenceType: string;
  evidenceRequired: boolean;
  source: string;
  evidence: { value: string; at: string }[];
}
export interface WfRequestView {
  id: string;
  type: string;
  title: string;
  /** Empty for child-safety cases: their details are read only through the safeguarding list. */
  payload: Record<string, string>;
  requesterId: string;
  priority: string;
  confidentiality: string;
  approverRole: string | null;
  approvalStatus: string;
  ackToRole: string | null;
  ackStatus: string;
  closed: boolean;
  createdAt: string;
}
export interface WfPersonView {
  id: string;
  name: string;
  department: string;
  active: boolean;
}
export interface WfAuditView {
  id: number;
  entity: string;
  entityId: string;
  field: string;
  oldValue: string;
  newValue: string;
  /** Employee ID, or "system" for an automatic completion. */
  by: string;
  at: string;
  reason: string;
}
export interface WorkflowData {
  me: string;
  today: string;
  roles: string[];
  dsl: boolean;
  /** Sees the school's tasks: Chairman, Principal, Quality Reviewer or the owner login. */
  overseer: boolean;
  canAssign: string[];
  canEditTemplates: boolean;
  openIncidents: number;
  /**
   * Names for the Employee IDs on these screens. Who may assign posts or oversees the school gets
   * every employee; everyone else only the people named in what they were sent.
   */
  people: WfPersonView[];
  /** True when older school-wide tasks were left out; the viewer's own are always complete. */
  tasksTruncated: boolean;
  assignments: WfAssignmentView[];
  templates: WfTemplateView[];
  tasks: WfTaskView[];
  requests: WfRequestView[];
}
export interface UrgentAlert {
  id: string;
  text: string;
}

// ---------- read-only selectors for the screens ----------

export const isActiveOn = (a: { startsOn: string; endsOn: string | null }, day: string) =>
  a.startsOn <= day && (!a.endsOn || a.endsOn >= day);
const holdersOn = (assignments: WfAssignmentView[], day: string) =>
  new Set(assignments.filter((a) => isActiveOn(a, day)).map((a) => a.role));

export const isOverdue = (t: Pick<WfTaskView, "dueOn" | "status">, day: string) =>
  t.dueOn < day && !["submitted", "verified", "cancelled"].includes(t.status);
const isDone = (t: WfTaskView) =>
  t.status === "verified" || (t.status === "submitted" && !t.reviewerRole);

/** Tasks a reviewer should look at (own roles, plus vacant reviewer roles that roll up to them). */
export function reviewQueue(data: WorkflowData): WfTaskView[] {
  const holders = holdersOn(data.assignments, data.today);
  return data.tasks.filter(
    (t) =>
      t.status === "submitted" &&
      !!t.reviewerRole &&
      t.assigneeId !== data.me &&
      (data.roles.includes(t.reviewerRole) ||
        (!holders.has(t.reviewerRole) &&
          data.roles.includes(managerRoleOf(t.role, holders) ?? "CHAIRMAN"))),
  );
}

export function chairmanView(data: WorkflowData, now: number = Date.now()) {
  const urgent = [
    ...data.requests
      .filter(
        (r) =>
          r.priority === "urgent" &&
          !r.closed &&
          r.ackStatus !== "acknowledged" &&
          (r.approvalStatus === "none" || r.approvalStatus === "pending"),
      )
      .map((r) => ({ id: r.id, text: r.title, at: r.createdAt })),
    ...data.tasks
      .filter(
        (t) =>
          t.status === "blocked" &&
          t.blockedSince &&
          now - Date.parse(t.blockedSince) > 24 * 3600e3 &&
          t.confidentiality === "normal",
      )
      .map((t) => ({ id: t.id, text: `Blocked over 24h: ${t.title}`, at: t.blockedSince! })),
  ];
  const decisions = data.requests
    .filter(
      (r) =>
        r.approvalStatus === "pending" &&
        !!r.approverRole &&
        data.roles.includes(r.approverRole) &&
        r.requesterId !== data.me &&
        !isAbout(r.payload, data.me),
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const acks = data.requests.filter(
    (r) => r.ackToRole && r.ackStatus !== "acknowledged" && data.roles.includes(r.ackToRole),
  );
  return { urgent, decisions, acks };
}

export function executionStats(tasks: WfTaskView[], from: string, to: string, day: string) {
  const ts = tasks.filter(
    (t) =>
      t.dueOn >= from &&
      t.dueOn <= to &&
      t.status !== "cancelled" &&
      t.confidentiality === "normal",
  );
  const done = ts.filter(isDone).length;
  return {
    total: ts.length,
    done,
    pct: ts.length ? Math.round((done / ts.length) * 100) : 0,
    overdue: ts.filter((t) => isOverdue(t, day)).length,
    blocked: ts.filter((t) => t.status === "blocked").length,
  };
}

/** Days since `iso`, not counting Fridays. */
export function workingDaysSince(iso: string, now: Date = new Date()): number {
  let d = new Date(iso);
  let count = 0;
  while (d < now) {
    d = new Date(d.getTime() + 864e5);
    if (d.getDay() !== 5 && d <= now) count++;
  }
  return count;
}
