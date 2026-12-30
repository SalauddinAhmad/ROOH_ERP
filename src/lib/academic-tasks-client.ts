// Browser side of coursework (class tests, homework, classwork, term projects) and their marks.
// The server is the source of truth: every write goes to the server first, and only a confirmed
// save is mirrored into the local academics cache that other pages still read (removed in B7).
import { archiveTaskFn, listTasksFn, saveTaskFn, setTaskMarksFn } from "./academic-tasks.functions";
import { academics, getAcademics, type Task } from "./academic-store";
import type { Term, TaskKind } from "./academic-rules";

export type TaskOutcome = { ok: true; id?: string } | { ok: false; message: string };

export interface TaskDraft {
  id?: string | undefined;
  kind: TaskKind;
  term: Term;
  date: string;
  className: string;
  section: string;
  subject: string;
  title: string;
  details: string;
  fullMarks: number;
  by: string;
}

const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "The school server did not respond.";

export async function saveTask(d: TaskDraft): Promise<TaskOutcome> {
  try {
    const res = await saveTaskFn({
      data: {
        ...(d.id ? { id: d.id } : {}),
        kind: d.kind,
        term: d.term,
        date: d.date,
        className: d.className,
        section: d.section,
        subject: d.subject,
        title: d.title,
        details: d.details,
        fullMarks: d.fullMarks,
      },
    });
    if (!res.ok) return { ok: false, message: res.message ?? "Save refused" };
    const id = res.id ?? d.id;
    if (!id) return { ok: false, message: "Save refused" };
    academics.saveTask({
      id,
      kind: d.kind,
      term: d.term,
      date: d.date,
      className: d.className,
      section: d.section,
      subject: d.subject,
      title: d.title,
      details: d.details,
      fullMarks: d.fullMarks,
      marks: getAcademics().tasks.find((t) => t.id === id)?.marks ?? {},
      by: d.by,
    });
    return { ok: true, id };
  } catch (e) {
    return { ok: false, message: errorText(e) };
  }
}

export async function setTaskMarks(
  id: string,
  marks: Record<string, number>,
): Promise<TaskOutcome> {
  try {
    const res = await setTaskMarksFn({ data: { taskId: id, marks } });
    if (!res.ok) return { ok: false, message: res.message ?? "Save refused" };
    // The server merges marks; the mirror must merge the same way.
    const cur = getAcademics().tasks.find((t) => t.id === id)?.marks ?? {};
    academics.setMarks(id, { ...cur, ...marks });
    return { ok: true };
  } catch (e) {
    return { ok: false, message: errorText(e) };
  }
}

export async function archiveTask(id: string): Promise<TaskOutcome> {
  try {
    const res = await archiveTaskFn({ data: { id } });
    if (!res.ok) return { ok: false, message: res.message ?? "Remove refused" };
    academics.removeTask(id);
    return { ok: true };
  } catch (e) {
    return { ok: false, message: errorText(e) };
  }
}

/** Live (non-archived) coursework for one class and section, or null when refused or offline. */
export async function fetchTasks(className: string, section: string): Promise<Task[] | null> {
  try {
    const rows = await listTasksFn({ data: { className, section } });
    return rows ?? null;
  } catch {
    return null;
  }
}
