// Demo session stored in the browser. Replace with the school API's token login.
import { useEffect, useState } from "react";
import { getStudent, type Student } from "./portal-data";

const KEY = "rooh-portal-student";

export function saveSession(id: string) {
  localStorage.setItem(KEY, id);
}
export function clearSession() {
  localStorage.removeItem(KEY);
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
