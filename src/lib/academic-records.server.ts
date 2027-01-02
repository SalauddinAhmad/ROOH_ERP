// Server-only: attendance and term exam marks, keyed by Student ID.
// Every call checks the signed-in actor: attendance needs module.academics, marks need module.exams.
// The school-day rule and term list come from academic-rules.ts. Every write is audited, and a
// whole class is saved in one transaction, so a half-saved register is never left behind.
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { attendance, auditLog, examMarks, students } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { TERMS, dayOf, type Mark, type Term } from "./academic-rules";

export type RecordResult = { ok: true; id?: string } | { ok: false; message: string };

const deny = (message: string) => ({ ok: false as const, message });
const hasPerm = (actor: StaffIdentity, perm: "module.academics" | "module.exams") =>
  serverPermsOf(actor.role).includes(perm);

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
/** The school runs on Dhaka time (UTC+6), so "today" is the Dhaka date, not the server's UTC date. */
export const dhakaToday = (now: Date = new Date()) =>
  new Date(now.getTime() + 6 * 3_600_000).toISOString().slice(0, 10);

const STATUS_OF: Record<Mark, "present" | "late" | "absent"> = {
  P: "present",
  L: "late",
  A: "absent",
};
const MARK_OF = { present: "P", late: "L", absent: "A", leave: "A" } as const;

/** Active students of one class and section: the register must cover all of them. */
async function rosterOf(className: string, section: string) {
  const { db } = getDb();
  return db
    .select({ id: students.studentId, sessionId: students.sessionId })
    .from(students)
    .where(
      and(
        eq(students.className, className),
        eq(students.section, section),
        eq(students.status, "Active"),
      ),
    );
}

export type AttendanceInput = {
  className: string;
  section: string;
  date: string;
  /** Special class day: allowed on a Friday or Saturday. */
  special: boolean;
  marks: Record<string, Mark>;
};

/** Saves one class register for one date. Every active student must have a mark; nothing is auto-filled. */
export async function saveAttendance(
  actor: StaffIdentity,
  input: AttendanceInput,
): Promise<RecordResult> {
  if (!hasPerm(actor, "module.academics")) return deny("You do not have access to attendance.");
  if (!ISO_DAY.test(input.date)) return deny("Date must be YYYY-MM-DD.");
  if (input.date > dhakaToday()) return deny("Attendance can’t be taken for a future date.");
  if (!dayOf(input.date) && !input.special)
    return deny("That day is a weekend (Fri/Sat). Tick “Special class day” to take attendance.");

  const roster = await rosterOf(input.className, input.section);
  if (roster.length === 0) return deny("No active students in this class and section.");
  const rosterIds = new Set(roster.map((r) => r.id));
  for (const id of Object.keys(input.marks)) {
    if (!rosterIds.has(id)) return deny(`${id} is not in ${input.className} - ${input.section}.`);
    const m = input.marks[id];
    if (!m || !(m in STATUS_OF)) return deny("Each mark must be P, L or A.");
  }
  const missing = roster.filter((r) => !input.marks[r.id]).length;
  if (missing) return deny(`${missing} student(s) not marked yet.`);

  const { db } = getDb();
  await db.transaction(async (tx) => {
    for (const r of roster) {
      await tx
        .insert(attendance)
        .values({
          studentId: r.id,
          day: input.date,
          status: STATUS_OF[input.marks[r.id]!],
          className: input.className,
          section: input.section,
          markedBy: actor.employeeId,
        })
        .onConflictDoUpdate({
          target: [attendance.studentId, attendance.day],
          set: {
            status: sql`excluded.status`,
            className: input.className,
            section: input.section,
            markedBy: actor.employeeId,
          },
        });
    }
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "attendance.saved",
      entity: "attendance",
      entityId: `${input.className}|${input.section}|${input.date}`,
      details: { students: roster.length, special: input.special },
    });
  });
  return { ok: true, id: `${input.className}|${input.section}|${input.date}` };
}

/** The register for one class on one date, as P / L / A. Empty when nothing was taken. */
export async function loadAttendance(
  actor: StaffIdentity,
  className: string,
  section: string,
  date: string,
): Promise<Record<string, Mark> | null> {
  if (!hasPerm(actor, "module.academics")) return null;
  if (!ISO_DAY.test(date)) return null;
  const roster = await rosterOf(className, section);
  if (roster.length === 0) return {};
  const { db } = getDb();
  const rows = await db
    .select({ studentId: attendance.studentId, status: attendance.status })
    .from(attendance)
    .where(
      and(
        eq(attendance.day, date),
        inArray(
          attendance.studentId,
          roster.map((r) => r.id),
        ),
      ),
    );
  const out: Record<string, Mark> = {};
  for (const row of rows) {
    const m = MARK_OF[row.status as keyof typeof MARK_OF];
    if (m) out[row.studentId] = m;
  }
  return out;
}

/** One recorded day of one student. Class and section are blank for registers saved before they were kept. */
export interface AttendanceDay {
  date: string;
  mark: Mark;
  className: string;
  section: string;
}

/** Every recorded day of one student, newest first, whatever class they were in. */
export async function studentAttendance(
  actor: StaffIdentity,
  studentId: string,
): Promise<AttendanceDay[] | null> {
  const perms = serverPermsOf(actor.role);
  if (!perms.includes("module.academics") && !perms.includes("module.students")) return null;
  const { db } = getDb();
  const rows = await db
    .select()
    .from(attendance)
    .where(eq(attendance.studentId, studentId))
    .orderBy(desc(attendance.day));
  return rows.map((r) => ({
    date: r.day,
    mark: MARK_OF[r.status as keyof typeof MARK_OF],
    className: r.className ?? "",
    section: r.section ?? "",
  }));
}

/** Students marked and present (late counts) on one date, and how many class-sections have a register. */
export interface DaySummary {
  total: number;
  present: number;
  classes: number;
}

/** Counts only, so every signed-in member of staff may read it (dashboard and daily task list). */
export async function attendanceDaySummary(date: string): Promise<DaySummary | null> {
  if (!ISO_DAY.test(date)) return null;
  const { db } = getDb();
  const rows = await db
    .select({
      status: attendance.status,
      className: attendance.className,
      section: attendance.section,
    })
    .from(attendance)
    .where(eq(attendance.day, date));
  return {
    total: rows.length,
    present: rows.filter((r) => MARK_OF[r.status as keyof typeof MARK_OF] !== "A").length,
    classes: new Set(rows.filter((r) => r.className).map((r) => `${r.className}|${r.section}`))
      .size,
  };
}

export type MarksInput = {
  term: Term;
  className: string;
  section: string;
  subject: string;
  /** Marks out of 100 per Student ID. Only the students in this list are written. */
  marks: Record<string, number>;
};

export const FULL_MARKS = 100;

/** Saves term exam marks for one subject. A mark may be corrected; the row is updated, never deleted. */
export async function saveExamMarks(
  actor: StaffIdentity,
  input: MarksInput,
): Promise<RecordResult> {
  if (!hasPerm(actor, "module.exams")) return deny("You do not have access to exam marks.");
  if (!(TERMS as readonly string[]).includes(input.term)) return deny("Unknown term.");
  const subject = input.subject.trim();
  if (!subject) return deny("Choose a subject.");

  const roster = await rosterOf(input.className, input.section);
  const byId = new Map(roster.map((r) => [r.id, r]));
  const entries = Object.entries(input.marks);
  for (const [id, mark] of entries) {
    if (!byId.has(id)) return deny(`${id} is not in ${input.className} - ${input.section}.`);
    if (!Number.isFinite(mark) || mark < 0 || mark > FULL_MARKS)
      return deny(`Marks must be between 0 and ${FULL_MARKS}.`);
    if (Math.abs(Math.round(mark * 100) - mark * 100) > 1e-6)
      return deny("Marks allow at most two decimals.");
  }

  const { db } = getDb();
  await db.transaction(async (tx) => {
    // One save per term, class and subject at a time: a first entry is a check and then an insert.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`exam_marks:${input.term}|${input.className}|${subject}`}))`,
    );
    for (const [id, mark] of entries) {
      const sid = byId.get(id)!.sessionId;
      const found = await tx
        .select({ id: examMarks.id })
        .from(examMarks)
        .where(
          and(
            eq(examMarks.studentId, id),
            eq(examMarks.term, input.term),
            eq(examMarks.subject, subject),
            eq(examMarks.className, input.className),
            sql`coalesce(${examMarks.sessionId}, '') = coalesce(${sid}, '')`,
          ),
        )
        .limit(1);
      if (found[0]) {
        await tx
          .update(examMarks)
          .set({ marks: mark.toFixed(2), section: input.section, enteredBy: actor.employeeId })
          .where(eq(examMarks.id, found[0].id));
      } else {
        await tx.insert(examMarks).values({
          studentId: id,
          sessionId: sid,
          term: input.term,
          subject,
          className: input.className,
          section: input.section,
          marks: mark.toFixed(2),
          fullMarks: FULL_MARKS.toFixed(2),
          enteredBy: actor.employeeId,
        });
      }
    }
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "exam_marks.saved",
      entity: "exam_marks",
      entityId: `${input.term}|${input.className}|${input.section}|${subject}`,
      details: { students: entries.length },
    });
  });
  return { ok: true, id: `${input.term}|${input.className}|${input.section}|${subject}` };
}

/** Saved marks for one subject, per Student ID. */
export async function loadExamMarks(
  actor: StaffIdentity,
  term: Term,
  className: string,
  section: string,
  subject: string,
): Promise<Record<string, number> | null> {
  if (!hasPerm(actor, "module.exams")) return null;
  const roster = await rosterOf(className, section);
  if (roster.length === 0) return {};
  const { db } = getDb();
  const rows = await db
    .select({ studentId: examMarks.studentId, marks: examMarks.marks })
    .from(examMarks)
    .where(
      and(
        eq(examMarks.term, term),
        eq(examMarks.subject, subject),
        eq(examMarks.className, className),
        inArray(
          examMarks.studentId,
          roster.map((r) => r.id),
        ),
      ),
    );
  const out: Record<string, number> = {};
  for (const row of rows) if (row.marks !== null) out[row.studentId] = Number(row.marks);
  return out;
}
