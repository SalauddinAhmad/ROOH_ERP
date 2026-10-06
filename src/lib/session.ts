// Demo session stored in the browser. Replace with the school API's token login.
import { useEffect, useState } from "react";
import { getStudent, type Student } from "./portal-data";
import type { Employee } from "./staff-data";
import { useHR } from "./hr-store";
import { portalFeeItems, useFees } from "./fee-store";

const KEY = "rooh-portal-student";
const STAFF_KEY = "rooh-staff-employee";

export function saveSession(id: string) {
  localStorage.setItem(KEY, id);
}
export function saveStaffSession(id: string) {
  localStorage.setItem(STAFF_KEY, id);
}
export function clearSession() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(STAFF_KEY);
}

/** Returns undefined while loading (SSR/hydration), null when signed out. */
export function useStudent(): Student | null | undefined {
  const [s, setS] = useState<Student | null | undefined>(undefined);
  useEffect(() => {
    const id = localStorage.getItem(KEY);
    setS(id ? getStudent(id) : null);
  }, []);
  // Live fees from the Fees section: whatever staff forward/collect shows here instantly.
  const live = useFees((st) => st);
  if (!s) return s;
  const items = portalFeeItems(s.id, live);
  return { ...s, graceDays: live.settings.graceDays, fees: items.length ? items : s.fees };
}

export function useEmployee(): Employee | null | undefined {
  const [id, setId] = useState<string | null | undefined>(undefined);
  useEffect(() => setId(localStorage.getItem(STAFF_KEY)), []);
  // Subscribe to the store so edits made by HR/Admin show up immediately.
  const emp = useHR((s) => (id ? s.employees.find((e) => e.id === id) ?? null : null));
  return id === undefined ? undefined : emp;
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
