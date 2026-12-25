// Demo Academics store kept in this browser (localStorage), same pattern as fee-store.
// Replace with the school's own API; the server must re-validate input and enforce `module.academics`.
import { createBrowserStore } from "./browser-store";
import { archiveRow, type WithArchive } from "./archive";
import { CLASSES, CURRENT_SESSION, getStudents } from "./student-store";
import { today } from "./dates";

export const TERMS = ["Mid Term", "Final Term"] as const;
export const SCHOOL_TYPES = ["Early Years", "Primary School"] as const;
export const DEPARTMENTS = [
  "School Administration",
  "Academic Department",
  "Hifz Department",
  "Human Resources & Administration",
  "Finance & Parent Relations",
] as const;
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"] as const;
export const WEEKS = ["Week - 1", "Week - 2", "Week - 3", "Week - 4", "Week - 5"] as const;
export const CT_TITLES = ["CT - 1", "CT - 2", "CT - 3"] as const;
export const TASK_KINDS = ["Home Work", "Class Work", "Class Test", "Term Project"] as const;
export type Term = (typeof TERMS)[number];
export type Day = (typeof DAYS)[number];
export type TaskKind = (typeof TASK_KINDS)[number];
export type Mark = "P" | "A" | "L";

/** Early Years = PG/Nursery/KG; everything else is Primary School. */
export const schoolTypeOf = (cls: string) =>
  ["PG", "Nursery", "KG"].includes(cls) ? "Early Years" : "Primary School";
export const classesOfType = (t: string) =>
  t ? CLASSES.filter((c) => schoolTypeOf(c) === t) : [...CLASSES];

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
export interface LessonPlan {
  id: string;
  term: Term;
  className: string;
  subject: string;
  week: string;
  chapter: string;
  topic: string;
  lesson: string;
  duration: string;
  submittedOn: string;
  by: string;
  status: "Pending" | "Approved" | "Returned";
  /** Employee ID of who approved or returned it. */
  decidedBy?: string | undefined;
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
export interface Group {
  id: string;
  className: string;
  section: string;
  name: string;
  subject: string;
  topic: string;
  members: string[];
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
export interface DiaryEntry {
  id: string;
  date: string;
  term: Term;
  className: string;
  section: string;
  studentId: string;
  subject: string;
  homeworkId: string;
  classworkId: string;
  note: string;
  by: string;
}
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

interface State extends WithArchive {
  sections: ClassSection[];
  staff: ClassStaff[];
  subjects: Subject[];
  meetings: Meeting[];
  lessons: LessonPlan[];
  periods: Period[];
  routine: Record<string, Partial<Record<Day, Slot[]>>>;
  attendance: Record<string, Record<string, Mark>>;
  tasks: Task[];
  groups: Group[];
  extras: ExtraClass[];
  diary: DiaryEntry[];
  weekly: WeeklyPlan[];
  substitutes: Substitute[];
}

const uid = (p: string) => p + Math.random().toString(36).slice(2, 8).toUpperCase();
export const classKey = (c: string, s: string) => `${c}|${s}`;
export const dayOf = (date: string): Day | null => {
  const d = new Date(date + "T00:00:00").getDay();
  return d >= 0 && d <= 4 ? DAYS[d]! : null;
};

const BASE_SUBJECTS: Record<string, string[]> = {
  "Early Years": ["English", "Mathematics", "Bangla", "Quran & Arabic", "Art & Craft"],
  "Primary School": [
    "English",
    "Mathematics",
    "Science",
    "Bangla",
    "Quran & Arabic",
    "Islamic Studies",
    "ICT",
  ],
};

const seed = (): State => {
  const studs = getStudents().students.filter((s) => s.status === "Active");
  const used = [...new Set(studs.map((s) => s.className))];
  const classes = CLASSES.slice(0, 8);
  const sections: ClassSection[] = classes.flatMap((c, i) =>
    ["A", "B"].map((sec) => ({
      id: `CS-${c}-${sec}`,
      session: CURRENT_SESSION,
      campus: "Campus-1",
      schoolType: schoolTypeOf(c),
      className: c,
      section: sec,
      order: i + 1,
      approved: true,
    })),
  );
  const subjects: Subject[] = [...new Set([...classes, ...used])].flatMap((c) =>
    BASE_SUBJECTS[schoolTypeOf(c)]!.map((n, i) => ({
      id: `SB-${c}-${i}`,
      className: c,
      name: n,
      session: CURRENT_SESSION,
      examEligible: n !== "Art & Craft",
      approved: true,
    })),
  );
  const periods: Period[] = [
    ["08:00", "08:45"],
    ["08:45", "09:30"],
    ["09:45", "10:30"],
    ["10:30", "11:15"],
    ["11:30", "12:15"],
    ["12:15", "13:00"],
  ].map(([start, end], i) => ({ no: i + 1, start: start!, end: end! }));
  const routine: State["routine"] = {};
  used.forEach((c) => {
    const subs = BASE_SUBJECTS[schoolTypeOf(c)]!;
    ["A", "B"].forEach((sec) => {
      routine[classKey(c, sec)] = Object.fromEntries(
        DAYS.map((d, di) => [
          d,
          periods.map((_, pi) => ({ subject: subs[(pi + di) % subs.length]!, teacherId: "" })),
        ]),
      );
    });
  });
  return {
    sections,
    staff: [],
    subjects,
    periods,
    routine,
    attendance: {},
    groups: [],
    extras: [],
    diary: [],
    weekly: [],
    substitutes: [],
    lessons: [],
    meetings: [
      {
        id: "MT-1",
        department: "Academic Department",
        title: "Mid Term preparation",
        date: today(),
        items: [
          {
            agenda: "Finalise question papers",
            outcome: "Draft by Thursday",
            assignee: "Class Teachers",
          },
        ],
      },
    ],
    tasks: [],
  };
};

const store = createBrowserStore<State>({ key: "rooh-academic-store-v1", seed });
export const useAcademics = store.use;
export const getAcademics = store.get;

/** Attendance % for a class over all recorded days (present + late count as attended). */
export function attendanceStats(marks: Record<string, Mark>) {
  const v = Object.values(marks);
  const p = v.filter((m) => m === "P").length,
    l = v.filter((m) => m === "L").length,
    a = v.filter((m) => m === "A").length;
  return { p, l, a, total: v.length, pct: v.length ? Math.round(((p + l) / v.length) * 100) : 0 };
}

// ---------- Actions ----------
/** Class work, the routine and exam marks find a subject by class + name, so a used one keeps both. */
function subjectUse(subject: Subject, hasExamMarks: boolean): string | null {
  const s = store.get();
  const used = (r: { className: string; subject: string }) =>
    r.className === subject.className && r.subject === subject.name;
  if ([s.tasks, s.lessons, s.diary, s.extras, s.groups].some((list) => list.some(used)))
    return "class work, lesson plans or diary";
  const inRoutine = Object.entries(s.routine).some(
    ([key, days]) =>
      key.startsWith(`${subject.className}|`) &&
      Object.values(days).some((slots) => slots?.some((slot) => slot.subject === subject.name)),
  );
  if (inRoutine) return "the class routine";
  return hasExamMarks ? "exam marks" : null;
}

const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id)
    ? list.map((x) => (x.id === item.id ? item : x))
    : [item, ...list];
type New<T> = Omit<T, "id"> & { id?: string | undefined };
export const academics = {
  addSection(d: Omit<ClassSection, "id" | "approved">) {
    if (
      store
        .get()
        .sections.some(
          (x) =>
            x.session === d.session &&
            x.className === d.className &&
            x.section.toLowerCase() === d.section.toLowerCase(),
        )
    )
      return "This class & section already exists for the session";
    store.set((s) => ({
      ...s,
      sections: [...s.sections, { ...d, id: uid("CS-"), approved: false }],
    }));
    return null;
  },
  approveSection(id: string) {
    store.set((s) => ({
      ...s,
      sections: s.sections.map((x) => (x.id === id ? { ...x, approved: true } : x)),
    }));
  },
  setSectionOrder(id: string, order: number): string | null {
    if (!Number.isInteger(order) || order < 1 || order > 30) return "Class order must be 1 to 30";
    if (!store.get().sections.some((x) => x.id === id)) return "Class not found";
    store.set((s) => ({
      ...s,
      sections: s.sections.map((x) => (x.id === id ? { ...x, order } : x)),
    }));
    return null;
  },
  /** A class-section already used in class work, groups, diary, plans, substitutes or attendance is kept for history. */
  removeSection(id: string): string | null {
    const s0 = store.get(),
      c = s0.sections.find((x) => x.id === id);
    if (!c) return "Class not found";
    const used = (r: { className: string; section: string }) =>
      r.className === c.className && r.section === c.section;
    const k = classKey(c.className, c.section);
    if (
      [s0.tasks, s0.groups, s0.extras, s0.diary, s0.weekly, s0.substitutes].some((l) =>
        (l as { className: string; section: string }[]).some(used),
      ) ||
      Object.keys(s0.attendance).some((a) => a.startsWith(k)) ||
      getStudents().students.some((x) => x.session === c.session && used(x))
    )
      return "This class has students or records (attendance, class work, diary…) — cannot delete";
    store.set((s) => archiveRow(s, "sections", id));
    return null;
  },
  setClassStaff(key: string, patch: Partial<Omit<ClassStaff, "key">>) {
    store.set((s) => {
      const cur = s.staff.find((x) => x.key === key) ?? { key, teacherId: "", coordinatorId: "" };
      return { ...s, staff: [...s.staff.filter((x) => x.key !== key), { ...cur, ...patch }] };
    });
  },
  addSubject(d: Omit<Subject, "id" | "approved">) {
    if (
      store
        .get()
        .subjects.some(
          (x) =>
            x.className === d.className &&
            x.session === d.session &&
            x.name.toLowerCase() === d.name.toLowerCase(),
        )
    )
      return "This subject already exists for the class";
    store.set((s) => ({
      ...s,
      subjects: [...s.subjects, { ...d, id: uid("SB-"), approved: false }],
    }));
    return null;
  },
  updateSubject(id: string, patch: Partial<Subject>) {
    store.set((s) => ({
      ...s,
      subjects: s.subjects.map((x) => (x.id === id ? { ...x, ...patch } : x)),
    }));
  },
  /**
   * Same duplicate rule as add. A new class or name goes back to Pending approval, and is refused once
   * the subject is in use. `hasExamMarks` comes from `subjectHasMarks` in exam-store.
   */
  editSubject(
    id: string,
    d: Pick<Subject, "className" | "name" | "examEligible">,
    hasExamMarks: boolean,
  ): string | null {
    const cur = store.get().subjects.find((x) => x.id === id);
    if (!cur) return "Subject not found";
    if (
      store
        .get()
        .subjects.some(
          (x) =>
            x.id !== id &&
            x.className === d.className &&
            x.session === cur.session &&
            x.name.toLowerCase() === d.name.trim().toLowerCase(),
        )
    )
      return "This subject already exists for the class";
    const changed = cur.className !== d.className || cur.name !== d.name.trim();
    const use = changed ? subjectUse(cur, hasExamMarks) : null;
    if (use) return `Used in ${use} — the class and name cannot change`;
    store.set((s) => ({
      ...s,
      subjects: s.subjects.map((x) =>
        x.id === id
          ? { ...x, ...d, name: d.name.trim(), approved: changed ? false : x.approved }
          : x,
      ),
    }));
    return null;
  },
  /** A subject already in use is kept for history. */
  removeSubject(id: string, hasExamMarks: boolean): string | null {
    const subject = store.get().subjects.find((x) => x.id === id);
    if (!subject) return "Subject not found";
    const use = subjectUse(subject, hasExamMarks);
    if (use) return `Used in ${use} — cannot delete`;
    store.set((s) => archiveRow(s, "subjects", id));
    return null;
  },
  saveMeeting(m: New<Meeting>) {
    store.set((s) => ({ ...s, meetings: upsert(s.meetings, { ...m, id: m.id ?? uid("MT-") }) }));
  },
  removeMeeting(id: string) {
    store.set((s) => archiveRow(s, "meetings", id));
  },
  saveLesson(l: New<LessonPlan>) {
    store.set((s) => ({ ...s, lessons: upsert(s.lessons, { ...l, id: l.id ?? uid("LP-") }) }));
  },
  decideLesson(id: string, status: "Approved" | "Returned", byId: string): string | null {
    const lesson = store.get().lessons.find((x) => x.id === id);
    if (!lesson) return "Lesson plan not found";
    if (lesson.status !== "Pending") return "This lesson plan is already decided";
    store.set((s) => ({
      ...s,
      lessons: s.lessons.map((x) => (x.id === id ? { ...x, status, decidedBy: byId } : x)),
    }));
    return null;
  },
  removeLesson(id: string) {
    store.set((s) => archiveRow(s, "lessons", id));
  },
  addPeriod() {
    store.set((s) => {
      const last = s.periods[s.periods.length - 1];
      const no = (last?.no ?? 0) + 1;
      return {
        ...s,
        periods: [...s.periods, { no, start: last?.end ?? "08:00", end: last?.end ?? "08:45" }],
      };
    });
  },
  updatePeriod(no: number, patch: Partial<Period>) {
    store.set((s) => ({
      ...s,
      periods: s.periods.map((p) => (p.no === no ? { ...p, ...patch } : p)),
    }));
  },
  saveRoutine(key: string, day: Day, slots: Slot[]) {
    store.set((s) => ({
      ...s,
      routine: { ...s.routine, [key]: { ...s.routine[key], [day]: slots } },
    }));
  },
  /** A teacher cannot be in two classes in the same day + period. */
  teacherClash(key: string, day: Day, period: number, teacherId: string) {
    if (!teacherId) return null;
    const hit = Object.entries(store.get().routine).find(
      ([k, days]) => k !== key && days[day]?.[period]?.teacherId === teacherId,
    );
    return hit ? hit[0].replace("|", " - ") : null;
  },
  saveAttendance(key: string, marks: Record<string, Mark>) {
    store.set((s) => ({ ...s, attendance: { ...s.attendance, [key]: marks } }));
  },
  saveTask(t: New<Task>) {
    store.set((s) => ({ ...s, tasks: upsert(s.tasks, { ...t, id: t.id ?? uid("TK-") }) }));
  },
  setMarks(id: string, marks: Record<string, number>) {
    store.set((s) => ({ ...s, tasks: s.tasks.map((t) => (t.id === id ? { ...t, marks } : t)) }));
  },
  removeTask(id: string) {
    store.set((s) => archiveRow(s, "tasks", id));
  },
  saveGroup(g: New<Group>) {
    const taken = store
      .get()
      .groups.filter(
        (x) =>
          x.id !== g.id &&
          x.className === g.className &&
          x.section === g.section &&
          x.subject === g.subject,
      )
      .flatMap((x) => x.members);
    if (g.members.some((m) => taken.includes(m)))
      return "A student is already in another group for this subject";
    store.set((s) => ({ ...s, groups: upsert(s.groups, { ...g, id: g.id ?? uid("GP-") }) }));
    return null;
  },
  removeGroup(id: string) {
    store.set((s) => archiveRow(s, "groups", id));
  },
  saveExtra(e: New<ExtraClass>) {
    store.set((s) => ({ ...s, extras: upsert(s.extras, { ...e, id: e.id ?? uid("EX-") }) }));
  },
  removeExtra(id: string) {
    store.set((s) => archiveRow(s, "extras", id));
  },
  saveDiary(d: New<DiaryEntry>) {
    store.set((s) => ({ ...s, diary: upsert(s.diary, { ...d, id: d.id ?? uid("DY-") }) }));
  },
  removeDiary(id: string) {
    store.set((s) => archiveRow(s, "diary", id));
  },
  saveWeekly(w: New<WeeklyPlan>) {
    if (
      store
        .get()
        .weekly.some(
          (x) =>
            x.id !== w.id &&
            x.className === w.className &&
            x.section === w.section &&
            x.month === w.month &&
            x.week === w.week,
        )
    )
      return "This week is already planned for the class";
    store.set((s) => ({ ...s, weekly: upsert(s.weekly, { ...w, id: w.id ?? uid("WK-") }) }));
    return null;
  },
  removeWeekly(id: string) {
    store.set((s) => archiveRow(s, "weekly", id));
  },
  saveSubstitute(d: New<Substitute>) {
    if (d.teacherId && d.teacherId === d.substituteId)
      return "Substitute must be a different teacher";
    if (
      store
        .get()
        .substitutes.some(
          (x) =>
            x.id !== d.id &&
            x.date === d.date &&
            x.period === d.period &&
            x.substituteId === d.substituteId,
        )
    )
      return "This teacher already covers another class in that period";
    const covered = store
      .get()
      .substitutes.some(
        (x) =>
          x.id !== d.id &&
          x.date === d.date &&
          x.period === d.period &&
          x.className === d.className &&
          x.section === d.section,
      );
    if (covered) return "This class already has a substitute for that period";
    const day = dayOf(d.date);
    // Periods count from 1, routine slots from 0.
    const ownClass =
      day &&
      academics.teacherClash(classKey(d.className, d.section), day, d.period - 1, d.substituteId);
    if (ownClass) return `This teacher has their own class (${ownClass}) in that period`;
    store.set((s) => ({
      ...s,
      substitutes: upsert(s.substitutes, { ...d, id: d.id ?? uid("SU-") }),
    }));
    return null;
  },
  markSubstitute(id: string) {
    store.set((s) => ({
      ...s,
      substitutes: s.substitutes.map((x) => (x.id === id ? { ...x, status: "Done" } : x)),
    }));
  },
  removeSubstitute(id: string) {
    store.set((s) => archiveRow(s, "substitutes", id));
  },
};
