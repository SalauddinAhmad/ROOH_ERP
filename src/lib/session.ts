// Demo session stored in the browser. Replace with the school API's token login.
import { useEffect, useState } from "react";
import { getStudent, type Student } from "./portal-data";
import { getEmployee, type Employee } from "./staff-data";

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
  return s;
}

export function useEmployee(): Employee | null | undefined {
  const [e, setE] = useState<Employee | null | undefined>(undefined);
  useEffect(() => {
    const id = localStorage.getItem(STAFF_KEY);
    setE(id ? getEmployee(id) : null);
  }, []);
  return e;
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
