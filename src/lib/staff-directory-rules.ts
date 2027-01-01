// Pure rules for the staff directory on the server. No database here, so they are tested directly.
// The directory record is the full HR file of one person, without the login fields (those live in
// the employees columns and are changed only by the login functions).
import type { Employee, LeaveType, Role } from "./staff-data";
import { isRole, ROLE_LABEL } from "./hr-store";
import { EMPLOYEE_ID_PATTERN } from "./staff-account-rules";
import { grantRoleProblem, holderRoleProblem } from "./role-grant-rules";

/** What the server holds about one person: only the fields actually saved, never defaults. */
export type ServerStaffRecord = Partial<StaffRecord> & Pick<StaffRecord, "id" | "role" | "name">;

/**
 * The browser copy of one person after the server's values are applied. A field the server holds
 * replaces the browser value; a field it does not hold keeps the browser value. `loginActive` comes
 * from the server only when the person has a login (`serverLoginActive` given). The password is
 * never taken from the server.
 */
export function mergeServerStaff(
  known: Employee | undefined,
  server: ServerStaffRecord,
  serverLoginActive?: boolean,
): Employee {
  const base: Employee = known ?? {
    ...defaultStaffRecord(server.id, server.role),
    designation: ROLE_LABEL[server.role],
    password: "",
    loginActive: true,
  };
  return {
    ...base,
    ...server,
    ...(serverLoginActive === undefined ? {} : { loginActive: serverLoginActive }),
  };
}

/** A new person's ID must follow the same rule as a login's ID (3–20 letters, digits or dashes). */
export function directoryIdProblem(id: string): string | null {
  return EMPLOYEE_ID_PATTERN.test(id) ? null : "Employee ID must be 3–20 letters, digits or dashes";
}

/** Everything a manager edits about a person. Login fields are not part of it. */
export type StaffRecord = Omit<
  Employee,
  "password" | "passwordHash" | "loginActive" | "authVersion"
>;

/** A full record may carry a photo (240 px JPEG as base64) and checklists, so the cap is generous. */
export const RECORD_MAX_CHARS = 262144;

const EMPLOYEE_TYPES = ["Academic", "Admin", "Support Staff"];
const PROOFS = ["check", "note", "file"];
const LEAVE_KEYS: LeaveType[] = ["Annual", "Special", "Short", "Early"];
const TEXT_KEYS: (keyof StaffRecord)[] = [
  "phone",
  "email",
  "workingHours",
  "designation",
  "department",
  "reportsTo",
  "joined",
  "jobSummary",
];

/** Default values for a new record, so a partly filled server profile still gives a full record. */
export function defaultStaffRecord(id: string, role: Role = "teacher"): StaffRecord {
  return {
    id,
    role,
    employeeType: "Academic",
    phone: "",
    email: "",
    workingHours: "08:00-16:00",
    leaveQuota: { Annual: 14, Special: 5, Short: 6, Early: 6 },
    name: "",
    designation: "",
    department: "",
    reportsTo: "",
    joined: "",
    jobSummary: "",
    responsibilities: [],
    checklist: [],
    kpis: [],
    history: [],
  };
}

/** Removes the login-only fields before a browser employee is sent to the server. */
export function toStaffRecord(e: Employee): StaffRecord {
  const {
    password: _password,
    passwordHash: _hash,
    loginActive: _active,
    authVersion: _v,
    ...rest
  } = e;
  return rest;
}

const isStr = (v: unknown) => typeof v === "string";
const isStrList = (v: unknown) => Array.isArray(v) && v.every(isStr);

type Checkable = Partial<Record<keyof StaffRecord | "profile", unknown>>;

function checklistItemOk(c: unknown): boolean {
  if (typeof c !== "object" || c === null) return false;
  const x = c as Partial<Record<"id" | "title" | "proof", unknown>>;
  return isStr(x.id) && isStr(x.title) && PROOFS.includes(x.proof as string);
}

/** Checks the shape and size of a record before it is saved. Returns the problem in English, or null. */
export function staffRecordProblem(input: unknown): string | null {
  if (typeof input !== "object" || input === null || Array.isArray(input))
    return "Staff record must be an object";
  const r = input as Checkable;
  if (!isStr(r.id) || r.id === "") return "Employee ID is required";
  if (!isStr(r.name)) return "Name must be text";
  if (typeof r.role !== "string" || !isRole(r.role)) return "Unknown role";
  for (const k of TEXT_KEYS) if (!isStr(r[k])) return `${k} must be text`;
  if (!EMPLOYEE_TYPES.includes(r.employeeType as string)) return "Unknown employee type";
  if (!isStrList(r.responsibilities)) return "Responsibilities must be a list of text";
  if (!Array.isArray(r.history) || !r.history.every((n) => typeof n === "number"))
    return "History must be a list of numbers";
  if (!Array.isArray(r.kpis)) return "KPIs must be a list";
  if (!Array.isArray(r.checklist) || !r.checklist.every(checklistItemOk))
    return "Checklist items are not valid";
  const q = r.leaveQuota as Partial<Record<LeaveType, unknown>> | undefined;
  if (!q || typeof q !== "object" || !LEAVE_KEYS.every((k) => typeof q[k] === "number"))
    return "Leave quota is not valid";
  if (r.profile !== undefined && (typeof r.profile !== "object" || r.profile === null))
    return "Profile must be an object";
  if (JSON.stringify(r).length > RECORD_MAX_CHARS) return "Staff record is too large";
  return null;
}

/** A role change is allowed only if the actor may grant the new role and may touch the current one. */
export function roleChangeProblem(
  actor: { employeeId: string; role: string },
  target: { employeeId: string; role: string },
  newRole: string,
): string | null {
  if (!isRole(newRole)) return "Unknown role";
  if (actor.employeeId === target.employeeId) return "You cannot change your own role";
  if ((newRole === "super_admin" || target.role === "super_admin") && actor.role !== "super_admin")
    return "Only a Super Admin can change a Super Admin role";
  return grantRoleProblem(actor.role, newRole) ?? holderRoleProblem(actor.role, target.role);
}

/**
 * Turning a login off or on. A person cannot switch off their own login. Turning one back on lets
 * the old password work again, so it follows the Super Admin-only rule; turning off does not.
 */
export function loginToggleProblem(
  actor: { employeeId: string; role: string },
  target: { employeeId: string; role: string },
  active: boolean,
): string | null {
  if (actor.employeeId === target.employeeId) return "You cannot switch off your own login";
  if (target.role === "super_admin" && actor.role !== "super_admin")
    return "Only a Super Admin can change a Super Admin login";
  return active ? holderRoleProblem(actor.role, target.role) : null;
}
