// Server-only: class sections, class teachers, subjects, periods and the class routine, plus weekly
// plans, substitutes, extra classes and meetings. Writes need module.academics and are audited in the
// same transaction. A section or a subject is approved by someone other than who added it. Removing a
// record archives it. The clash rules also exist as unique indexes, and the routine and substitutes
// share one lock, so two people saving at once cannot put a teacher in two places. Guardian reads take
// a Student ID only after the caller has verified the guardian session.
import { and, asc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  academicClassStaff,
  academicDiary,
  academicExtraClasses,
  academicGroups,
  academicLessonPlans,
  academicMeetings,
  academicPeriods,
  academicRoutine,
  academicSections,
  academicSubjects,
  academicSubstitutes,
  academicTasks,
  academicWeeklyPlans,
  attendance,
  auditLog,
  employees,
  examClassPerf,
  examMarks,
  students,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf, type Permission } from "./hr-store";
import { DAYS, TERMS, dayOf, type Day, type Term } from "./academic-rules";
import { dhakaToday } from "./academic-records.server";
import {
  DEPARTMENTS,
  classKey,
  nextPeriod,
  schoolTypeOf,
  substituteProblem,
  type AgendaItem,
  type ClassSection,
  type ClassStaff,
  type ExtraClass,
  type Meeting,
  type Period,
  type Routine,
  type Subject,
  type Substitute,
  type SubstituteInput,
  type WeekRow,
  type WeeklyPlan,
} from "./academic-setup-rules";

export type SetupResult = { ok: true; id?: string } | { ok: false; message: string };
const deny = (message: string) => ({ ok: false as const, message });
const done = (id?: string) => (id ? { ok: true as const, id } : { ok: true as const });

type Db = ReturnType<typeof getDb>["db"];
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Conn = Db | Tx;

const has = (a: StaffIdentity, ...perms: Permission[]) =>
  perms.some((p) => serverPermsOf(a.role).includes(p));
const canWrite = (a: StaffIdentity) => has(a, "module.academics");
const NO_WRITE = "You do not have access to academics.";
const newId = (p: string) => `${p}-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Held until the transaction ends, so two saves that depend on each other run one after the other. */
const lock = (tx: Tx, name: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext(${name}))`);
const ROUTINE_LOCK = "academic_routine";

async function audit(
  tx: Tx,
  actor: StaffIdentity,
  action: string,
  entity: string,
  entityId: string,
  details: Record<string, unknown> = {},
) {
  await tx
    .insert(auditLog)
    .values({ actorId: actor.employeeId, action, entity, entityId, details });
}

async function employeeName(tx: Tx, id: string): Promise<string | null> {
  const [row] = await tx
    .select({ name: employees.name })
    .from(employees)
    .where(eq(employees.employeeId, id))
    .limit(1);
  return row?.name ?? null;
}

// ---------- Class & Section ----------

export async function addSection(
  actor: StaffIdentity,
  d: Omit<ClassSection, "id" | "approved" | "schoolType">,
): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  if (!Number.isInteger(d.order) || d.order < 1 || d.order > 30)
    return deny("Class order must be 1 to 30");
  const section = d.section.trim().toUpperCase();
  if (!section || !d.className) return deny("Class and section are required");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const id = newId("CS");
    const added = await tx
      .insert(academicSections)
      .values({
        id,
        session: d.session,
        campus: d.campus.trim(),
        schoolType: schoolTypeOf(d.className),
        className: d.className,
        section,
        order: d.order,
        createdBy: actor.employeeId,
      })
      .onConflictDoNothing()
      .returning({ id: academicSections.id });
    if (!added.length) return deny("This class & section already exists for the session");
    await audit(tx, actor, "class_section.added", "academic_sections", id, {
      session: d.session,
      className: d.className,
      section,
    });
    return done(id);
  });
}

async function activeSection(tx: Tx, id: string) {
  const [row] = await tx
    .select()
    .from(academicSections)
    .where(and(eq(academicSections.id, id), isNull(academicSections.archivedAt)))
    .for("update")
    .limit(1);
  return row;
}

export async function approveSection(actor: StaffIdentity, id: string): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const cur = await activeSection(tx, id);
    if (!cur) return deny("Class not found");
    if (cur.approved) return deny("This class is already approved");
    if (cur.createdBy === actor.employeeId) return deny("You cannot approve your own entry");
    await tx
      .update(academicSections)
      .set({ approved: true, approvedBy: actor.employeeId, updatedAt: new Date() })
      .where(eq(academicSections.id, id));
    await audit(tx, actor, "class_section.approved", "academic_sections", id);
    return done(id);
  });
}

export async function setSectionOrder(
  actor: StaffIdentity,
  id: string,
  order: number,
): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  if (!Number.isInteger(order) || order < 1 || order > 30)
    return deny("Class order must be 1 to 30");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    if (!(await activeSection(tx, id))) return deny("Class not found");
    await tx
      .update(academicSections)
      .set({ order, updatedAt: new Date() })
      .where(eq(academicSections.id, id));
    await audit(tx, actor, "class_section.reordered", "academic_sections", id, { order });
    return done(id);
  });
}

/** Whether the class-section has students of its session or any record kept for history. */
async function sectionInUse(tx: Tx, c: { session: string; className: string; section: string }) {
  const [student] = await tx
    .select({ id: students.studentId })
    .from(students)
    .where(
      and(
        eq(students.className, c.className),
        eq(students.section, c.section),
        sql`coalesce(${students.profile}->>'session', ${c.session}) = ${c.session}`,
      ),
    )
    .limit(1);
  if (student) return true;
  const records = [
    academicTasks,
    academicGroups,
    academicDiary,
    academicExtraClasses,
    academicWeeklyPlans,
    academicSubstitutes,
  ] as const;
  for (const table of records) {
    const hit = await tx
      .select({ id: table.id })
      .from(table)
      .where(
        and(
          eq(table.className, c.className),
          eq(table.section, c.section),
          isNull(table.archivedAt),
        ),
      )
      .limit(1);
    if (hit.length) return true;
  }
  const [register] = await tx
    .select({ id: auditLog.id })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.action, "attendance.saved"),
        sql`starts_with(${auditLog.entityId}, ${`${classKey(c.className, c.section)}|`})`,
      ),
    )
    .limit(1);
  return !!register;
}

export async function removeSection(actor: StaffIdentity, id: string): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const cur = await activeSection(tx, id);
    if (!cur) return deny("Class not found");
    if (await sectionInUse(tx, cur))
      return deny(
        "This class has students or records (attendance, class work, diary…) — cannot delete",
      );
    await tx
      .update(academicSections)
      .set({ archivedAt: new Date() })
      .where(eq(academicSections.id, id));
    await audit(tx, actor, "class_section.archived", "academic_sections", id);
    return done(id);
  });
}

// ---------- Class teacher & co-ordinator ----------

export async function setClassStaff(
  actor: StaffIdentity,
  d: {
    className: string;
    section: string;
    field: "teacherId" | "coordinatorId";
    employeeId: string;
  },
): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  const { db } = getDb();
  return db.transaction(async (tx) => {
    await lock(tx, "academic_class_staff");
    if (d.employeeId && (await employeeName(tx, d.employeeId)) === null)
      return deny("Teacher not found");
    const here = and(
      eq(academicClassStaff.className, d.className),
      eq(academicClassStaff.section, d.section),
    );
    if (d.field === "teacherId" && d.employeeId) {
      const taken = await tx
        .select({ className: academicClassStaff.className })
        .from(academicClassStaff)
        .where(
          and(
            eq(academicClassStaff.teacherId, d.employeeId),
            sql`not (${academicClassStaff.className} = ${d.className} and ${academicClassStaff.section} = ${d.section})`,
          ),
        )
        .limit(1);
      if (taken.length) return deny("This teacher is already class teacher of another class");
    }
    const patch =
      d.field === "teacherId"
        ? { teacherId: d.employeeId || null }
        : { coordinatorId: d.employeeId || null };
    const [cur] = await tx.select().from(academicClassStaff).where(here).limit(1);
    if (cur)
      await tx
        .update(academicClassStaff)
        .set({ ...patch, updatedAt: new Date() })
        .where(here);
    else
      await tx
        .insert(academicClassStaff)
        .values({ className: d.className, section: d.section, ...patch });
    const key = classKey(d.className, d.section);
    await audit(tx, actor, "class_staff.set", "academic_class_staff", key, {
      [d.field]: d.employeeId,
    });
    return done(key);
  });
}

// ---------- Class & Subject ----------

export interface SubjectFields {
  className: string;
  name: string;
  examEligible: boolean;
}

async function activeSubject(tx: Tx, id: string) {
  const [row] = await tx
    .select()
    .from(academicSubjects)
    .where(and(eq(academicSubjects.id, id), isNull(academicSubjects.archivedAt)))
    .for("update")
    .limit(1);
  return row;
}

async function subjectTaken(
  tx: Tx,
  q: { id: string; className: string; session: string; name: string },
) {
  const [hit] = await tx
    .select({ id: academicSubjects.id })
    .from(academicSubjects)
    .where(
      and(
        ne(academicSubjects.id, q.id),
        eq(academicSubjects.className, q.className),
        eq(academicSubjects.session, q.session),
        sql`lower(${academicSubjects.name}) = lower(${q.name})`,
        isNull(academicSubjects.archivedAt),
      ),
    )
    .limit(1);
  return !!hit;
}

/** Held by add and rename, so two saves of one subject name cannot both pass the duplicate check. */
const subjectLock = (tx: Tx, q: { className: string; session: string; name: string }) =>
  lock(tx, `academic_subject:${q.session}|${q.className}|${q.name.toLowerCase()}`);

/** Class work, the routine and exam marks find a subject by class + name, so a used one keeps both. */
async function subjectUse(tx: Tx, className: string, name: string): Promise<string | null> {
  const records = [
    academicTasks,
    academicLessonPlans,
    academicDiary,
    academicGroups,
    academicExtraClasses,
  ] as const;
  for (const table of records) {
    const hit = await tx
      .select({ id: table.id })
      .from(table)
      .where(and(eq(table.className, className), eq(table.subject, name), isNull(table.archivedAt)))
      .limit(1);
    if (hit.length) return "class work, lesson plans or diary";
  }
  const [slot] = await tx
    .select({ day: academicRoutine.day })
    .from(academicRoutine)
    .where(and(eq(academicRoutine.className, className), eq(academicRoutine.subject, name)))
    .limit(1);
  if (slot) return "the class routine";
  const [perf] = await tx
    .select({ id: examClassPerf.studentId })
    .from(examClassPerf)
    .where(and(eq(examClassPerf.className, className), eq(examClassPerf.subject, name)))
    .limit(1);
  const [mark] = await tx
    .select({ id: examMarks.id })
    .from(examMarks)
    .innerJoin(students, eq(students.studentId, examMarks.studentId))
    .where(
      and(
        sql`coalesce(${examMarks.className}, ${students.className}) = ${className}`,
        eq(examMarks.subject, name),
      ),
    )
    .limit(1);
  if (perf || mark) return "exam marks";
  // A mark row without a class of its own may belong to a promoted student, so also read the
  // class the marks were saved for (entity id: term|class|section|subject).
  const [saved] = await tx
    .select({ id: auditLog.id })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.action, "exam_marks.saved"),
        sql`split_part(${auditLog.entityId}, '|', 2) = ${className}`,
        sql`split_part(${auditLog.entityId}, '|', 4) = ${name}`,
      ),
    )
    .limit(1);
  return saved ? "exam marks" : null;
}

export async function addSubject(
  actor: StaffIdentity,
  d: SubjectFields & { session: string },
): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  const name = d.name.trim();
  if (!name || !d.className) return deny("Class and subject are required");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    await subjectLock(tx, { className: d.className, session: d.session, name });
    const id = newId("SB");
    const added = await tx
      .insert(academicSubjects)
      .values({
        id,
        session: d.session,
        className: d.className,
        name,
        examEligible: d.examEligible,
        createdBy: actor.employeeId,
      })
      .onConflictDoNothing()
      .returning({ id: academicSubjects.id });
    if (!added.length) return deny("This subject already exists for the class");
    await audit(tx, actor, "subject.added", "academic_subjects", id, {
      className: d.className,
      name,
    });
    return done(id);
  });
}

/**
 * Same duplicate rule as add. A new class or name goes back to Pending approval, and is refused once
 * the subject is in use.
 */
export async function editSubject(
  actor: StaffIdentity,
  id: string,
  d: SubjectFields,
): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  const name = d.name.trim();
  if (!name || !d.className) return deny("Class and subject are required");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const cur = await activeSubject(tx, id);
    if (!cur) return deny("Subject not found");
    await subjectLock(tx, { className: d.className, session: cur.session, name });
    if (await subjectTaken(tx, { id, className: d.className, session: cur.session, name }))
      return deny("This subject already exists for the class");
    const changed = cur.className !== d.className || cur.name !== name;
    const use = changed ? await subjectUse(tx, cur.className, cur.name) : null;
    if (use) return deny(`Used in ${use} — the class and name cannot change`);
    await tx
      .update(academicSubjects)
      .set({
        className: d.className,
        name,
        examEligible: d.examEligible,
        // The person who changed it is now its maker, so somebody else approves it.
        ...(changed ? { approved: false, approvedBy: null, createdBy: actor.employeeId } : {}),
        updatedAt: new Date(),
      })
      .where(eq(academicSubjects.id, id));
    await audit(tx, actor, "subject.updated", "academic_subjects", id, {
      className: d.className,
      name,
      examEligible: d.examEligible,
    });
    return done(id);
  });
}

export async function setSubjectEligible(
  actor: StaffIdentity,
  id: string,
  examEligible: boolean,
): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  const { db } = getDb();
  return db.transaction(async (tx) => {
    if (!(await activeSubject(tx, id))) return deny("Subject not found");
    await tx
      .update(academicSubjects)
      .set({ examEligible, updatedAt: new Date() })
      .where(eq(academicSubjects.id, id));
    await audit(tx, actor, "subject.eligibility", "academic_subjects", id, { examEligible });
    return done(id);
  });
}

export async function approveSubject(actor: StaffIdentity, id: string): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const cur = await activeSubject(tx, id);
    if (!cur) return deny("Subject not found");
    if (cur.approved) return deny("This subject is already approved");
    if (cur.createdBy === actor.employeeId) return deny("You cannot approve your own entry");
    await tx
      .update(academicSubjects)
      .set({ approved: true, approvedBy: actor.employeeId, updatedAt: new Date() })
      .where(eq(academicSubjects.id, id));
    await audit(tx, actor, "subject.approved", "academic_subjects", id);
    return done(id);
  });
}

export async function removeSubject(actor: StaffIdentity, id: string): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const cur = await activeSubject(tx, id);
    if (!cur) return deny("Subject not found");
    const use = await subjectUse(tx, cur.className, cur.name);
    if (use) return deny(`Used in ${use} — cannot delete`);
    await tx
      .update(academicSubjects)
      .set({ archivedAt: new Date() })
      .where(eq(academicSubjects.id, id));
    await audit(tx, actor, "subject.archived", "academic_subjects", id);
    return done(id);
  });
}

// ---------- Periods & routine ----------

async function periodRows(conn: Conn): Promise<Period[]> {
  const rows = await conn.select().from(academicPeriods).orderBy(asc(academicPeriods.no));
  return rows.map((p) => ({ no: p.no, start: p.start, end: p.end }));
}

export async function addPeriod(actor: StaffIdentity): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  const { db } = getDb();
  return db.transaction(async (tx) => {
    await lock(tx, ROUTINE_LOCK);
    const p = nextPeriod((await periodRows(tx)).at(-1));
    await tx.insert(academicPeriods).values(p);
    await audit(tx, actor, "period.added", "academic_periods", String(p.no));
    return done(String(p.no));
  });
}

export async function updatePeriod(
  actor: StaffIdentity,
  no: number,
  patch: { start?: string | undefined; end?: string | undefined },
): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  const values = {
    ...(patch.start !== undefined ? { start: patch.start } : {}),
    ...(patch.end !== undefined ? { end: patch.end } : {}),
  };
  if (!Object.values(values).length || !Object.values(values).every((t) => HHMM.test(t)))
    return deny("Give the time as HH:MM");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const changed = await tx
      .update(academicPeriods)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(academicPeriods.no, no))
      .returning({ no: academicPeriods.no });
    if (!changed.length) return deny("Period not found");
    await audit(tx, actor, "period.updated", "academic_periods", String(no), values);
    return done(String(no));
  });
}

/** Rows → class|section → day → one slot per period. */
async function routineOf(conn: Conn, periods: Period[], className?: string, section?: string) {
  const rows = await conn
    .select()
    .from(academicRoutine)
    .where(
      className !== undefined && section !== undefined
        ? and(eq(academicRoutine.className, className), eq(academicRoutine.section, section))
        : undefined,
    );
  const out: Routine = {};
  for (const r of rows) {
    const days = (out[classKey(r.className, r.section)] ??= {});
    const slots = (days[r.day as Day] ??= periods.map(() => ({ subject: "", teacherId: "" })));
    const at = periods.findIndex((p) => p.no === r.periodNo);
    if (at >= 0) slots[at] = { subject: r.subject, teacherId: r.teacherId ?? "" };
  }
  return out;
}

export interface RoutineSlotInput {
  className: string;
  section: string;
  day: Day;
  /** Period number, from 1. */
  period: number;
  subject?: string | undefined;
  teacherId?: string | undefined;
}

/** Saves one cell of the routine. Only the fields given change, so two editors do not undo each other. */
export async function saveRoutineSlot(
  actor: StaffIdentity,
  d: RoutineSlotInput,
): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  if (!(DAYS as readonly string[]).includes(d.day)) return deny("That day is a weekend");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    await lock(tx, ROUTINE_LOCK);
    const [period] = await tx
      .select({ no: academicPeriods.no })
      .from(academicPeriods)
      .where(eq(academicPeriods.no, d.period))
      .limit(1);
    if (!period) return deny("Period not found");
    if (d.subject) {
      // The row is held: a rename or removal of this subject waits, then sees the routine slot.
      const [subject] = await tx
        .select({ id: academicSubjects.id })
        .from(academicSubjects)
        .where(
          and(
            eq(academicSubjects.className, d.className),
            eq(academicSubjects.name, d.subject),
            eq(academicSubjects.approved, true),
            isNull(academicSubjects.archivedAt),
          ),
        )
        .for("share")
        .limit(1);
      if (!subject) return deny(`${d.subject} is not an approved subject of ${d.className}`);
    }
    if (d.teacherId) {
      const name = await employeeName(tx, d.teacherId);
      if (name === null) return deny("Teacher not found");
      const [other] = await tx
        .select({ className: academicRoutine.className, section: academicRoutine.section })
        .from(academicRoutine)
        .where(
          and(
            eq(academicRoutine.day, d.day),
            eq(academicRoutine.periodNo, d.period),
            eq(academicRoutine.teacherId, d.teacherId),
            sql`not (${academicRoutine.className} = ${d.className} and ${academicRoutine.section} = ${d.section})`,
          ),
        )
        .limit(1);
      if (other)
        return deny(`${name} already teaches ${other.className} - ${other.section} in this period`);
    }
    const patch = {
      ...(d.subject !== undefined ? { subject: d.subject } : {}),
      ...(d.teacherId !== undefined ? { teacherId: d.teacherId || null } : {}),
    };
    await tx
      .insert(academicRoutine)
      .values({
        className: d.className,
        section: d.section,
        day: d.day,
        periodNo: d.period,
        ...patch,
      })
      .onConflictDoUpdate({
        target: [
          academicRoutine.className,
          academicRoutine.section,
          academicRoutine.day,
          academicRoutine.periodNo,
        ],
        set: { ...patch, updatedAt: new Date() },
      });
    const key = `${classKey(d.className, d.section)}|${d.day}|${d.period}`;
    await audit(tx, actor, "routine.saved", "academic_routine", key, patch);
    return done(key);
  });
}

// ---------- Weekly lesson schedule ----------

export async function saveWeeklyPlan(
  actor: StaffIdentity,
  d: Omit<WeeklyPlan, "id">,
): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  if (!(TERMS as readonly string[]).includes(d.term)) return deny("Unknown term.");
  const rows = d.rows.filter((r) => r.subject);
  if (!rows.length) return deny("Fill at least one day");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const id = newId("WK");
    const added = await tx
      .insert(academicWeeklyPlans)
      .values({
        id,
        term: d.term,
        month: d.month,
        week: d.week,
        className: d.className,
        section: d.section,
        rows,
        addedBy: actor.employeeId,
      })
      .onConflictDoNothing()
      .returning({ id: academicWeeklyPlans.id });
    if (!added.length) return deny("This week is already planned for the class");
    await audit(tx, actor, "weekly_plan.added", "academic_weekly_plans", id, {
      className: d.className,
      section: d.section,
      month: d.month,
      week: d.week,
    });
    return done(id);
  });
}

// ---------- Substitutes ----------

const substituteOut = (r: typeof academicSubstitutes.$inferSelect): Substitute => ({
  id: r.id,
  date: r.date,
  term: r.term as Term,
  className: r.className,
  section: r.section,
  period: r.period,
  subject: r.subject,
  teacherId: r.teacherId,
  substituteId: r.substituteId,
  status: r.status as Substitute["status"],
});

/**
 * Assigns a substitute, or changes the teacher of an assignment that is not done. The regular teacher
 * and subject come from the routine on the server, never from the browser.
 */
export async function saveSubstitute(
  actor: StaffIdentity,
  input: SubstituteInput & { id?: string | undefined },
): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  if (!(TERMS as readonly string[]).includes(input.term)) return deny("Unknown term.");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    // The same lock as the routine: the own-class check must not run against a half-saved routine.
    await lock(tx, ROUTINE_LOCK);
    let cur: typeof academicSubstitutes.$inferSelect | undefined;
    if (input.id) {
      [cur] = await tx
        .select()
        .from(academicSubstitutes)
        .where(and(eq(academicSubstitutes.id, input.id), isNull(academicSubstitutes.archivedAt)))
        .for("update")
        .limit(1);
      if (!cur) return deny("Substitution not found");
      if (cur.status === "Done") return deny("This substitution is already done");
    }
    // Changing an assignment changes only the substitute.
    const d: SubstituteInput = cur
      ? { ...substituteOut(cur), substituteId: input.substituteId }
      : input;
    const periods = await periodRows(tx);
    const at = periods.findIndex((p) => p.no === d.period);
    if (at < 0) return deny("Period not found");
    if ((await employeeName(tx, d.substituteId)) === null) return deny("Teacher not found");
    const routine = await routineOf(tx, periods);
    const day = dayOf(d.date);
    const slot = day ? routine[classKey(d.className, d.section)]?.[day]?.[at] : undefined;
    const teacherId = cur ? cur.teacherId : (slot?.teacherId ?? "");
    const others = await tx
      .select()
      .from(academicSubstitutes)
      .where(
        and(
          eq(academicSubstitutes.date, d.date),
          isNull(academicSubstitutes.archivedAt),
          cur ? ne(academicSubstitutes.id, cur.id) : undefined,
        ),
      );
    const problem = substituteProblem(d, teacherId, others.map(substituteOut), routine);
    if (problem) return deny(problem);
    const id = cur?.id ?? newId("SU");
    if (cur)
      await tx
        .update(academicSubstitutes)
        .set({ substituteId: d.substituteId, updatedAt: new Date() })
        .where(eq(academicSubstitutes.id, id));
    else
      await tx.insert(academicSubstitutes).values({
        id,
        date: d.date,
        term: d.term,
        className: d.className,
        section: d.section,
        period: d.period,
        subject: slot?.subject ?? "",
        teacherId,
        substituteId: d.substituteId,
        addedBy: actor.employeeId,
      });
    await audit(
      tx,
      actor,
      cur ? "substitute.changed" : "substitute.assigned",
      "academic_substitutes",
      id,
      { date: d.date, period: d.period, substituteId: d.substituteId },
    );
    return done(id);
  });
}

export async function markSubstituteDone(actor: StaffIdentity, id: string): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const changed = await tx
      .update(academicSubstitutes)
      .set({ status: "Done", updatedAt: new Date() })
      .where(
        and(
          eq(academicSubstitutes.id, id),
          eq(academicSubstitutes.status, "Assigned"),
          isNull(academicSubstitutes.archivedAt),
        ),
      )
      .returning({ id: academicSubstitutes.id });
    if (!changed.length) return deny("Substitution not found or already done");
    await audit(tx, actor, "substitute.done", "academic_substitutes", id);
    return done(id);
  });
}

// ---------- Extra classes ----------

export async function saveExtraClass(
  actor: StaffIdentity,
  d: Omit<ExtraClass, "id" | "by">,
): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  if (d.date < dhakaToday()) return deny("Pick today or a future date");
  if (!HHMM.test(d.time)) return deny("Give the time as HH:MM");
  if (!d.subject.trim()) return deny("Choose a subject.");
  const picked = [...new Set(d.students)];
  if (!picked.length) return deny("Pick the students who must attend");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const roster = await tx
      .select({ id: students.studentId })
      .from(students)
      .where(
        and(
          eq(students.className, d.className),
          eq(students.section, d.section),
          eq(students.status, "Active"),
          inArray(students.studentId, picked),
        ),
      );
    const inClass = new Set(roster.map((r) => r.id));
    const outside = picked.find((s) => !inClass.has(s));
    if (outside)
      return deny(`${outside} is not an active student of ${d.className} - ${d.section}.`);
    const id = newId("EX");
    await tx.insert(academicExtraClasses).values({
      id,
      className: d.className,
      section: d.section,
      subject: d.subject.trim(),
      date: d.date,
      time: d.time,
      note: d.note.trim(),
      students: picked,
      addedBy: actor.employeeId,
    });
    await audit(tx, actor, "extra_class.added", "academic_extra_classes", id, {
      className: d.className,
      section: d.section,
      students: picked.length,
    });
    return done(id);
  });
}

// ---------- Weekly meetings ----------

export async function saveMeeting(
  actor: StaffIdentity,
  d: Omit<Meeting, "id"> & { id?: string | undefined },
): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  if (!(DEPARTMENTS as readonly string[]).includes(d.department))
    return deny("Unknown department.");
  if (!d.title.trim()) return deny("Meeting title is required");
  const items: AgendaItem[] = d.items
    .map((i) => ({
      agenda: i.agenda.trim(),
      outcome: i.outcome.trim(),
      assignee: i.assignee.trim(),
    }))
    .filter((i) => i.agenda);
  if (!items.length) return deny("Add at least one agenda point");
  const values = { department: d.department, title: d.title.trim(), date: d.date, items };
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const id = d.id ?? newId("MT");
    if (d.id) {
      const changed = await tx
        .update(academicMeetings)
        .set({ ...values, updatedAt: new Date() })
        .where(and(eq(academicMeetings.id, id), isNull(academicMeetings.archivedAt)))
        .returning({ id: academicMeetings.id });
      if (!changed.length) return deny("Meeting not found");
    } else {
      await tx.insert(academicMeetings).values({ id, ...values, addedBy: actor.employeeId });
    }
    await audit(tx, actor, d.id ? "meeting.updated" : "meeting.added", "academic_meetings", id, {
      department: d.department,
      date: d.date,
    });
    return done(id);
  });
}

// ---------- Removing weekly plans, substitutes, extra classes and meetings ----------

const REMOVABLE = {
  weekly: { table: academicWeeklyPlans, entity: "academic_weekly_plans", name: "Weekly plan" },
  substitute: { table: academicSubstitutes, entity: "academic_substitutes", name: "Substitution" },
  extra: { table: academicExtraClasses, entity: "academic_extra_classes", name: "Extra class" },
  meeting: { table: academicMeetings, entity: "academic_meetings", name: "Meeting" },
} as const;
export type RemovableKind = keyof typeof REMOVABLE;

/** Archives one record. A substitution that is done is history and stays. */
export async function archiveAcademic(
  actor: StaffIdentity,
  kind: RemovableKind,
  id: string,
): Promise<SetupResult> {
  if (!canWrite(actor)) return deny(NO_WRITE);
  const { table, entity, name } = REMOVABLE[kind];
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const changed = await tx
      .update(table)
      .set({ archivedAt: new Date() })
      .where(
        and(
          eq(table.id, id),
          isNull(table.archivedAt),
          kind === "substitute" ? eq(academicSubstitutes.status, "Assigned") : undefined,
        ),
      )
      .returning({ id: table.id });
    if (!changed.length) return deny(`${name} not found or cannot be removed`);
    await audit(tx, actor, `${kind}.archived`, entity, id);
    return done(id);
  });
}

// ---------- Reads ----------

export interface AcademicData {
  sections: ClassSection[];
  staff: ClassStaff[];
  subjects: Subject[];
  periods: Period[];
  routine: Routine;
  weekly: WeeklyPlan[];
  substitutes: Substitute[];
  extras: ExtraClass[];
  meetings: Meeting[];
}

const subjectOut = (r: typeof academicSubjects.$inferSelect): Subject => ({
  id: r.id,
  className: r.className,
  name: r.name,
  session: r.session,
  examEligible: r.examEligible,
  approved: r.approved,
});

/**
 * Everything the staff screens use. Setup and plans need module.academics, module.exams or
 * module.students; substitutes need module.academics. The academic calendar is open to every member
 * of staff, so others get meetings as title, department and date only.
 */
export async function academicData(actor: StaffIdentity): Promise<AcademicData> {
  const read = has(actor, "module.academics", "module.exams", "module.students");
  const write = canWrite(actor);
  const { db } = getDb();
  const meetings = await db
    .select()
    .from(academicMeetings)
    .where(isNull(academicMeetings.archivedAt));
  const calendar: Meeting[] = meetings.map((m) => ({
    id: m.id,
    department: m.department,
    title: m.title,
    date: m.date,
    items: write ? (m.items as AgendaItem[]) : [],
  }));
  const empty: AcademicData = {
    sections: [],
    staff: [],
    subjects: [],
    periods: [],
    routine: {},
    weekly: [],
    substitutes: [],
    extras: [],
    meetings: calendar,
  };
  if (!read) return empty;

  const periods = await periodRows(db);
  const sections = await db
    .select()
    .from(academicSections)
    .where(isNull(academicSections.archivedAt));
  const staff = await db.select().from(academicClassStaff);
  const subjects = await db
    .select()
    .from(academicSubjects)
    .where(isNull(academicSubjects.archivedAt))
    .orderBy(asc(academicSubjects.createdAt), asc(academicSubjects.id));
  const weekly = await db
    .select()
    .from(academicWeeklyPlans)
    .where(isNull(academicWeeklyPlans.archivedAt));
  const substitutes = write
    ? await db.select().from(academicSubstitutes).where(isNull(academicSubstitutes.archivedAt))
    : [];
  const extras = await db
    .select({ row: academicExtraClasses, by: employees.name })
    .from(academicExtraClasses)
    .leftJoin(employees, eq(employees.employeeId, academicExtraClasses.addedBy))
    .where(isNull(academicExtraClasses.archivedAt));
  return {
    sections: sections.map((s) => ({
      id: s.id,
      session: s.session,
      campus: s.campus,
      schoolType: s.schoolType,
      className: s.className,
      section: s.section,
      order: s.order,
      approved: s.approved,
    })),
    staff: staff.map((s) => ({
      key: classKey(s.className, s.section),
      teacherId: s.teacherId ?? "",
      coordinatorId: s.coordinatorId ?? "",
    })),
    subjects: subjects.map(subjectOut),
    periods,
    routine: await routineOf(db, periods),
    weekly: weekly.map((w) => ({
      id: w.id,
      term: w.term as Term,
      month: w.month,
      week: w.week,
      className: w.className,
      section: w.section,
      rows: w.rows as WeekRow[],
    })),
    substitutes: substitutes.map(substituteOut),
    extras: extras.map(({ row, by }) => ({
      id: row.id,
      className: row.className,
      section: row.section,
      subject: row.subject,
      date: row.date,
      time: row.time,
      note: row.note,
      students: row.students as string[],
      by: by ?? row.addedBy ?? "",
    })),
    meetings: calendar,
  };
}

/** What the guardian portal shows of one student's class. */
export interface GuardianAcademics {
  studentId: string;
  subjects: Subject[];
  periods: Period[];
  routine: Routine;
  /** Names of the teachers in the routine, by Employee ID. */
  teachers: Record<string, string>;
  classTeacher: string;
  /** The student's own attendance in the current class and section, newest first. */
  attendance: { date: string; mark: "P" | "L" | "A" }[];
}

const MARK_OF = { present: "P", late: "L", absent: "A", leave: "A" } as const;

/** Only the given student's class and records. The caller must already have verified the session. */
export async function guardianAcademics(studentId: string): Promise<GuardianAcademics> {
  const { db } = getDb();
  const [st] = await db
    .select({ className: students.className, section: students.section })
    .from(students)
    .where(eq(students.studentId, studentId))
    .limit(1);
  // The portal shows the current class and section only, as it always has. Registers saved before the
  // class was kept have none and still count.
  const days = await db
    .select({ date: attendance.day, status: attendance.status })
    .from(attendance)
    .where(
      and(
        eq(attendance.studentId, studentId),
        or(
          isNull(attendance.className),
          and(
            eq(attendance.className, st?.className ?? ""),
            eq(attendance.section, st?.section ?? ""),
          ),
        ),
      ),
    );
  const out: GuardianAcademics = {
    studentId,
    subjects: [],
    periods: await periodRows(db),
    routine: {},
    teachers: {},
    classTeacher: "",
    attendance: days
      .map((d) => ({ date: d.date, mark: MARK_OF[d.status as keyof typeof MARK_OF] }))
      .sort((a, b) => b.date.localeCompare(a.date)),
  };
  if (!st?.className || !st.section) return out;
  const subjects = await db
    .select()
    .from(academicSubjects)
    .where(
      and(
        eq(academicSubjects.className, st.className),
        eq(academicSubjects.approved, true),
        isNull(academicSubjects.archivedAt),
      ),
    )
    .orderBy(asc(academicSubjects.createdAt), asc(academicSubjects.id));
  out.subjects = subjects.map(subjectOut);
  out.routine = await routineOf(db, out.periods, st.className, st.section);
  const [staff] = await db
    .select({ teacherId: academicClassStaff.teacherId })
    .from(academicClassStaff)
    .where(
      and(
        eq(academicClassStaff.className, st.className),
        eq(academicClassStaff.section, st.section),
      ),
    )
    .limit(1);
  const ids = [
    ...new Set(
      [
        staff?.teacherId ?? "",
        ...Object.values(out.routine).flatMap((week) =>
          Object.values(week).flatMap((slots) => (slots ?? []).map((s) => s.teacherId)),
        ),
      ].filter(Boolean),
    ),
  ];
  if (ids.length) {
    const names = await db
      .select({ id: employees.employeeId, name: employees.name })
      .from(employees)
      .where(inArray(employees.employeeId, ids));
    for (const n of names) out.teachers[n.id] = n.name;
  }
  out.classTeacher = out.teachers[staff?.teacherId ?? ""] ?? "";
  return out;
}
