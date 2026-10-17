// Demo session stored in the browser. Replace with the school API's token login.
import { useEffect, useMemo, useState } from "react";
import type { Student } from "./portal-data";
import type { Employee } from "./staff-data";
import { getEmployee, useHR } from "./hr-store";
import { portalFeeItems, useFees } from "./fee-store";
import { fullName, useStudents } from "./student-store";
import { classKey, useAcademics, type Mark } from "./academic-store";
import { canUsePortal } from "./guardian-store";
import { useSettings } from "./settings-store";

const KEY = "rooh-portal-student";
const STAFF_KEY = "rooh-staff-employee";
const STAFF_VERSION_KEY = "rooh-staff-session-version";

export function saveSession(id: string) {
  localStorage.setItem(KEY, id);
}
export function saveStaffSession(id: string) {
  const employee = getEmployee(id);
  if (!employee || employee.loginActive === false) return;
  localStorage.removeItem(KEY);
  localStorage.setItem(STAFF_KEY, id);
  localStorage.setItem(STAFF_VERSION_KEY, String(employee.authVersion ?? 0));
}
export function clearSession() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(STAFF_KEY);
  localStorage.removeItem(STAFF_VERSION_KEY);
}

/**
 * The signed-in student, built live from the staff side's records (Student List,
 * Attendance, Class teacher, Fees). Undefined while loading, null when signed out.
 */
export function useStudent(): Student | null | undefined {
  const [id, setId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const v = localStorage.getItem(KEY);
    if (v && !canUsePortal(v)) localStorage.removeItem(KEY);
    setId(v && canUsePortal(v) ? v : null);
  }, []);
  const all = useStudents((s) => s.students);
  const attendance = useAcademics((s) => s.attendance);
  const classStaff = useAcademics((s) => s.staff);
  const employees = useHR((s) => s.employees);
  const fees = useFees((st) => st);
  return useMemo(() => {
    if (id === undefined) return undefined;
    const r = id ? all.find((x) => x.id === id) : undefined;
    if (!r) return null;
    const mates = all.filter((x) => x.status === "Active" && x.className === r.className && x.section === r.section).sort((a, b) => a.id.localeCompare(b.id));
    const prefix = `${classKey(r.className, r.section)}|`;
    const days: { date: string; mark: Mark }[] = Object.entries(attendance)
      .filter(([k, m]) => k.startsWith(prefix) && m[r.id])
      .map(([k, m]) => ({ date: k.slice(prefix.length), mark: m[r.id]! }))
      .sort((a, b) => b.date.localeCompare(a.date));
    const teacherId = classStaff.find((c) => c.key === classKey(r.className, r.section))?.teacherId;
    const x = r.profile?.extra;
    return {
      id: r.id, name: fullName(r), className: r.className, section: r.section,
      roll: mates.findIndex((m) => m.id === r.id) + 1, session: r.session, campus: "", house: r.house,
      dob: r.dob, gender: r.gender, bloodGroup: x?.bloodGroup ?? "",
      father: r.fatherName, fatherPhone: r.fatherPhone, mother: r.motherName, motherPhone: r.motherPhone, address: r.address,
      classTeacher: employees.find((e) => e.id === teacherId)?.name ?? "",
      attendance: { present: days.filter((d) => d.mark === "P").length, absent: days.filter((d) => d.mark === "A").length, late: days.filter((d) => d.mark === "L").length },
      attendanceDays: days, photo: r.photo,
      placeOfBirth: r.profile?.placeOfBirth ?? "", nationality: r.nationality, religion: r.religion,
      guardianName: x?.guardianName ?? "", guardianPhone: x?.guardianPhone ?? "", admittedOn: r.admittedOn,
      fees: portalFeeItems(r.id, fees), graceDays: fees.settings.graceDays,
    } satisfies Student;
  }, [id, all, attendance, classStaff, employees, fees]);
}

export function useEmployee(): Employee | null | undefined {
  const [id, setId] = useState<string | null | undefined>(undefined);
  useEffect(() => setId(localStorage.getItem(STAFF_KEY)), []);
  // Subscribe to the store so edits made by HR/Admin show up immediately.
  const emp = useHR((s) => (id ? s.employees.find((e) => e.id === id) ?? null : null));
  const account = useSettings((s) => s.users.find((u) => u.empId === id));
  const valid = emp && account?.active !== false && emp.loginActive !== false && Number(localStorage.getItem(STAFF_VERSION_KEY) ?? 0) === (emp.authVersion ?? 0);
  useEffect(() => {
    if (id && !valid) { localStorage.removeItem(STAFF_KEY); localStorage.removeItem(STAFF_VERSION_KEY); setId(null); }
  }, [id, valid]);
  return id === undefined ? undefined : valid ? emp : null;
}

export function staffSessionValid(id: string): boolean {
  const employee = getEmployee(id);
  return !!employee && employee.loginActive !== false && Number(localStorage.getItem(STAFF_VERSION_KEY) ?? 0) === (employee.authVersion ?? 0);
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
