// Browser side of attendance and term marks. The server is the source of truth: every save goes to the
// server first, and only a confirmed save is mirrored into the local cache that dashboards still read
// (that cache is removed in B7). The browser never decides whether a save is allowed.
import {
  loadAttendanceFn,
  loadExamMarksFn,
  saveAttendanceFn,
  saveExamMarksFn,
} from "./academic-records.functions";
import { academics, type Mark } from "./academic-store";
import { exams, rKey } from "./exam-store";
import type { Term } from "./academic-rules";

export type SaveOutcome = { ok: true } | { ok: false; message: string };

const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "The school server did not respond.";

/** Saves one class register for one date and mirrors it into the local cache on success. */
export async function saveRegister(
  cls: string,
  sec: string,
  date: string,
  special: boolean,
  marks: Record<string, Mark>,
): Promise<SaveOutcome> {
  try {
    const res = await saveAttendanceFn({
      data: { className: cls, section: sec, date, special, marks },
    });
    if (!res.ok) return { ok: false, message: res.message };
    academics.saveAttendance(`${cls}|${sec}|${date}`, marks);
    return { ok: true };
  } catch (e) {
    return { ok: false, message: errorText(e) };
  }
}

/** The saved register for one class and date. Null when the server refuses (for example no access). */
export async function fetchRegister(cls: string, sec: string, date: string) {
  try {
    const marks = await loadAttendanceFn({ data: { className: cls, section: sec, date } });
    return marks ?? null;
  } catch {
    return null;
  }
}

/** Saves term marks for one subject and mirrors them into the local cache on success. */
export async function saveMarks(
  term: Term,
  cls: string,
  sec: string,
  subject: string,
  marks: Record<string, number>,
): Promise<SaveOutcome> {
  try {
    const res = await saveExamMarksFn({
      data: { term, className: cls, section: sec, subject, marks },
    });
    if (!res.ok) return { ok: false, message: res.message };
    exams.setExamMarks(rKey(term, cls, sec, subject), marks);
    return { ok: true };
  } catch (e) {
    return { ok: false, message: errorText(e) };
  }
}

/** Saved marks for one subject, per Student ID. Null when the server refuses. */
export async function fetchMarks(term: Term, cls: string, sec: string, subject: string) {
  try {
    return (
      (await loadExamMarksFn({ data: { term, className: cls, section: sec, subject } })) ?? null
    );
  } catch {
    return null;
  }
}
