// Browser side of exam configuration and decisions. The server is the source of truth: every save goes
// to the server first, and only a confirmed save is mirrored into the local cache that other exam pages
// still read (the cache is removed in B7). The browser never decides whether a save is allowed.
import {
  loadEligibilityFn,
  requestPassFn,
  decidePassFn,
  saveBehaviourFn,
  saveClassPerfFn,
  saveGradesFn,
  saveWeightsFn,
  setEligibilityFn,
  setPublishedFn,
  addScheduleFn,
  removeScheduleFn,
  listSchedulesFn,
  clearClassGradesFn,
  loadClassPerfFn,
  listPassesFn,
  loadBehaviourFn,
  loadPublishedFn,
  getScheduleFileFn,
  createMonthlyFn,
  setMonthlyPublishedFn,
  archiveMonthlyFn,
  listMonthlyFn,
  promoteStudentsFn,
  listPromotionsFn,
} from "./exam-config.functions";
import { loadDueFlagsFn } from "./finance-fees.functions";
import {
  exams,
  rKey,
  type Approval,
  type Behaviour,
  type GradeBand,
  type Weights,
} from "./exam-store";
import type { Term } from "./academic-rules";
import { refreshStaffExams } from "./exam-snapshot-client";
import { refreshStudents } from "./student-store";

export type ConfigOutcome = { ok: true; id?: string } | { ok: false; message: string };

const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "The school server did not respond.";

async function run<T extends { ok: boolean; message?: string; id?: string }>(
  call: () => Promise<T>,
  mirror: (res: T) => void,
): Promise<ConfigOutcome> {
  try {
    const res = await call();
    if (!res.ok) return { ok: false, message: res.message ?? "Save refused" };
    mirror(res);
    return res.id === undefined ? { ok: true } : { ok: true, id: res.id };
  } catch (e) {
    return { ok: false, message: errorText(e) };
  }
}

export function saveWeights(cls: string, subject: string, w: Weights) {
  return run(
    () => saveWeightsFn({ data: { className: cls, subject, ...w } }),
    () => exams.saveWeights(cls, subject, w),
  );
}

/** Saves the default scale (no class) or one class's own scale. */
export function saveGrades(rows: GradeBand[], cls?: string) {
  return run(
    () =>
      saveGradesFn({
        data: {
          scope: cls ?? "",
          bands: rows.map((b) => ({
            grade: b.grade,
            min: b.min,
            point: b.point,
            ...(b.remark ? { remark: b.remark } : {}),
          })),
        },
      }),
    () => exams.saveGrades(rows, cls),
  );
}

export function clearClassGrades(cls: string) {
  return run(
    () => clearClassGradesFn({ data: { className: cls } }),
    () => exams.clearClassGrades(cls),
  );
}

export function saveClassPerf(
  term: Term,
  cls: string,
  sec: string,
  subject: string,
  marks: Record<string, number>,
) {
  return run(
    () => saveClassPerfFn({ data: { term, className: cls, section: sec, subject, marks } }),
    () => exams.setClassPerf(rKey(term, cls, sec, subject), marks),
  );
}

export function saveBehaviour(
  term: Term,
  cls: string,
  sec: string,
  rows: Record<string, Behaviour>,
) {
  return run(
    () => saveBehaviourFn({ data: { term, className: cls, section: sec, rows } }),
    () => exams.setBehaviour(rKey(term, cls, sec), rows),
  );
}

/** Saved behaviour ratings for one class and section, per Student ID. Null when the server refuses. */
export async function fetchBehaviour(term: Term, cls: string, sec: string) {
  try {
    return (await loadBehaviourFn({ data: { term, className: cls, section: sec } })) ?? null;
  } catch {
    return null;
  }
}

export function setPublished(term: Term, cls: string, sec: string, published: boolean) {
  return run(
    () => setPublishedFn({ data: { term, className: cls, section: sec, published } }),
    () => exams.publish(rKey(term, cls, sec), published),
  );
}

export function setEligibility(term: Term, ids: string[], status: Approval) {
  return run(
    () =>
      setEligibilityFn({
        data: { term, studentIds: ids, status },
      }),
    () => exams.setEligibility(term, ids, status, ""),
  );
}

/** Saved class-performance marks for one subject, per Student ID. Null when the server refuses. */
export async function fetchClassPerf(term: Term, cls: string, sec: string, subject: string) {
  try {
    return (
      (await loadClassPerfFn({ data: { term, className: cls, section: sec, subject } })) ?? null
    );
  } catch {
    return null;
  }
}

/** Eligibility decisions for a term, per Student ID. Null when the server refuses. */
export async function fetchEligibility(term: Term) {
  try {
    return (await loadEligibilityFn({ data: { term } })) ?? null;
  } catch {
    return null;
  }
}

export type DueFlags = Record<string, "due" | "clear">;

/** Clear or due per Student ID, with no amounts. Null when the server refuses or does not answer. */
export async function fetchDueFlags(studentIds: string[]): Promise<DueFlags | null> {
  if (!studentIds.length) return {};
  try {
    const res = await loadDueFlagsFn({ data: { studentIds } });
    return res.ok ? res.flags : null;
  } catch {
    return null;
  }
}

/** Every temporary pass, newest first. Null when the server refuses. */
export async function fetchPasses() {
  try {
    return (await listPassesFn()) ?? null;
  } catch {
    return null;
  }
}

export function requestPass(p: {
  term: Term;
  studentId: string;
  exam: string;
  start: string;
  end: string;
}) {
  return run(
    () => requestPassFn({ data: p }),
    () => undefined,
  );
}

export function decidePass(id: string, status: "Approved" | "Rejected") {
  return run(
    () => decidePassFn({ data: { id, status } }),
    () => undefined,
  );
}

export interface RoutineUpload {
  name: string;
  type: string;
  size: number;
  data: string;
}

/** Stores a timetable entry, with an optional routine file (PDF or image, 2 MB at most). */
export function addSchedule(examType: string, cls: string, title: string, file?: RoutineUpload) {
  return run(
    () =>
      addScheduleFn({
        data: {
          examType: examType as "Class Test" | "Mid Term" | "Final Term",
          className: cls,
          title,
          ...(file ? { file } : {}),
        },
      }),
    () => undefined,
  );
}

/** Reads one routine file's body. Null when refused or missing. */
export async function fetchScheduleFile(id: string) {
  try {
    return (await getScheduleFileFn({ data: { id } })) ?? null;
  } catch {
    return null;
  }
}

/** Whether results of one class and section are published, from the server. Null when refused. */
export async function fetchPublished(term: Term, cls: string, sec: string) {
  try {
    return (await loadPublishedFn({ data: { term, className: cls, section: sec } })) ?? null;
  } catch {
    return null;
  }
}

export interface MonthlyDraft {
  term: Term;
  className: string;
  section: string;
  from: string;
  to: string;
}

export function createMonthly(d: MonthlyDraft) {
  return run(
    () => createMonthlyFn({ data: d }),
    () => undefined,
  );
}

export function setMonthlyPublished(id: string, published: boolean) {
  return run(
    () => setMonthlyPublishedFn({ data: { id, published } }),
    () => undefined,
  );
}

export function archiveMonthly(id: string) {
  return run(
    () => archiveMonthlyFn({ data: { id } }),
    () => undefined,
  );
}

export async function fetchMonthly() {
  try {
    return (await listMonthlyFn()) ?? null;
  } catch {
    return null;
  }
}

export interface PromoteDraft {
  studentIds: string[];
  toSession: string;
  toClass: string;
  toSection: string;
  promotionType: "Passed" | "Failed" | "Conditional";
}

/** Promotes on the server first, then reads the students and promotion records back from it. */
export async function promoteStudents(
  d: PromoteDraft,
): Promise<ConfigOutcome & { moved?: number; skipped?: number }> {
  try {
    const res = await promoteStudentsFn({ data: d });
    if (!res.ok) return { ok: false, message: res.message ?? "Promotion refused" };
    await Promise.all([refreshStudents(), refreshStaffExams()]);
    return { ok: true, moved: res.moved, skipped: res.skipped };
  } catch (e) {
    return { ok: false, message: errorText(e) };
  }
}

export async function fetchPromotions(studentIds: string[]) {
  try {
    return (await listPromotionsFn({ data: { studentIds } })) ?? null;
  } catch {
    return null;
  }
}

export function removeSchedule(id: string) {
  return run(
    () => removeScheduleFn({ data: { id } }),
    () => undefined,
  );
}

export async function fetchSchedules() {
  try {
    return (await listSchedulesFn()) ?? null;
  } catch {
    return null;
  }
}
