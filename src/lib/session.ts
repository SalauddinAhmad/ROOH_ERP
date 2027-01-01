// Who is signed in in this browser. Two kinds of staff login share these keys:
// - server login: made and re-checked by the central database (auth.functions.ts), marked with STAFF_SERVER_KEY;
// - browser login: kept only until every staff member has a server account.
// The guardian/student portal login is still browser only.
import { useEffect, useMemo, useState } from "react";
import type { Student } from "./portal-data";
import type { Employee } from "./staff-data";
import { getEmployee, hr, useHR } from "./hr-store";
import { portalFeeItems, useFees } from "./fee-store";
import { fullName, useStudents } from "./student-store";
import { classKey, useAcademics, type Mark } from "./academic-store";
import { canUsePortal, useGuardians } from "./guardian-store";
import { getSettings, useSettings } from "./settings-store";
import type { StaffIdentity } from "./auth.server";

const KEY = "rooh-portal-student";
const STAFF_KEY = "rooh-staff-employee";
const STAFF_VERSION_KEY = "rooh-staff-session-version";
/** Set when the central server made this login; browser-only logins do not have it. */
const STAFF_SERVER_KEY = "rooh-staff-server-login";

const clearStaffKeys = () => {
  for (const k of [STAFF_KEY, STAFF_VERSION_KEY, STAFF_SERVER_KEY]) localStorage.removeItem(k);
};

/** Guardian login. One browser holds one login, so an earlier staff login ends. */
export function saveSession(id: string) {
  clearStaffKeys();
  localStorage.setItem(KEY, id);
}
/** False when this login is turned off in this browser. */
export function saveStaffSession(id: string): boolean {
  const employee = getEmployee(id);
  if (
    !employee ||
    employee.loginActive === false ||
    getSettings().users.find((u) => u.empId === id)?.active === false
  )
    return false;
  writeStaffKeys(id, employee);
  return true;
}
function writeStaffKeys(id: string, employee: Employee) {
  localStorage.removeItem(KEY);
  localStorage.setItem(STAFF_KEY, id);
  localStorage.setItem(STAFF_VERSION_KEY, String(employee.authVersion ?? 0));
  localStorage.removeItem(STAFF_SERVER_KEY);
}
/**
 * Login made by the central server: also covers staff this browser has never seen. The server has
 * checked that the login is on, so this browser's own on/off flags are not consulted.
 */
export function saveServerStaffSession(employee: StaffIdentity): boolean {
  hr.syncServerStaff(employee, { signedIn: true });
  const known = getEmployee(employee.employeeId);
  if (!known) return false;
  writeStaffKeys(employee.employeeId, known);
  localStorage.setItem(STAFF_SERVER_KEY, "1");
  return true;
}
export const isServerSession = () => localStorage.getItem(STAFF_SERVER_KEY) === "1";
/** Browser storage is shared by all tabs: another tab may have signed out or signed in as someone else. */
export const ownsStaffSession = (id: string) => localStorage.getItem(STAFF_KEY) === id;
/** Ends this person's login only; a newer login made in another tab is left alone. */
export function endStaffSession(id: string) {
  if (ownsStaffSession(id)) clearStaffKeys();
}
export type ServerSession =
  { status: "ok"; employee: StaffIdentity } | { status: "signed-out" | "no-db" | "error" };
/** A server login ends when the server no longer knows it, or knows someone else. An outage does not end it. */
export const serverSessionEnded = (me: ServerSession, employeeId: string) =>
  me.status === "signed-out" || (me.status === "ok" && me.employee.employeeId !== employeeId);
/** Applies the server's answer to this tab's login. Returns false when the tab must go back to the login page. */
export function applyServerCheck(me: ServerSession, id: string): boolean {
  if (!ownsStaffSession(id)) return false;
  if (!isServerSession()) {
    // Server logins made before the mark existed get it here; a browser-only login stays as it is.
    if (me.status !== "ok" || me.employee.employeeId !== id) return true;
    localStorage.setItem(STAFF_SERVER_KEY, "1");
  }
  if (serverSessionEnded(me, id)) {
    endStaffSession(id);
    return false;
  }
  if (me.status === "ok") hr.syncServerStaff(me.employee, { signedIn: true });
  return true;
}
export function clearSession() {
  localStorage.removeItem(KEY);
  clearStaffKeys();
}

/** The ID signed in here. Turns null when another tab signs out or signs in as someone else. */
function useStoredId(key: string): string | null | undefined {
  const [id, setId] = useState<string | null | undefined>(undefined);
  useEffect(() => setId(localStorage.getItem(key)), [key]);
  useEffect(() => {
    if (!id) return;
    const leave = () => {
      if (localStorage.getItem(key) !== id) setId(null);
    };
    window.addEventListener("storage", leave);
    window.addEventListener("focus", leave);
    return () => {
      window.removeEventListener("storage", leave);
      window.removeEventListener("focus", leave);
    };
  }, [key, id]);
  return id;
}

/**
 * The signed-in student, built live from the staff side's records (Student List,
 * Attendance, Class teacher, Fees). Undefined while loading, null when signed out.
 */
export function useStudent(): Student | null | undefined {
  const id = useStoredId(KEY);
  const all = useStudents((s) => s.students);
  const logins = useGuardians((s) => s.logins);
  // Also closes a portal that is already open when the office turns the login off.
  // `all` and `logins` are what canUsePortal reads, so a change in either checks again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const allowed = useMemo(() => !!id && canUsePortal(id), [id, all, logins]);
  useEffect(() => {
    if (id && !allowed && localStorage.getItem(KEY) === id) localStorage.removeItem(KEY);
  }, [id, allowed]);
  const attendance = useAcademics((s) => s.attendance);
  const classStaff = useAcademics((s) => s.staff);
  const employees = useHR((s) => s.employees);
  const fees = useFees((st) => st);
  return useMemo(() => {
    if (id === undefined) return undefined;
    const r = allowed ? all.find((x) => x.id === id) : undefined;
    if (!r) return null;
    const mates = all
      .filter(
        (x) => x.status === "Active" && x.className === r.className && x.section === r.section,
      )
      .sort((a, b) => a.id.localeCompare(b.id));
    const prefix = `${classKey(r.className, r.section)}|`;
    const days: { date: string; mark: Mark }[] = Object.entries(attendance)
      .filter(([k, m]) => k.startsWith(prefix) && m[r.id])
      .map(([k, m]) => ({ date: k.slice(prefix.length), mark: m[r.id]! }))
      .sort((a, b) => b.date.localeCompare(a.date));
    const teacherId = classStaff.find((c) => c.key === classKey(r.className, r.section))?.teacherId;
    const x = r.profile?.extra;
    return {
      id: r.id,
      name: fullName(r),
      className: r.className,
      section: r.section,
      roll: mates.findIndex((m) => m.id === r.id) + 1,
      session: r.session,
      campus: "",
      house: r.house,
      dob: r.dob,
      gender: r.gender,
      bloodGroup: x?.bloodGroup ?? "",
      father: r.fatherName,
      fatherPhone: r.fatherPhone,
      mother: r.motherName,
      motherPhone: r.motherPhone,
      address: r.address,
      classTeacher: employees.find((e) => e.id === teacherId)?.name ?? "",
      attendance: {
        present: days.filter((d) => d.mark === "P").length,
        absent: days.filter((d) => d.mark === "A").length,
        late: days.filter((d) => d.mark === "L").length,
      },
      attendanceDays: days,
      photo: r.photo,
      placeOfBirth: r.profile?.placeOfBirth ?? "",
      nationality: r.nationality,
      religion: r.religion,
      guardianName: x?.guardianName ?? "",
      guardianPhone: x?.guardianPhone ?? "",
      admittedOn: r.admittedOn,
      fees: portalFeeItems(r.id, fees),
      graceDays: fees.settings.graceDays,
    } satisfies Student;
  }, [id, allowed, all, attendance, classStaff, employees, fees]);
}

/**
 * The rule for an open staff login. A server login is ended by the server (applyServerCheck). A
 * browser login needs the account on, and its password unchanged since signing in.
 */
function loginStillValid(
  employee: Employee | null | undefined,
  account: { active: boolean } | undefined,
): boolean {
  if (!employee) return false;
  if (isServerSession()) return true;
  return (
    account?.active !== false &&
    employee.loginActive !== false &&
    Number(localStorage.getItem(STAFF_VERSION_KEY) ?? 0) === (employee.authVersion ?? 0)
  );
}
export const staffSessionValid = (id: string): boolean =>
  loginStillValid(
    getEmployee(id),
    getSettings().users.find((u) => u.empId === id),
  );

export function useEmployee(): Employee | null | undefined {
  const id = useStoredId(STAFF_KEY);
  // Subscribe to the store so edits made by HR/Admin show up immediately.
  const emp = useHR((s) => (id ? (s.employees.find((e) => e.id === id) ?? null) : null));
  const account = useSettings((s) => s.users.find((u) => u.empId === id));
  const valid = loginStillValid(emp, account);
  useEffect(() => {
    if (id && !valid) endStaffSession(id);
  }, [id, valid]);
  return id === undefined ? undefined : valid ? emp : null;
}

// ---- Daily checklist submissions (demo: kept in this browser) ----
export interface TaskSubmission {
  done: boolean;
  note?: string | undefined;
  fileName?: string | undefined;
  submittedAt?: string | undefined;
}
export type DaySubmissions = Record<string, TaskSubmission>;

const subKey = (empId: string, date: string) => `rooh-checklist-${empId}-${date}`;

export function loadSubmissions(empId: string, date: string): DaySubmissions {
  try {
    return JSON.parse(localStorage.getItem(subKey(empId, date)) || "{}");
  } catch {
    return {};
  }
}
export function saveSubmissions(empId: string, date: string, data: DaySubmissions) {
  localStorage.setItem(subKey(empId, date), JSON.stringify(data));
}
