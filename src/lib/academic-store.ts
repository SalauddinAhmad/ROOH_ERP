// Academics constants and shapes shared by the screens. The academic setup (sections, subjects,
// routine, plans, meetings) is on the school server (academic-setup-client.ts). Only the local copy of
// saved attendance is still kept in this browser (localStorage).
import { createBrowserStore } from "./browser-store";
import { type Mark, type TaskKind, type Term } from "./academic-rules";
export {
  DAYS,
  TASK_KINDS,
  TERMS,
  WEEKS,
  dayOf,
  type Day,
  type Mark,
  type TaskKind,
  type Term,
} from "./academic-rules";
export {
  DEPARTMENTS,
  classKey,
  schoolTypeOf,
  type AgendaItem,
  type Slot,
  type WeekRow,
} from "./academic-setup-rules";
import { schoolTypeOf } from "./academic-setup-rules";
import { CLASSES } from "./student-store";

export const SCHOOL_TYPES = ["Early Years", "Primary School"] as const;
export const CT_TITLES = ["CT - 1", "CT - 2", "CT - 3"] as const;
export const classesOfType = (t: string) =>
  t ? CLASSES.filter((c) => schoolTypeOf(c) === t) : [...CLASSES];

export interface Task {
  id: string;
  kind: TaskKind;
  term: Term;
  date: string;
  className: string;
  section: string;
  subject: string;
  title: string;
  details: string;
  fullMarks: number;
  marks: Record<string, number>;
  by: string;
}

interface State {
  attendance: Record<string, Record<string, Mark>>;
}

const store = createBrowserStore<State>({
  key: "rooh-academic-store-v1",
  seed: () => ({ attendance: {} }),
});
export const useAcademicAttendance = <T>(select: (attendance: State["attendance"]) => T) =>
  store.use((s) => select(s.attendance));
export const getAcademics = store.get;

/** Attendance % for a class over all recorded days (present + late count as attended). */
export function attendanceStats(marks: Record<string, Mark>) {
  const v = Object.values(marks);
  const p = v.filter((m) => m === "P").length,
    l = v.filter((m) => m === "L").length,
    a = v.filter((m) => m === "A").length;
  return { p, l, a, total: v.length, pct: v.length ? Math.round(((p + l) / v.length) * 100) : 0 };
}

export const academics = {
  saveAttendance(key: string, marks: Record<string, Mark>) {
    store.set((s) => ({ ...s, attendance: { ...s.attendance, [key]: marks } }));
  },
};
