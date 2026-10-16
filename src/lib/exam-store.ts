// Exams & Results (old ERP "Student Progress Report" + "Examination" menus).
// Demo store in localStorage; the school's server must apply the same result maths,
// eligibility and promotion rules. Every record is keyed by Student ID.
import { useSyncExternalStore } from "react";
import { getAcademics, type Term } from "./academic-store";
import { getStudents, students as studentActions, type FileMeta } from "./student-store";

export const EXAM_TYPES = ["Class Test", "Mid Term", "Final Term"] as const;
export const RATINGS = ["Excellent", "Very Good", "Good", "Needs Improvement"] as const;
export const PROMOTION_TYPES = ["Passed", "Failed", "Conditional"] as const;
export type Rating = (typeof RATINGS)[number];
export type PromotionType = (typeof PROMOTION_TYPES)[number];
export type Approval = "Pending" | "Approved" | "Rejected";

/** Weight (%) of each part of a subject's term result; must total 100. */
export interface Weights { exam: number; ct: number; cw: number; hw: number }
export interface GradeBand { grade: string; min: number; point: number }
export interface Behaviour { punctuality: Rating | ""; behavior: Rating | ""; cleanliness: Rating | ""; handwriting: Rating | ""; comments: string }
export interface MonthlyReport { id: string; term: Term; className: string; section: string; from: string; to: string; published: boolean }
export interface Promotion { id: string; studentId: string; date: string; type: PromotionType; from: { session: string; className: string; section: string }; to: { session: string; className: string; section: string } }
export interface Eligibility { status: Approval; by: string; date: string }
export interface TempPass { id: string; term: Term; studentId: string; exam: string; start: string; end: string; status: Approval }
export interface ExamSchedule { id: string; examType: string; className: string; title: string; file?: FileMeta | undefined; addedOn: string }

interface State {
  weights: Record<string, Record<string, Weights>>; // class → subject → weights
  grades: GradeBand[];
  examMarks: Record<string, Record<string, number>>; // term|class|section|subject → id → mark (out of 100)
  classPerf: Record<string, Record<string, number>>; // term|class|section|subject → id → mark (out of 10)
  behaviour: Record<string, Record<string, Behaviour>>; // term|class|section → id → ratings
  published: Record<string, boolean>; // term|class|section
  monthly: MonthlyReport[]; promotions: Promotion[];
  eligibility: Record<string, Eligibility>; // term|studentId
  passes: TempPass[]; schedules: ExamSchedule[];
}

export const DEFAULT_WEIGHTS: Weights = { exam: 60, ct: 20, cw: 10, hw: 10 };
export const DEFAULT_GRADES: GradeBand[] = [
  { grade: "A+", min: 80, point: 5 }, { grade: "A", min: 70, point: 4 }, { grade: "A-", min: 60, point: 3.5 },
  { grade: "B", min: 50, point: 3 }, { grade: "C", min: 40, point: 2 }, { grade: "D", min: 33, point: 1 }, { grade: "F", min: 0, point: 0 },
];

const KEY = "rooh-exam-store-v1";
const iso = () => new Date().toISOString().slice(0, 10);
const uid = (p: string) => p + Math.random().toString(36).slice(2, 8).toUpperCase();
export const rKey = (...parts: string[]) => parts.join("|");

const seed = (): State => ({
  weights: {}, grades: DEFAULT_GRADES, examMarks: {}, classPerf: {}, behaviour: {}, published: {},
  monthly: [], promotions: [], eligibility: {}, passes: [], schedules: [],
});

let state: State | null = null;
let SERVER: State | null = null;
const listeners = new Set<() => void>();
function load(): State {
  if (state) return state;
  if (typeof window === "undefined") return (SERVER ??= seed());
  try { const raw = localStorage.getItem(KEY); state = raw ? { ...seed(), ...JSON.parse(raw) } : seed(); } catch { state = seed(); }
  return state!;
}
function set(fn: (s: State) => State) {
  state = fn(load());
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* keep in memory */ }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export function useExams<T>(select: (s: State) => T): T {
  return select(useSyncExternalStore(subscribe, load, () => (SERVER ??= seed())));
}
export const getExams = () => load();

// ---------- Result maths (one place) ----------
export const weightsOf = (cls: string, subject: string, s: State = load()) => s.weights[cls]?.[subject] ?? DEFAULT_WEIGHTS;
export const gradeOf = (pct: number, s: State = load()) => {
  const bands = [...s.grades].sort((a, b) => b.min - a.min);
  return bands.find((b) => pct >= b.min) ?? bands[bands.length - 1] ?? { grade: "F", min: 0, point: 0 };
};

/** Average % a student scored in the term's tasks of one kind for a subject (null when none marked). */
function taskPct(kind: string, term: string, cls: string, sec: string, subject: string, id: string) {
  const ts = getAcademics().tasks.filter((t) => t.kind === kind && t.term === term && t.className === cls && t.section === sec && t.subject === subject && t.marks[id] !== undefined);
  if (!ts.length) return null;
  return ts.reduce((a, t) => a + (t.marks[id]! / t.fullMarks) * 100, 0) / ts.length;
}

export interface SubjectResult { subject: string; exam: number | null; ct: number | null; cw: number | null; hw: number | null; total: number; grade: string; point: number; complete: boolean }
/** Term result for one student: weighted parts per subject → grade/point; GPA is 0 if any subject fails. */
export function termResult(term: string, studentId: string, cls: string, sec: string, subjects: string[], s: State = load()) {
  const rows: SubjectResult[] = subjects.map((subject) => {
    const w = weightsOf(cls, subject, s);
    const exam = s.examMarks[rKey(term, cls, sec, subject)]?.[studentId] ?? null;
    const ct = taskPct("Class Test", term, cls, sec, subject, studentId);
    const cw = taskPct("Class Work", term, cls, sec, subject, studentId);
    const hw = taskPct("Home Work", term, cls, sec, subject, studentId);
    // Parts with no marks yet are left out and the rest re-weighted, so missing coursework never counts as zero.
    const parts: [number | null, number][] = [[exam, w.exam], [ct, w.ct], [cw, w.cw], [hw, w.hw]];
    const used = parts.filter(([v, wt]) => v !== null && wt > 0);
    const wsum = used.reduce((a, [, wt]) => a + wt, 0);
    const total = wsum ? Math.round((used.reduce((a, [v, wt]) => a + v! * wt, 0) / wsum) * 10) / 10 : 0;
    const g = gradeOf(total, s);
    const complete = exam !== null;
    return { subject, exam, ct, cw, hw, total, grade: complete ? g.grade : "—", point: complete ? g.point : 0, complete };
  });
  const failed = rows.some((r) => r.complete && r.point === 0);
  const done = rows.filter((r) => r.complete);
  const gpa = done.length && !failed ? Math.round((done.reduce((a, r) => a + r.point, 0) / done.length) * 100) / 100 : 0;
  const avg = done.length ? Math.round((done.reduce((a, r) => a + r.total, 0) / done.length) * 10) / 10 : 0;
  return { rows, gpa, avg, failed, grade: !done.length ? "—" : failed ? "F" : gradeOf(avg, s).grade, complete: rows.every((r) => r.complete) };
}

/** Can sit the exam: eligibility approved, or a valid temporary pass on that date. */
export function canSit(term: string, studentId: string, on = iso(), s: State = load()) {
  if (s.eligibility[rKey(term, studentId)]?.status === "Approved") return "Eligible";
  if (s.passes.some((p) => p.term === term && p.studentId === studentId && p.status === "Approved" && p.start <= on && on <= p.end)) return "Temporary pass";
  return null;
}

// ---------- Actions ----------
export const exams = {
  saveWeights(cls: string, subject: string, w: Weights) {
    if (w.exam + w.ct + w.cw + w.hw !== 100) return "The four parts must add up to 100";
    set((s) => ({ ...s, weights: { ...s.weights, [cls]: { ...s.weights[cls], [subject]: w } } })); return null;
  },
  saveGrades(g: GradeBand[]) {
    if (!g.some((b) => b.min === 0)) return "One grade must start at 0";
    if (new Set(g.map((b) => b.min)).size !== g.length) return "Each grade needs a different minimum mark";
    set((s) => ({ ...s, grades: [...g].sort((a, b) => b.min - a.min) })); return null;
  },
  setExamMarks(key: string, marks: Record<string, number>) { set((s) => ({ ...s, examMarks: { ...s.examMarks, [key]: marks } })); },
  setClassPerf(key: string, marks: Record<string, number>) { set((s) => ({ ...s, classPerf: { ...s.classPerf, [key]: marks } })); },
  setBehaviour(key: string, rows: Record<string, Behaviour>) { set((s) => ({ ...s, behaviour: { ...s.behaviour, [key]: rows } })); },
  publish(key: string, on: boolean) { set((s) => ({ ...s, published: { ...s.published, [key]: on } })); },
  addMonthly(m: Omit<MonthlyReport, "id" | "published">) {
    if (m.to < m.from) return "End date cannot be before start date";
    if (load().monthly.some((x) => x.className === m.className && x.section === m.section && x.from === m.from && x.to === m.to)) return "This report period already exists";
    set((s) => ({ ...s, monthly: [{ ...m, id: uid("MR-"), published: false }, ...s.monthly] })); return null;
  },
  toggleMonthly(id: string) { set((s) => ({ ...s, monthly: s.monthly.map((m) => (m.id === id ? { ...m, published: !m.published } : m)) })); },
  removeMonthly(id: string) { set((s) => ({ ...s, monthly: s.monthly.filter((m) => m.id !== id) })); },
  /** Moves students to the new session/class/section and keeps a promotion record per Student ID. */
  promote(ids: string[], to: Promotion["to"], type: PromotionType) {
    const all = getStudents().students;
    const recs: Promotion[] = [];
    for (const id of ids) {
      const st = all.find((x) => x.id === id); if (!st) continue;
      recs.push({ id: uid("PR-"), studentId: id, date: iso(), type, from: { session: st.session, className: st.className, section: st.section }, to });
      if (type !== "Failed") studentActions.updateStudent({ ...st, session: to.session, className: to.className, section: to.section });
      else studentActions.updateStudent({ ...st, session: to.session });
    }
    set((s) => ({ ...s, promotions: [...recs, ...s.promotions] }));
    return recs.length;
  },
  setEligibility(term: string, ids: string[], status: Approval, by: string) {
    set((s) => ({ ...s, eligibility: { ...s.eligibility, ...Object.fromEntries(ids.map((id) => [rKey(term, id), { status, by, date: iso() }])) } }));
  },
  addPass(p: Omit<TempPass, "id" | "status">) {
    if (p.end < p.start) return "Pass end cannot be before pass start";
    if (load().passes.some((x) => x.studentId === p.studentId && x.term === p.term && x.status !== "Rejected")) return "This student already has a pass for the term";
    set((s) => ({ ...s, passes: [{ ...p, id: uid("TP-"), status: "Pending" }, ...s.passes] })); return null;
  },
  decidePass(id: string, status: Approval) { set((s) => ({ ...s, passes: s.passes.map((p) => (p.id === id ? { ...p, status } : p)) })); },
  addSchedule(x: Omit<ExamSchedule, "id" | "addedOn">) { set((s) => ({ ...s, schedules: [{ ...x, id: uid("ES-"), addedOn: iso() }, ...s.schedules] })); },
  removeSchedule(id: string) { set((s) => ({ ...s, schedules: s.schedules.filter((x) => x.id !== id) })); },
};
