// Pure rules of the academic setup (sections, subjects, periods, routine, weekly plans, substitutes,
// extra classes, meetings) and the shapes the screens use. No store and no browser APIs: the server
// (academic-setup.server.ts) decides with these, and the screens use the same ones for a first check.
import { dayOf, type Day, type Term } from "./academic-rules";

export interface ClassSection {
  id: string;
  session: string;
  campus: string;
  schoolType: string;
  className: string;
  section: string;
  order: number;
  approved: boolean;
}
export interface ClassStaff {
  key: string;
  teacherId: string;
  coordinatorId: string;
}
export interface Subject {
  id: string;
  className: string;
  name: string;
  session: string;
  examEligible: boolean;
  approved: boolean;
}
export interface Period {
  no: number;
  start: string;
  end: string;
}
export interface Slot {
  subject: string;
  teacherId: string;
}
/** class|section → day → one slot per period (index 0 is the first period). */
export type Routine = Record<string, Partial<Record<Day, Slot[]>>>;
export interface WeekRow {
  day: Day;
  subject: string;
  books: string;
  notebooks: string;
  classwork: string;
  homework: string;
}
export interface WeeklyPlan {
  id: string;
  term: Term;
  month: string;
  week: string;
  className: string;
  section: string;
  rows: WeekRow[];
}
export interface Substitute {
  id: string;
  date: string;
  term: Term;
  className: string;
  section: string;
  period: number;
  subject: string;
  teacherId: string;
  substituteId: string;
  status: "Assigned" | "Done";
}
export interface ExtraClass {
  id: string;
  className: string;
  section: string;
  subject: string;
  date: string;
  time: string;
  note: string;
  students: string[];
  by: string;
}
export interface AgendaItem {
  agenda: string;
  outcome: string;
  assignee: string;
}
export interface Meeting {
  id: string;
  department: string;
  title: string;
  date: string;
  items: AgendaItem[];
}

export const DEPARTMENTS = [
  "School Administration",
  "Academic Department",
  "Hifz Department",
  "Human Resources & Administration",
  "Finance & Parent Relations",
] as const;

export const classKey = (c: string, s: string) => `${c}|${s}`;

/** Early Years = PG/Nursery/KG; everything else is Primary School. */
export const schoolTypeOf = (cls: string) =>
  ["PG", "Nursery", "KG"].includes(cls) ? "Early Years" : "Primary School";

/** A teacher cannot be in two classes in the same day + period. `period` counts from 0. */
export function teacherClash(
  routine: Routine,
  key: string,
  day: Day,
  period: number,
  teacherId: string,
): string | null {
  if (!teacherId) return null;
  const hit = Object.entries(routine).find(
    ([k, days]) => k !== key && days[day]?.[period]?.teacherId === teacherId,
  );
  return hit ? hit[0].replace("|", " - ") : null;
}

/** The period a new one starts and ends at: both at the end of the last one, until it is set. */
export function nextPeriod(last: Period | undefined): Period {
  return {
    no: (last?.no ?? 0) + 1,
    start: last?.end ?? "08:00",
    end: last?.end ?? "08:45",
  };
}

/**
 * A term result with no subjects counts as complete with nothing failed, so passing students or
 * publishing must not start while the subjects are missing (none set up, or not loaded).
 */
export function examSubjectsProblem(subjects: readonly string[]): string | null {
  return subjects.length ? null : "No exam subjects. Add them in Academics → Class & Subject.";
}

export type SubstituteInput = Omit<Substitute, "id" | "status" | "subject" | "teacherId">;

/**
 * The substitute rules, in the order the screen has always reported them. `others` are the active
 * substitutions except the one being changed. `teacherId` is the regular teacher of the period.
 */
export function substituteProblem(
  d: SubstituteInput,
  teacherId: string,
  others: Substitute[],
  routine: Routine,
): string | null {
  if (teacherId && teacherId === d.substituteId) return "Substitute must be a different teacher";
  const day = dayOf(d.date);
  if (!day) return "That day is a weekend";
  const samePeriod = others.filter((x) => x.date === d.date && x.period === d.period);
  if (samePeriod.some((x) => x.substituteId === d.substituteId))
    return "This teacher already covers another class in that period";
  if (samePeriod.some((x) => x.className === d.className && x.section === d.section))
    return "This class already has a substitute for that period";
  // Periods count from 1, routine slots from 0.
  const own = teacherClash(
    routine,
    classKey(d.className, d.section),
    day,
    d.period - 1,
    d.substituteId,
  );
  return own ? `This teacher has their own class (${own}) in that period` : null;
}
