// Pure workflow rules (Batch 4). No database, no I/O: the server (workflow.server.ts) calls these
// inside its transaction, and the DB CHECKs repeat the enum lists below. Keep the role list in step
// with ROLES in workflow-store.ts (the browser demo copy).

export const WF_ROLES = [
  { code: "CHAIRMAN", reportsTo: null },
  { code: "PRINCIPAL", reportsTo: "CHAIRMAN" },
  { code: "SECTION_HEAD", reportsTo: "PRINCIPAL" },
  { code: "HEAD_OF_HIFZ", reportsTo: "PRINCIPAL" },
  { code: "RESIDENTIAL_SUPERVISOR", reportsTo: "PRINCIPAL" },
  { code: "ADMIN_OFFICER", reportsTo: "PRINCIPAL" },
  { code: "ACCOUNTS_OFFICER", reportsTo: "PRINCIPAL" },
  { code: "PARENT_SERVICE_LEAD", reportsTo: "PRINCIPAL" },
  { code: "CLASS_TEACHER", reportsTo: "SECTION_HEAD" },
  { code: "SUBJECT_TEACHER", reportsTo: "SECTION_HEAD" },
  { code: "HIFZ_TEACHER", reportsTo: "HEAD_OF_HIFZ" },
  { code: "QUALITY_REVIEWER", reportsTo: "CHAIRMAN" },
] as const;
export type WfRole = (typeof WF_ROLES)[number]["code"];
export const WF_ROLE_CODES: readonly string[] = WF_ROLES.map((r) => r.code);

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

export interface RequestVisibility {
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
  switch (r.confidentiality) {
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
