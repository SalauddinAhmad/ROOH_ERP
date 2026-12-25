import { useEffect, useState } from "react";
import type { Employee } from "@/lib/staff-data";
import {
  loadSubmissions,
  saveSubmissions,
  type DaySubmissions,
  type TaskSubmission,
} from "@/lib/session";

export const todayIso = () => new Date().toISOString().slice(0, 10);

export function useChecklist(emp: Employee) {
  const date = todayIso();
  const [subs, setSubs] = useState<DaySubmissions>({});
  useEffect(() => setSubs(loadSubmissions(emp.id, date)), [emp.id, date]);

  const update = (id: string, patch: Partial<TaskSubmission>) => {
    setSubs((prev) => {
      const next = { ...prev, [id]: { ...prev[id], done: prev[id]?.done ?? false, ...patch } };
      saveSubmissions(emp.id, date, next);
      return next;
    });
  };
  const doneCount = emp.checklist.filter((c) => subs[c.id]?.done).length;
  // New staff have no checklist yet.
  const pct = emp.checklist.length ? Math.round((doneCount / emp.checklist.length) * 100) : 0;
  return { subs, update, doneCount, pct, date };
}
