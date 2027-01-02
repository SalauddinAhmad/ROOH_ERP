// Browser side of attendance and term marks. The server is the source of truth: every save goes to the
// server first and attendance is never kept in browser storage. The browser never decides whether a
// save is allowed.
import { useEffect, useState } from "react";
import {
  attendanceDaySummaryFn,
  loadAttendanceFn,
  loadExamMarksFn,
  saveAttendanceFn,
  saveExamMarksFn,
  studentAttendanceFn,
} from "./academic-records.functions";
import type { AttendanceDay, DaySummary } from "./academic-records.server";
import type { Mark } from "./academic-rules";
import { exams, rKey } from "./exam-store";
import type { Term } from "./academic-rules";

export type SaveOutcome = { ok: true } | { ok: false; message: string };

const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "The school server did not respond.";

/** Saves one class register for one date. */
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

/** Student record: every recorded day of one student. Null until the server answers, or if refused. */
export function useStudentAttendance(studentId: string): AttendanceDay[] | null {
  const [got, setGot] = useState<{ id: string; days: AttendanceDay[] } | null>(null);
  useEffect(() => {
    let live = true;
    void studentAttendanceFn({ data: { studentId } })
      .then((days) => {
        if (live && days) setGot({ id: studentId, days });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [studentId]);
  return got?.id === studentId ? got.days : null;
}

/** The school's attendance counts for a date. Null until the server answers, or if refused. */
export function useAttendanceDay(date: string): DaySummary | null {
  const [got, setGot] = useState<{ date: string; summary: DaySummary } | null>(null);
  useEffect(() => {
    let live = true;
    void attendanceDaySummaryFn({ data: { date } })
      .then((summary) => {
        if (live && summary) setGot({ date, summary });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [date]);
  return got?.date === date ? got.summary : null;
}
