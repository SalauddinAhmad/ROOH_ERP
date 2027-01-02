// Academics constants, shapes and the attendance percentage shared by the screens. Nothing is kept in
// this browser: the records are on the school server (academic-*-client.ts).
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

/** Attendance % for a class over all recorded days (present + late count as attended). */
export function attendanceStats(marks: Record<string, Mark>) {
  const v = Object.values(marks);
  const p = v.filter((m) => m === "P").length,
    l = v.filter((m) => m === "L").length,
    a = v.filter((m) => m === "A").length;
  return { p, l, a, total: v.length, pct: v.length ? Math.round(((p + l) / v.length) * 100) : 0 };
}
