// Browser side of lesson plans, the diary and project groups. The server is the source of truth:
// every read is fetched from it and every write goes to the server, which then reports the result.
// Pages call reload() after a confirmed write, so nothing is kept in browser storage for these modules.
import { useCallback, useEffect, useState } from "react";
import {
  archiveDiaryEntryFn,
  archiveGroupFn,
  archiveLessonPlanFn,
  decideLessonPlanFn,
  diaryWrittenFn,
  guardianDiaryFn,
  guardianLessonsFn,
  listDiaryFn,
  listGroupsFn,
  listLessonPlansFn,
  listStudentDiaryFn,
  saveDiaryEntryFn,
  saveGroupFn,
  saveLessonPlanFn,
} from "./academic-class-work.functions";
import type { DiaryOut, GroupOut, LessonOut } from "./academic-class-work.server";
import type { LessonInput, DiaryInput, GroupInput } from "./academic-class-work-rules";

export type ClassWorkOutcome = { ok: true; id?: string } | { ok: false; message: string };
export type { LessonOut, DiaryOut, GroupOut };

const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "The school server did not respond.";

/** A server list with a reload() for after each write. `rows` is null until the first answer. */
function useServerList<T>(
  load: () => Promise<T[] | null>,
  ready: boolean,
  key: string,
): { rows: T[]; reload: () => void } {
  const [got, setGot] = useState<{ key: string; rows: T[] } | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    void load().then((rows) => {
      if (live && rows) setGot({ key, rows });
    });
    return () => {
      live = false;
    };
    // load is rebuilt each render; key and tick describe what it reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, key, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { rows: got?.key === key ? got.rows : [], reload };
}

// ---------- Lesson plans ----------

export function useLessonPlans() {
  return useServerList<LessonOut>(
    async () => (await listLessonPlansFn()) ?? null,
    true,
    "lesson-plans",
  );
}

export async function sendLessonPlan(
  d: LessonInput & { id?: string | undefined },
): Promise<ClassWorkOutcome> {
  try {
    const res = await saveLessonPlanFn({ data: { ...(d.id ? { id: d.id } : {}), ...d } });
    return res.ok ? { ok: true, ...(res.id ? { id: res.id } : {}) } : res;
  } catch (e) {
    return { ok: false, message: errorText(e) };
  }
}

export async function decideLessonPlan(
  id: string,
  decision: "Approved" | "Returned",
): Promise<ClassWorkOutcome> {
  try {
    return await decideLessonPlanFn({ data: { id, decision } });
  } catch (e) {
    return { ok: false, message: errorText(e) };
  }
}

export async function removeLessonPlan(id: string): Promise<ClassWorkOutcome> {
  try {
    return await archiveLessonPlanFn({ data: { id } });
  } catch (e) {
    return { ok: false, message: errorText(e) };
  }
}

/** Guardian portal: approved plans of the signed-in student's class. Empty when not signed in. */
export function useGuardianLessons(): LessonOut[] {
  const [rows, setRows] = useState<LessonOut[]>([]);
  useEffect(() => {
    let live = true;
    void guardianLessonsFn().then((r) => {
      if (live && r) setRows(r);
    });
    return () => {
      live = false;
    };
  }, []);
  return rows;
}

// ---------- Diary ----------

export function useClassDiary(cls: string, sec: string) {
  return useServerList<DiaryOut>(
    async () => (await listDiaryFn({ data: { className: cls, section: sec } })) ?? null,
    !!cls && !!sec,
    `diary|${cls}|${sec}`,
  );
}

export async function sendDiaryEntry(d: DiaryInput): Promise<ClassWorkOutcome> {
  try {
    return await saveDiaryEntryFn({ data: d });
  } catch (e) {
    return { ok: false, message: errorText(e) };
  }
}

export async function removeDiaryEntry(id: string): Promise<ClassWorkOutcome> {
  try {
    return await archiveDiaryEntryFn({ data: { id } });
  } catch (e) {
    return { ok: false, message: errorText(e) };
  }
}

/** Student record: the student's diary notes and project groups, from the server. */
export function useStudentDiary(studentId: string) {
  const [got, setGot] = useState<{ diary: DiaryOut[]; groups: GroupOut[] } | null>(null);
  useEffect(() => {
    let live = true;
    void listStudentDiaryFn({ data: { studentId } }).then((r) => {
      if (live && r) setGot(r);
    });
    return () => {
      live = false;
    };
  }, [studentId]);
  return got;
}

/** Guardian portal: the signed-in student's own diary notes. Empty when not signed in. */
export function useGuardianDiary(): DiaryOut[] {
  const [rows, setRows] = useState<DiaryOut[]>([]);
  useEffect(() => {
    let live = true;
    void guardianDiaryFn().then((r) => {
      if (live && r) setRows(r);
    });
    return () => {
      live = false;
    };
  }, []);
  return rows;
}

/** Whether the school has a diary note today. Used by the daily task list. False until answered. */
export function useDiaryWrittenToday(date: string): boolean {
  const [written, setWritten] = useState(false);
  useEffect(() => {
    let live = true;
    void diaryWrittenFn({ data: { date } })
      .then((r) => {
        if (live) setWritten(r === true);
      })
      .catch(() => {
        if (live) setWritten(false);
      });
    return () => {
      live = false;
    };
  }, [date]);
  return written;
}

// ---------- Project groups ----------

export function useClassGroups(cls: string, sec: string) {
  return useServerList<GroupOut>(
    async () => (await listGroupsFn({ data: { className: cls, section: sec } })) ?? null,
    !!cls && !!sec,
    `groups|${cls}|${sec}`,
  );
}

export async function sendGroup(
  g: GroupInput & { id?: string | undefined },
): Promise<ClassWorkOutcome> {
  try {
    const res = await saveGroupFn({ data: { ...(g.id ? { id: g.id } : {}), ...g } });
    return res.ok ? { ok: true, ...(res.id ? { id: res.id } : {}) } : res;
  } catch (e) {
    return { ok: false, message: errorText(e) };
  }
}

export async function removeGroup(id: string): Promise<ClassWorkOutcome> {
  try {
    return await archiveGroupFn({ data: { id } });
  } catch (e) {
    return { ok: false, message: errorText(e) };
  }
}
