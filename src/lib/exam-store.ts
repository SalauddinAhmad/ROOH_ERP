// Exams & Results (old ERP "Student Progress Report" + "Examination" menus).
// The school server owns this data; the browser keeps an in-memory copy from the server snapshot so the
// result maths below run on it. Every record is keyed by Student ID.
import { createBrowserStore } from "./browser-store";
import { archiveRow, type WithArchive } from "./archive";
import type { Task, Term } from "./academic-store";
import { getStudents, students as studentActions, type FileMeta } from "./student-store";
import { today } from "./dates";
import type { ExamSnapshot } from "./exam-snapshot.server";

export const EXAM_TYPES = ["Class Test", "Mid Term", "Final Term"] as const;
export const RATINGS = ["Excellent", "Very Good", "Good", "Needs Improvement"] as const;
export const PROMOTION_TYPES = ["Passed", "Failed", "Conditional"] as const;
export type Rating = (typeof RATINGS)[number];
export type PromotionType = (typeof PROMOTION_TYPES)[number];
export type Approval = "Pending" | "Approved" | "Rejected";

/** Weight (%) of each part of a subject's term result; must total 100. */
export interface Weights {
  exam: number;
  ct: number;
  cw: number;
  hw: number;
}
export interface GradeBand {
  grade: string;
  min: number;
  point: number;
  max?: number | undefined;
  remark?: string | undefined;
}
export interface Behaviour {
  punctuality: Rating | "";
  behavior: Rating | "";
  cleanliness: Rating | "";
  handwriting: Rating | "";
  comments: string;
}
export interface MonthlyReport {
  id: string;
  term: Term;
  className: string;
  section: string;
  from: string;
  to: string;
  published: boolean;
}
export interface Promotion {
  id: string;
  studentId: string;
  date: string;
  type: PromotionType;
  from: { session: string; className: string; section: string };
  to: { session: string; className: string; section: string };
}
export interface Eligibility {
  status: Approval;
  by: string;
  date: string;
}
export interface TempPass {
  id: string;
  term: Term;
  studentId: string;
  exam: string;
  start: string;
  end: string;
  status: Approval;
  /** Employee ID of who approved or rejected it. */
  decidedBy?: string | undefined;
}
export interface ExamSchedule {
  id: string;
  examType: string;
  className: string;
  title: string;
  file?: FileMeta | undefined;
  addedOn: string;
}

interface State extends WithArchive {
  weights: Record<string, Record<string, Weights>>; // class → subject → weights
  grades: GradeBand[];
  /** Class-specific grading scales (old ERP "School Type/Class"); classes without one use `grades`. */
  classGrades: Record<string, GradeBand[]>;
  examMarks: Record<string, Record<string, number>>; // term|class|section|subject → id → mark (out of 100)
  classPerf: Record<string, Record<string, number>>; // term|class|section|subject → id → mark (out of 10)
  behaviour: Record<string, Record<string, Behaviour>>; // term|class|section → id → ratings
  published: Record<string, boolean>; // term|class|section
  monthly: MonthlyReport[];
  promotions: Promotion[];
  eligibility: Record<string, Eligibility>; // term|studentId
  passes: TempPass[];
  schedules: ExamSchedule[];
}

export const DEFAULT_WEIGHTS: Weights = { exam: 60, ct: 20, cw: 10, hw: 10 };
export const DEFAULT_GRADES: GradeBand[] = [
  { grade: "A+", min: 80, point: 5 },
  { grade: "A", min: 70, point: 4 },
  { grade: "A-", min: 60, point: 3.5 },
  { grade: "B", min: 50, point: 3 },
  { grade: "C", min: 40, point: 2 },
  { grade: "D", min: 33, point: 1 },
  { grade: "F", min: 0, point: 0 },
];

const uid = (p: string) => p + Math.random().toString(36).slice(2, 8).toUpperCase();
export const rKey = (...parts: string[]) => parts.join("|");

const seed = (): State => ({
  weights: {},
  grades: DEFAULT_GRADES,
  classGrades: {},
  examMarks: {},
  classPerf: {},
  behaviour: {},
  published: {},
  monthly: [],
  promotions: [],
  eligibility: {},
  passes: [],
  schedules: [],
});

const store = createBrowserStore<State>({ key: "rooh-exam-store-v1", seed, memoryOnly: true });
export const useExams = store.use;
export const getExams = store.get;

// ---------- Result maths (one place) ----------
export const weightsOf = (cls: string, subject: string, s: State = store.get()) =>
  s.weights[cls]?.[subject] ?? DEFAULT_WEIGHTS;
export const gradesFor = (cls: string | undefined, s: State = store.get()) =>
  cls && s.classGrades?.[cls]?.length ? s.classGrades[cls]! : s.grades;
export const gradeOf = (pct: number, s: State = store.get(), cls?: string) => {
  const bands = [...gradesFor(cls, s)].sort((a, b) => b.min - a.min);
  return (
    bands.find((b) => pct >= b.min) ?? bands[bands.length - 1] ?? { grade: "F", min: 0, point: 0 }
  );
};

/** The coursework fields result maths reads. Load them from the server (fetchTasks / listMyCoursework). */
export type CourseTask = Pick<
  Task,
  "kind" | "term" | "className" | "section" | "subject" | "marks" | "fullMarks"
>;

/** Average % a student scored in the term's tasks of one kind for a subject (null when none marked). */
function taskPct(
  kind: string,
  term: string,
  cls: string,
  sec: string,
  subject: string,
  id: string,
  tasks: readonly CourseTask[],
) {
  const ts = tasks.filter(
    (t) =>
      t.kind === kind &&
      t.term === term &&
      t.className === cls &&
      t.section === sec &&
      t.subject === subject &&
      t.marks[id] !== undefined,
  );
  if (!ts.length) return null;
  return ts.reduce((a, t) => a + (t.marks[id]! / t.fullMarks) * 100, 0) / ts.length;
}

export interface SubjectResult {
  subject: string;
  exam: number | null;
  ct: number | null;
  cw: number | null;
  hw: number | null;
  total: number;
  grade: string;
  point: number;
  complete: boolean;
}
/** Term result for one student: weighted parts per subject → grade/point; GPA is 0 if any subject fails. */
export function termResult(
  term: string,
  studentId: string,
  cls: string,
  sec: string,
  subjects: string[],
  tasks: readonly CourseTask[],
  s: State = store.get(),
) {
  const rows: SubjectResult[] = subjects.map((subject) => {
    const w = weightsOf(cls, subject, s);
    const exam = s.examMarks[rKey(term, cls, sec, subject)]?.[studentId] ?? null;
    const ct = taskPct("Class Test", term, cls, sec, subject, studentId, tasks);
    const cw = taskPct("Class Work", term, cls, sec, subject, studentId, tasks);
    const hw = taskPct("Home Work", term, cls, sec, subject, studentId, tasks);
    // Parts with no marks yet are left out and the rest re-weighted, so missing coursework never counts as zero.
    const parts: [number | null, number][] = [
      [exam, w.exam],
      [ct, w.ct],
      [cw, w.cw],
      [hw, w.hw],
    ];
    const used = parts.filter(([v, wt]) => v !== null && wt > 0);
    const wsum = used.reduce((a, [, wt]) => a + wt, 0);
    const total = wsum
      ? Math.round((used.reduce((a, [v, wt]) => a + v! * wt, 0) / wsum) * 10) / 10
      : 0;
    const g = gradeOf(total, s, cls);
    const complete = exam !== null;
    return {
      subject,
      exam,
      ct,
      cw,
      hw,
      total,
      grade: complete ? g.grade : "—",
      point: complete ? g.point : 0,
      complete,
    };
  });
  const failed = rows.some((r) => r.complete && r.point === 0);
  const done = rows.filter((r) => r.complete);
  const gpa =
    done.length && !failed
      ? Math.round((done.reduce((a, r) => a + r.point, 0) / done.length) * 100) / 100
      : 0;
  const avg = done.length
    ? Math.round((done.reduce((a, r) => a + r.total, 0) / done.length) * 10) / 10
    : 0;
  return {
    rows,
    gpa,
    avg,
    failed,
    grade: !done.length ? "—" : failed ? "F" : gradeOf(avg, s, cls).grade,
    complete: rows.every((r) => r.complete),
  };
}

/**
 * Term results a student has under an earlier class or section than the current one. The session comes
 * from the promotion out of that class ("" when the student was never promoted from it).
 */
export function pastResults(studentId: string, cls: string, sec: string, s: State = store.get()) {
  const found = new Map<
    string,
    { term: string; className: string; section: string; session: string }
  >();
  const add = (key: string, rows: Record<string, unknown>) => {
    const [term, className, section] = key.split("|") as [string, string, string];
    if (rows[studentId] === undefined || (className === cls && section === sec)) return;
    // A repeated class has two promotions out of it; the saved rows are from the latest of them.
    const move = s.promotions
      .filter(
        (p) =>
          p.studentId === studentId && p.from.className === className && p.from.section === section,
      )
      .sort((a, b) => b.to.session.localeCompare(a.to.session))[0];
    found.set(rKey(term, className, section), {
      term,
      className,
      section,
      session: move?.from.session ?? "",
    });
  };
  for (const [key, rows] of Object.entries(s.examMarks)) add(key, rows);
  for (const [key, rows] of Object.entries(s.behaviour)) add(key, rows);
  return [...found.values()].sort((a, b) =>
    rKey(a.className, a.section, a.term).localeCompare(rKey(b.className, b.section, b.term)),
  );
}

/** Student IDs whose saved mark was left blank. Saving would keep the old mark, so it is refused. */
export function blankedMarks(saved: Iterable<string>, entered: Record<string, string>) {
  return [...saved].filter((id) => entered[id]?.trim() === "");
}

/** Can sit the exam: eligibility approved, or a valid temporary pass on that date. */
export function canSit(term: string, studentId: string, on = today(), s: State = store.get()) {
  if (s.eligibility[rKey(term, studentId)]?.status === "Approved") return "Eligible";
  if (
    s.passes.some(
      (p) =>
        p.term === term &&
        p.studentId === studentId &&
        p.status === "Approved" &&
        p.start <= on &&
        on <= p.end,
    )
  )
    return "Temporary pass";
  return null;
}

// ---------- Actions ----------
export const exams = {
  /** Empties the copy, so an unanswered or refused load never leaves older data on screen. */
  clear() {
    store.set(() => seed());
  },
  /**
   * Replaces the server-owned slices with a fresh snapshot (exam-snapshot.server.ts). The default
   * grade scale falls back to DEFAULT_GRADES only when the school has none saved yet.
   */
  hydrate(snap: ExamSnapshot) {
    store.set((s) => ({
      ...s,
      weights: snap.weights,
      grades: snap.grades.length ? snap.grades : DEFAULT_GRADES,
      classGrades: snap.classGrades,
      examMarks: snap.examMarks,
      classPerf: snap.classPerf,
      behaviour: snap.behaviour,
      published: snap.published,
      monthly: snap.monthly,
      promotions: snap.promotions,
      eligibility: snap.eligibility,
      passes: snap.passes,
      schedules: snap.schedules,
    }));
  },
  saveWeights(cls: string, subject: string, w: Weights) {
    if (w.exam + w.ct + w.cw + w.hw !== 100) return "The four parts must add up to 100";
    store.set((s) => ({
      ...s,
      weights: { ...s.weights, [cls]: { ...s.weights[cls], [subject]: w } },
    }));
    return null;
  },
  /** Save the default scale (no class) or one class's own scale; max of each band is the next band's min − 1. */
  saveGrades(g: GradeBand[], cls?: string) {
    if (!g.length) return "Add at least one grade";
    if (!g.some((b) => b.min === 0)) return "One grade must start at 0";
    if (new Set(g.map((b) => b.min)).size !== g.length)
      return "Each grade needs a different minimum mark";
    if (new Set(g.map((b) => b.grade.trim().toUpperCase())).size !== g.length)
      return "Each grade name must be different";
    const sorted = [...g]
      .sort((a, b) => b.min - a.min)
      .map((b, i, arr) => ({
        ...b,
        grade: b.grade.trim(),
        max: i === 0 ? 100 : arr[i - 1]!.min - 1,
      }));
    if (sorted.some((b, i) => i > 0 && b.point > sorted[i - 1]!.point))
      return "A lower grade cannot have a higher point";
    store.set((s) =>
      cls ? { ...s, classGrades: { ...s.classGrades, [cls]: sorted } } : { ...s, grades: sorted },
    );
    return null;
  },
  /** Remove a class's own scale so it falls back to the default. */
  clearClassGrades(cls: string) {
    store.set((s) => {
      const c = { ...s.classGrades };
      delete c[cls];
      return { ...s, classGrades: c };
    });
  },
  setExamMarks(key: string, marks: Record<string, number>) {
    store.set((s) => ({ ...s, examMarks: { ...s.examMarks, [key]: marks } }));
  },
  setClassPerf(key: string, marks: Record<string, number>) {
    store.set((s) => ({ ...s, classPerf: { ...s.classPerf, [key]: marks } }));
  },
  setBehaviour(key: string, rows: Record<string, Behaviour>) {
    store.set((s) => ({ ...s, behaviour: { ...s.behaviour, [key]: rows } }));
  },
  publish(key: string, on: boolean) {
    store.set((s) => ({ ...s, published: { ...s.published, [key]: on } }));
  },
  addMonthly(m: Omit<MonthlyReport, "id" | "published">) {
    if (m.to < m.from) return "End date cannot be before start date";
    if (
      store
        .get()
        .monthly.some(
          (x) =>
            x.className === m.className &&
            x.section === m.section &&
            x.from === m.from &&
            x.to === m.to,
        )
    )
      return "This report period already exists";
    store.set((s) => ({
      ...s,
      monthly: [{ ...m, id: uid("MR-"), published: false }, ...s.monthly],
    }));
    return null;
  },
  toggleMonthly(id: string) {
    store.set((s) => ({
      ...s,
      monthly: s.monthly.map((m) => (m.id === id ? { ...m, published: !m.published } : m)),
    }));
  },
  removeMonthly(id: string) {
    store.set((s) => archiveRow(s, "monthly", id));
  },
  /** Moves students to the new session/class/section and keeps a promotion record per Student ID. */
  /** Moves students to a later session. Returns how many moved; the others are skipped. */
  promote(ids: string[], to: Promotion["to"], type: PromotionType) {
    const all = getStudents().students;
    const recs: Promotion[] = [];
    for (const id of ids) {
      const st = all.find((x) => x.id === id);
      if (!st || to.session <= st.session) continue;
      // One promotion per student per destination session — prevents double moves.
      if (store.get().promotions.some((p) => p.studentId === id && p.to.session === to.session))
        continue;
      recs.push({
        id: uid("PR-"),
        studentId: id,
        date: today(),
        type,
        from: { session: st.session, className: st.className, section: st.section },
        to,
      });
      if (type !== "Failed")
        studentActions.updateStudent({
          ...st,
          session: to.session,
          className: to.className,
          section: to.section,
        });
      else studentActions.updateStudent({ ...st, session: to.session });
    }
    store.set((s) => ({ ...s, promotions: [...recs, ...s.promotions] }));
    return recs.length;
  },
  setEligibility(term: string, ids: string[], status: Approval, by: string) {
    store.set((s) => ({
      ...s,
      eligibility: {
        ...s.eligibility,
        ...Object.fromEntries(ids.map((id) => [rKey(term, id), { status, by, date: today() }])),
      },
    }));
  },
  addPass(p: Omit<TempPass, "id" | "status">) {
    if (p.end < p.start) return "Pass end cannot be before pass start";
    if (
      store
        .get()
        .passes.some(
          (x) => x.studentId === p.studentId && x.term === p.term && x.status !== "Rejected",
        )
    )
      return "This student already has a pass for the term";
    store.set((s) => ({
      ...s,
      passes: [{ ...p, id: uid("TP-"), status: "Pending" }, ...s.passes],
    }));
    return null;
  },
  decidePass(id: string, status: "Approved" | "Rejected", byId: string): string | null {
    const pass = store.get().passes.find((p) => p.id === id);
    if (!pass) return "Pass not found";
    if (pass.status !== "Pending") return "This pass is already decided";
    store.set((s) => ({
      ...s,
      passes: s.passes.map((p) => (p.id === id ? { ...p, status, decidedBy: byId } : p)),
    }));
    return null;
  },
  addSchedule(x: Omit<ExamSchedule, "id" | "addedOn">) {
    store.set((s) => ({
      ...s,
      schedules: [{ ...x, id: uid("ES-"), addedOn: today() }, ...s.schedules],
    }));
  },
  removeSchedule(id: string) {
    store.set((s) => archiveRow(s, "schedules", id));
  },
};
