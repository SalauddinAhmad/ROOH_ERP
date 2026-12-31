// Server-only: coursework (Home Work, Class Work, Class Test, Term Project) and its marks.
// Marks are keyed by Student ID. Writes need module.academics (teachers). Reads need module.academics
// or module.exams, because result maths (termResult) reads the same marks. Removing a task archives
// it and keeps its marks. Every write is audited in the same transaction.
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { academicTasks, auditLog, students } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { TASK_KINDS, TERMS, type Term, type TaskKind } from "./academic-rules";

export type TaskResult = { ok: true; id?: string } | { ok: false; message: string };
const deny = (message: string) => ({ ok: false as const, message });
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface TaskInput {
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
}

export interface TaskOut {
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

const hasPerm = (actor: StaffIdentity, perm: "module.academics" | "module.exams") =>
  serverPermsOf(actor.role).includes(perm);

const isKind = (k: string): k is TaskKind => (TASK_KINDS as readonly string[]).includes(k);
const isTerm = (t: string): t is Term => (TERMS as readonly string[]).includes(t);

/** Checks the fields that a Task card depends on. The database check constraints repeat the enum rules. */
function taskError(i: TaskInput): string | null {
  if (!isKind(i.kind)) return "Pick a valid work type.";
  if (!isTerm(i.term)) return "Pick a valid term.";
  if (!ISO_DAY.test(i.date)) return "Date must be YYYY-MM-DD.";
  if (!i.className.trim() || !i.section.trim()) return "Pick a class and section.";
  if (!i.subject.trim()) return "Pick a subject.";
  if (!i.title.trim()) return "Give the work a title.";
  if (!Number.isInteger(i.fullMarks) || i.fullMarks < 1 || i.fullMarks > 200)
    return "Full marks must be a whole number from 1 to 200.";
  return null;
}

/** Creates or updates a task. Marks are not touched here; setTaskMarks owns them. */
export async function saveTask(actor: StaffIdentity, input: TaskInput): Promise<TaskResult> {
  if (!hasPerm(actor, "module.academics")) return deny("You do not have access to coursework.");
  const err = taskError(input);
  if (err) return deny(err);
  const { db } = getDb();
  const id = input.id ?? `TK-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
  await db.transaction(async (tx) => {
    const existing = input.id
      ? await tx
          .select({ id: academicTasks.id })
          .from(academicTasks)
          .where(eq(academicTasks.id, input.id))
          .limit(1)
      : [];
    const values = {
      kind: input.kind,
      term: input.term,
      taskDate: input.date,
      className: input.className,
      section: input.section,
      subject: input.subject,
      title: input.title.trim().slice(0, 120),
      details: input.details.trim().slice(0, 1000),
      fullMarks: input.fullMarks,
      addedBy: actor.employeeId,
    };
    if (existing.length) {
      await tx.update(academicTasks).set(values).where(eq(academicTasks.id, id));
    } else {
      await tx.insert(academicTasks).values({ id, ...values, marks: {} });
    }
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: existing.length ? "coursework.updated" : "coursework.created",
      entity: "academic_tasks",
      entityId: id,
      details: { kind: input.kind, term: input.term, subject: input.subject },
    });
  });
  return { ok: true, id };
}

/** Marks for one task. Each mark is 0 to fullMarks. Only students of the task's class are accepted. */
export async function setTaskMarks(
  actor: StaffIdentity,
  taskId: string,
  marks: Record<string, number>,
): Promise<TaskResult> {
  if (!hasPerm(actor, "module.academics")) return deny("You do not have access to coursework.");
  const { db } = getDb();
  const [task] = await db
    .select()
    .from(academicTasks)
    .where(and(eq(academicTasks.id, taskId), isNull(academicTasks.archivedAt)))
    .limit(1);
  if (!task) return deny("That work item was not found.");
  const roster = await db
    .select({ id: students.studentId })
    .from(students)
    .where(
      and(
        eq(students.className, task.className),
        eq(students.section, task.section),
        eq(students.status, "Active"),
      ),
    );
  const rosterIds = new Set(roster.map((r) => r.id));
  const clean: Record<string, number> = {};
  for (const [id, v] of Object.entries(marks)) {
    if (!rosterIds.has(id)) return deny(`${id} is not in ${task.className} - ${task.section}.`);
    if (!Number.isFinite(v) || v < 0 || v > task.fullMarks)
      return deny(`Marks must be between 0 and ${task.fullMarks}.`);
    clean[id] = v;
  }
  await db.transaction(async (tx) => {
    const current = (task.marks ?? {}) as Record<string, number>;
    await tx
      .update(academicTasks)
      .set({ marks: { ...current, ...clean }, addedBy: actor.employeeId })
      .where(eq(academicTasks.id, taskId));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "coursework.marks_saved",
      entity: "academic_tasks",
      entityId: taskId,
      details: { students: Object.keys(clean).length },
    });
  });
  return { ok: true, id: taskId };
}

/** Archives a task. Its marks are kept. */
export async function archiveTask(actor: StaffIdentity, taskId: string): Promise<TaskResult> {
  if (!hasPerm(actor, "module.academics")) return deny("You do not have access to coursework.");
  const { db } = getDb();
  await db.transaction(async (tx) => {
    await tx
      .update(academicTasks)
      .set({ archivedAt: new Date() })
      .where(eq(academicTasks.id, taskId));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "coursework.archived",
      entity: "academic_tasks",
      entityId: taskId,
      details: {},
    });
  });
  return { ok: true, id: taskId };
}

/** Active (not archived) tasks of one class and section. */
export async function listTasks(
  actor: StaffIdentity,
  className: string,
  section: string,
): Promise<TaskOut[] | null> {
  if (!hasPerm(actor, "module.academics") && !hasPerm(actor, "module.exams")) return null;
  const { db } = getDb();
  const rows = await db
    .select()
    .from(academicTasks)
    .where(
      and(
        eq(academicTasks.className, className),
        eq(academicTasks.section, section),
        isNull(academicTasks.archivedAt),
      ),
    );
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind as TaskKind,
    term: r.term as Term,
    date: r.taskDate,
    className: r.className,
    section: r.section,
    subject: r.subject,
    title: r.title,
    details: r.details,
    fullMarks: r.fullMarks,
    marks: (r.marks ?? {}) as Record<string, number>,
    by: r.addedBy ?? "",
  }));
}

/**
 * Guardian side: the class tasks of one student's class & section, carrying only that student's
 * marks. No staff session; the caller must already have verified the guardian session.
 */
export async function listCourseworkForStudent(studentId: string): Promise<TaskOut[]> {
  const { db } = getDb();
  const [st] = await db
    .select({ className: students.className, section: students.section })
    .from(students)
    .where(eq(students.studentId, studentId))
    .limit(1);
  if (!st?.className || !st.section) return [];
  const rows = await db
    .select()
    .from(academicTasks)
    .where(
      and(
        eq(academicTasks.className, st.className),
        eq(academicTasks.section, st.section),
        isNull(academicTasks.archivedAt),
      ),
    );
  return rows.map((r) => {
    const all = (r.marks ?? {}) as Record<string, number>;
    const mine = all[studentId];
    return {
      id: r.id,
      kind: r.kind as TaskKind,
      term: r.term as Term,
      date: r.taskDate,
      className: r.className,
      section: r.section,
      subject: r.subject,
      title: r.title,
      details: r.details,
      fullMarks: r.fullMarks,
      marks: mine === undefined ? {} : { [studentId]: mine },
      by: "",
    };
  });
}
