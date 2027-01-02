// Server-only: lesson plans, the diary and project groups of one class. Writes need module.academics
// (teachers) and the server repeats every rule in academic-class-work-rules.ts. A lesson plan is
// approved by someone other than its sender. Removing a record archives it; nothing is hard-deleted.
// Every write is audited in the same transaction. Guardian reads take a Student ID only after the
// caller has verified the guardian session.
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  academicDiary,
  academicGroups,
  academicLessonPlans,
  academicTasks,
  auditLog,
  employees,
  students,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { dhakaToday } from "./academic-records.server";
import {
  diaryProblem,
  groupProblem,
  lessonDecideProblem,
  lessonProblem,
  type DiaryInput,
  type GroupInput,
  type LessonDecision,
  type LessonInput,
} from "./academic-class-work-rules";
import type { Term } from "./academic-rules";

export type ClassWorkResult = { ok: true; id?: string } | { ok: false; message: string };
const deny = (message: string) => ({ ok: false as const, message });

/** Shapes the browser screens already use (see academic-store.ts), so the pages change only their source. */
export interface LessonOut {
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
  decidedBy?: string | undefined;
}
export interface DiaryOut {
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
export interface GroupOut {
  id: string;
  className: string;
  section: string;
  name: string;
  subject: string;
  topic: string;
  members: string[];
}

const hasPerm = (actor: StaffIdentity, perm: "module.academics" | "module.students") =>
  serverPermsOf(actor.role).includes(perm);
const canWrite = (a: StaffIdentity) => hasPerm(a, "module.academics");
const canRead = (a: StaffIdentity) =>
  hasPerm(a, "module.academics") || hasPerm(a, "module.students");
const newId = (p: string) => `${p}-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;

type Db = ReturnType<typeof getDb>["db"];

/** Employee names for the "by" column. Missing employees show the ID. */
async function namesOf(db: Db, ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))];
  const map = new Map<string, string>();
  if (!unique.length) return map;
  const rows = await db
    .select({ id: employees.employeeId, name: employees.name })
    .from(employees)
    .where(inArray(employees.employeeId, unique));
  for (const r of rows) map.set(r.id, r.name);
  return map;
}

/** Active students of one class and section. Used to refuse a Student ID that is not in the class. */
async function rosterIds(db: Db, className: string, section: string): Promise<Set<string>> {
  const rows = await db
    .select({ id: students.studentId })
    .from(students)
    .where(
      and(
        eq(students.className, className),
        eq(students.section, section),
        eq(students.status, "Active"),
      ),
    );
  return new Set(rows.map((r) => r.id));
}

// ---------- Lesson plans ----------

/** Sends a plan for approval. Editing a plan sends it again and clears the earlier decision. */
export async function saveLessonPlan(
  actor: StaffIdentity,
  input: LessonInput & { id?: string | undefined },
): Promise<ClassWorkResult> {
  if (!canWrite(actor)) return deny("You do not have access to lesson plans.");
  const problem = lessonProblem(input);
  if (problem) return deny(problem);
  const { db } = getDb();
  const id = input.id ?? newId("LP");
  return db.transaction(async (tx) => {
    const [cur] = await tx
      .select({ id: academicLessonPlans.id, archivedAt: academicLessonPlans.archivedAt })
      .from(academicLessonPlans)
      .where(eq(academicLessonPlans.id, id))
      .for("update")
      .limit(1);
    if (cur?.archivedAt) return deny("That lesson plan was removed.");
    const values = {
      term: input.term,
      className: input.className.trim(),
      subject: input.subject.trim(),
      week: input.week,
      chapter: input.chapter.trim(),
      topic: input.topic.trim(),
      lesson: input.lesson.trim(),
      duration: input.duration.trim(),
      status: "Pending",
      submittedBy: actor.employeeId,
      submittedOn: dhakaToday(),
      decidedBy: null,
      decidedOn: null,
    };
    if (cur) await tx.update(academicLessonPlans).set(values).where(eq(academicLessonPlans.id, id));
    else await tx.insert(academicLessonPlans).values({ id, ...values });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: cur ? "lesson_plan.resubmitted" : "lesson_plan.submitted",
      entity: "academic_lesson_plans",
      entityId: id,
      details: { className: values.className, subject: values.subject, week: values.week },
    });
    return { ok: true as const, id };
  });
}

/** The approver approves or returns a Pending plan. Only a Pending plan can be decided, once. */
export async function decideLessonPlan(
  actor: StaffIdentity,
  id: string,
  decision: LessonDecision,
): Promise<ClassWorkResult> {
  if (!canWrite(actor)) return deny("You do not have access to lesson plans.");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [cur] = await tx
      .select()
      .from(academicLessonPlans)
      .where(and(eq(academicLessonPlans.id, id), isNull(academicLessonPlans.archivedAt)))
      .for("update")
      .limit(1);
    if (!cur) return deny("Lesson plan not found.");
    const problem = lessonDecideProblem({
      status: cur.status,
      submittedBy: cur.submittedBy,
      actorId: actor.employeeId,
      decision,
    });
    if (problem) return deny(problem);
    await tx
      .update(academicLessonPlans)
      .set({ status: decision, decidedBy: actor.employeeId, decidedOn: dhakaToday() })
      .where(eq(academicLessonPlans.id, id));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: decision === "Approved" ? "lesson_plan.approved" : "lesson_plan.returned",
      entity: "academic_lesson_plans",
      entityId: id,
      details: {},
    });
    return { ok: true as const, id };
  });
}

export async function archiveLessonPlan(
  actor: StaffIdentity,
  id: string,
): Promise<ClassWorkResult> {
  if (!canWrite(actor)) return deny("You do not have access to lesson plans.");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [cur] = await tx
      .select({ id: academicLessonPlans.id })
      .from(academicLessonPlans)
      .where(and(eq(academicLessonPlans.id, id), isNull(academicLessonPlans.archivedAt)))
      .limit(1);
    if (!cur) return deny("Lesson plan not found.");
    await tx
      .update(academicLessonPlans)
      .set({ archivedAt: new Date() })
      .where(eq(academicLessonPlans.id, id));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "lesson_plan.archived",
      entity: "academic_lesson_plans",
      entityId: id,
      details: {},
    });
    return { ok: true as const, id };
  });
}

function lessonOut(
  r: typeof academicLessonPlans.$inferSelect,
  names: Map<string, string>,
): LessonOut {
  return {
    id: r.id,
    term: r.term as Term,
    className: r.className,
    subject: r.subject,
    week: r.week,
    chapter: r.chapter,
    topic: r.topic,
    lesson: r.lesson,
    duration: r.duration,
    submittedOn: r.submittedOn,
    by: names.get(r.submittedBy ?? "") ?? r.submittedBy ?? "",
    status: r.status as LessonOut["status"],
    decidedBy: r.decidedBy ?? undefined,
  };
}

/** Every active lesson plan. Staff with module.academics or module.students may read them. */
export async function listLessonPlans(actor: StaffIdentity): Promise<LessonOut[] | null> {
  if (!canRead(actor)) return null;
  const { db } = getDb();
  const rows = await db
    .select()
    .from(academicLessonPlans)
    .where(isNull(academicLessonPlans.archivedAt));
  const names = await namesOf(
    db,
    rows.map((r) => r.submittedBy ?? ""),
  );
  return rows.map((r) => lessonOut(r, names));
}

/** Guardian portal: approved plans of the student's class. The caller must already have verified the session. */
export async function listApprovedLessonsForStudent(studentId: string): Promise<LessonOut[]> {
  const { db } = getDb();
  const [st] = await db
    .select({ className: students.className })
    .from(students)
    .where(eq(students.studentId, studentId))
    .limit(1);
  if (!st?.className) return [];
  const rows = await db
    .select()
    .from(academicLessonPlans)
    .where(
      and(
        eq(academicLessonPlans.className, st.className),
        eq(academicLessonPlans.status, "Approved"),
        isNull(academicLessonPlans.archivedAt),
      ),
    );
  const names = await namesOf(
    db,
    rows.map((r) => r.submittedBy ?? ""),
  );
  // Guardians get no staff Employee IDs: the approver's ID stays on the server.
  return rows.map((r) => ({ ...lessonOut(r, names), decidedBy: undefined }));
}

// ---------- Diary ----------

/** Adds a diary note. A note for one student must be a student of the class; task links must be in the class and term. */
export async function saveDiaryEntry(
  actor: StaffIdentity,
  input: DiaryInput,
): Promise<ClassWorkResult> {
  if (!canWrite(actor)) return deny("You do not have access to the diary.");
  const problem = diaryProblem(input);
  if (problem) return deny(problem);
  const { db } = getDb();
  if (input.studentId) {
    const roster = await rosterIds(db, input.className, input.section);
    if (!roster.has(input.studentId))
      return deny(
        `${input.studentId} is not an active student of ${input.className} - ${input.section}.`,
      );
  }
  for (const taskId of [input.homeworkId, input.classworkId]) {
    if (!taskId) continue;
    const [task] = await db
      .select({ id: academicTasks.id })
      .from(academicTasks)
      .where(
        and(
          eq(academicTasks.id, taskId),
          eq(academicTasks.className, input.className),
          eq(academicTasks.section, input.section),
          eq(academicTasks.term, input.term),
          isNull(academicTasks.archivedAt),
        ),
      )
      .limit(1);
    if (!task) return deny("The homework or class work is not in this class and term.");
  }
  const id = newId("DY");
  await db.transaction(async (tx) => {
    await tx.insert(academicDiary).values({
      id,
      entryDate: input.date,
      term: input.term,
      className: input.className,
      section: input.section,
      studentId: input.studentId || null,
      subject: input.subject.trim(),
      homeworkId: input.homeworkId,
      classworkId: input.classworkId,
      note: input.note.trim(),
      addedBy: actor.employeeId,
    });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "diary.added",
      entity: "academic_diary",
      entityId: id,
      details: { className: input.className, section: input.section, subject: input.subject },
    });
  });
  return { ok: true, id };
}

export async function archiveDiaryEntry(
  actor: StaffIdentity,
  id: string,
): Promise<ClassWorkResult> {
  if (!canWrite(actor)) return deny("You do not have access to the diary.");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [cur] = await tx
      .select({ id: academicDiary.id })
      .from(academicDiary)
      .where(and(eq(academicDiary.id, id), isNull(academicDiary.archivedAt)))
      .limit(1);
    if (!cur) return deny("Diary note not found.");
    await tx.update(academicDiary).set({ archivedAt: new Date() }).where(eq(academicDiary.id, id));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "diary.archived",
      entity: "academic_diary",
      entityId: id,
      details: {},
    });
    return { ok: true as const, id };
  });
}

function diaryOut(r: typeof academicDiary.$inferSelect, names: Map<string, string>): DiaryOut {
  return {
    id: r.id,
    date: r.entryDate,
    term: r.term as Term,
    className: r.className,
    section: r.section,
    studentId: r.studentId ?? "",
    subject: r.subject,
    homeworkId: r.homeworkId,
    classworkId: r.classworkId,
    note: r.note,
    by: names.get(r.addedBy ?? "") ?? r.addedBy ?? "",
  };
}

/** Active diary notes of one class and section. */
export async function listDiaryForClass(
  actor: StaffIdentity,
  className: string,
  section: string,
): Promise<DiaryOut[] | null> {
  if (!canRead(actor)) return null;
  const { db } = getDb();
  const rows = await db
    .select()
    .from(academicDiary)
    .where(
      and(
        eq(academicDiary.className, className),
        eq(academicDiary.section, section),
        isNull(academicDiary.archivedAt),
      ),
    );
  const names = await namesOf(
    db,
    rows.map((r) => r.addedBy ?? ""),
  );
  return rows.map((r) => diaryOut(r, names));
}

/** Diary notes a staff member sees on a student record: the student's own notes and the class notes. */
export async function listDiaryForStudent(
  actor: StaffIdentity,
  studentId: string,
): Promise<DiaryOut[] | null> {
  if (!canRead(actor)) return null;
  const { db } = getDb();
  const [st] = await db
    .select({ className: students.className, section: students.section })
    .from(students)
    .where(eq(students.studentId, studentId))
    .limit(1);
  if (!st) return [];
  const rows = await db
    .select()
    .from(academicDiary)
    .where(
      and(
        isNull(academicDiary.archivedAt),
        sql`(${academicDiary.studentId} = ${studentId} or (${academicDiary.studentId} is null and ${academicDiary.className} = ${st.className} and ${academicDiary.section} = ${st.section}))`,
      ),
    );
  const names = await namesOf(
    db,
    rows.map((r) => r.addedBy ?? ""),
  );
  return rows.map((r) => diaryOut(r, names));
}

/** Guardian portal: notes written for this student only, as the portal has always shown them. */
export async function listDiaryForGuardian(studentId: string): Promise<DiaryOut[]> {
  const { db } = getDb();
  const rows = await db
    .select()
    .from(academicDiary)
    .where(and(eq(academicDiary.studentId, studentId), isNull(academicDiary.archivedAt)));
  const names = await namesOf(
    db,
    rows.map((r) => r.addedBy ?? ""),
  );
  return rows.map((r) => diaryOut(r, names));
}

/** Whether any diary note exists for the date. The daily task list uses this to tick "diary written". */
export async function diaryWrittenOn(actor: StaffIdentity, date: string): Promise<boolean> {
  if (!canRead(actor)) return false;
  const { db } = getDb();
  const [hit] = await db
    .select({ id: academicDiary.id })
    .from(academicDiary)
    .where(and(eq(academicDiary.entryDate, date), isNull(academicDiary.archivedAt)))
    .limit(1);
  return !!hit;
}

// ---------- Project groups ----------

/**
 * Creates or updates a group. A student can be in one group per subject in the class: the lock on the
 * class, section and subject makes two saves at once run one after the other.
 */
export async function saveGroup(
  actor: StaffIdentity,
  input: GroupInput & { id?: string | undefined },
): Promise<ClassWorkResult> {
  if (!canWrite(actor)) return deny("You do not have access to group projects.");
  const problem = groupProblem(input);
  if (problem) return deny(problem);
  const { db } = getDb();
  const roster = await rosterIds(db, input.className, input.section);
  const members = input.members.map((m) => m.trim());
  const outside = members.find((m) => !roster.has(m));
  if (outside)
    return deny(`${outside} is not an active student of ${input.className} - ${input.section}.`);
  const id = input.id ?? newId("GP");
  const lockKey = `academic_groups:${input.className}|${input.section}|${input.subject.trim()}`;
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${lockKey}))`);
    const [cur] = await tx
      .select({ id: academicGroups.id, archivedAt: academicGroups.archivedAt })
      .from(academicGroups)
      .where(eq(academicGroups.id, id))
      .limit(1);
    if (cur?.archivedAt) return deny("That group was removed.");
    const others = await tx
      .select({ members: academicGroups.members })
      .from(academicGroups)
      .where(
        and(
          eq(academicGroups.className, input.className),
          eq(academicGroups.section, input.section),
          eq(academicGroups.subject, input.subject.trim()),
          isNull(academicGroups.archivedAt),
          sql`${academicGroups.id} <> ${id}`,
        ),
      );
    const taken = new Set(others.flatMap((o) => (o.members as string[]) ?? []));
    if (members.some((m) => taken.has(m)))
      return deny("A student is already in another group for this subject.");
    const values = {
      className: input.className,
      section: input.section,
      name: input.name.trim(),
      subject: input.subject.trim(),
      topic: input.topic.trim(),
      members,
      addedBy: actor.employeeId,
    };
    if (cur) await tx.update(academicGroups).set(values).where(eq(academicGroups.id, id));
    else await tx.insert(academicGroups).values({ id, ...values });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: cur ? "group.updated" : "group.created",
      entity: "academic_groups",
      entityId: id,
      details: { className: input.className, section: input.section, members: members.length },
    });
    return { ok: true as const, id };
  });
}

export async function archiveGroup(actor: StaffIdentity, id: string): Promise<ClassWorkResult> {
  if (!canWrite(actor)) return deny("You do not have access to group projects.");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [cur] = await tx
      .select({ id: academicGroups.id })
      .from(academicGroups)
      .where(and(eq(academicGroups.id, id), isNull(academicGroups.archivedAt)))
      .limit(1);
    if (!cur) return deny("Group not found.");
    await tx
      .update(academicGroups)
      .set({ archivedAt: new Date() })
      .where(eq(academicGroups.id, id));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "group.archived",
      entity: "academic_groups",
      entityId: id,
      details: {},
    });
    return { ok: true as const, id };
  });
}

function groupOut(r: typeof academicGroups.$inferSelect): GroupOut {
  return {
    id: r.id,
    className: r.className,
    section: r.section,
    name: r.name,
    subject: r.subject,
    topic: r.topic,
    members: (r.members as string[]) ?? [],
  };
}

export async function listGroups(
  actor: StaffIdentity,
  className: string,
  section: string,
): Promise<GroupOut[] | null> {
  if (!canRead(actor)) return null;
  const { db } = getDb();
  const rows = await db
    .select()
    .from(academicGroups)
    .where(
      and(
        eq(academicGroups.className, className),
        eq(academicGroups.section, section),
        isNull(academicGroups.archivedAt),
      ),
    );
  return rows.map(groupOut);
}

/** Groups that contain one student, for the student record. */
export async function listGroupsForStudent(
  actor: StaffIdentity,
  studentId: string,
): Promise<GroupOut[] | null> {
  if (!canRead(actor)) return null;
  const { db } = getDb();
  const [st] = await db
    .select({ className: students.className, section: students.section })
    .from(students)
    .where(eq(students.studentId, studentId))
    .limit(1);
  if (!st?.className || !st.section) return [];
  const rows = await db
    .select()
    .from(academicGroups)
    .where(
      and(
        eq(academicGroups.className, st.className),
        eq(academicGroups.section, st.section),
        isNull(academicGroups.archivedAt),
      ),
    );
  return rows.map(groupOut).filter((g) => g.members.includes(studentId));
}
