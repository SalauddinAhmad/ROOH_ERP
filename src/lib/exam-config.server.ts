// Server-only: exam configuration and decisions (mark weights, grade scales, class performance,
// behaviour, publication, term eligibility, temporary passes, timetable). Every call checks the
// signed-in actor for module.exams; changing a grade scale needs module.settings, like the Grading
// Settings screen. Every write is audited in the same transaction. Rules that
// the browser also shows (weights total 100, grade band order, pass dates) are enforced here
// again, and the database constraints are the final guard. Result maths (termResult, gradeOf,
// canSit) are NOT here; they stay in exam-store.ts (CLAUDE.md §9).
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  auditLog,
  examClassPerf,
  examEligibility,
  examGradeBands,
  examPublications,
  examSchedules,
  examWeights,
  students,
  studentBehaviour,
  tempPasses,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { TERMS, type Term } from "./academic-rules";

export type ConfigResult = { ok: true; id?: string } | { ok: false; message: string };
const deny = (message: string) => ({ ok: false as const, message });
const ok = (id?: string): ConfigResult => (id === undefined ? { ok: true } : { ok: true, id });

const canEdit = (actor: StaffIdentity) => serverPermsOf(actor.role).includes("module.exams");
const NO_ACCESS = "You do not have access to exams.";
const canGrade = (actor: StaffIdentity) => serverPermsOf(actor.role).includes("module.settings");
const NO_GRADING = "You do not have access to grading settings.";
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const RATINGS = ["", "Excellent", "Very Good", "Good", "Needs Improvement"] as const;
export const EXAM_TYPE_LIST = ["Class Test", "Mid Term", "Final Term"] as const;

const isTerm = (t: string): t is Term => (TERMS as readonly string[]).includes(t);

/** Active students of one class and section (the roster for perf and behaviour). */
async function rosterIds(className: string, section: string): Promise<Set<string>> {
  const { db } = getDb();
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

/** True when the Student ID exists and is Active. Alumni and unknown IDs are refused for decisions. */
async function isActiveStudent(studentId: string): Promise<boolean> {
  const { db } = getDb();
  const rows = await db
    .select({ id: students.studentId })
    .from(students)
    .where(and(eq(students.studentId, studentId), eq(students.status, "Active")))
    .limit(1);
  return rows.length > 0;
}

// ---------- Mark weights (per class and subject) ----------

export type WeightsInput = {
  className: string;
  subject: string;
  exam: number;
  ct: number;
  cw: number;
  hw: number;
};

export async function saveWeights(actor: StaffIdentity, w: WeightsInput): Promise<ConfigResult> {
  if (!canEdit(actor)) return deny(NO_ACCESS);
  const parts = [w.exam, w.ct, w.cw, w.hw];
  if (parts.some((p) => !Number.isInteger(p) || p < 0 || p > 100))
    return deny("Each part must be a whole number from 0 to 100.");
  if (parts.reduce((a, b) => a + b, 0) !== 100) return deny("The four parts must add up to 100");

  const { db } = getDb();
  await db.transaction(async (tx) => {
    await tx
      .insert(examWeights)
      .values({ ...w, updatedBy: actor.employeeId })
      .onConflictDoUpdate({
        target: [examWeights.className, examWeights.subject],
        set: {
          exam: w.exam,
          ct: w.ct,
          cw: w.cw,
          hw: w.hw,
          updatedBy: actor.employeeId,
          updatedAt: new Date(),
        },
      });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "exam_weights.saved",
      entity: "exam_weights",
      entityId: `${w.className}|${w.subject}`,
      details: { exam: w.exam, ct: w.ct, cw: w.cw, hw: w.hw },
    });
  });
  return ok(`${w.className}|${w.subject}`);
}

export async function loadWeights(
  actor: StaffIdentity,
  className: string,
): Promise<Record<string, { exam: number; ct: number; cw: number; hw: number }> | null> {
  if (!canEdit(actor)) return null;
  const { db } = getDb();
  const rows = await db.select().from(examWeights).where(eq(examWeights.className, className));
  return Object.fromEntries(
    rows.map((r) => [r.subject, { exam: r.exam, ct: r.ct, cw: r.cw, hw: r.hw }]),
  );
}

// ---------- Grade scale (default scope '' or one class) ----------

export interface GradeBandInput {
  grade: string;
  min: number;
  point: number;
  remark?: string | undefined;
}
export interface GradeBandOut {
  grade: string;
  min: number;
  max: number;
  point: number;
  remark?: string | undefined;
}

/**
 * Same rules the browser shows: at least one band, one band starts at 0, mins and names are unique,
 * and a lower band never has a higher point. max is derived: top band 100, each other band ends one
 * mark below the band above it. Old rows are kept with active = false, never deleted.
 */
export function gradeBandsOrError(input: GradeBandInput[]): string | null {
  if (!input.length) return "Add at least one grade";
  if (!input.some((b) => b.min === 0)) return "One grade must start at 0";
  if (new Set(input.map((b) => b.min)).size !== input.length)
    return "Each grade needs a different minimum mark";
  if (new Set(input.map((b) => b.grade.trim().toUpperCase())).size !== input.length)
    return "Each grade name must be different";
  if (input.some((b) => b.grade.trim() === "" || b.min < 0 || b.min > 100 || b.point < 0))
    return "Grade names, marks and points must be valid";
  const sorted = [...input].sort((a, b) => b.min - a.min);
  if (sorted.some((b, i) => i > 0 && b.point > sorted[i - 1]!.point))
    return "A lower grade cannot have a higher point";
  return null;
}

export function deriveGradeBands(input: GradeBandInput[]): GradeBandOut[] {
  const sorted = [...input].sort((a, b) => b.min - a.min);
  return sorted.map((b, i) => ({
    grade: b.grade.trim(),
    min: b.min,
    max: i === 0 ? 100 : sorted[i - 1]!.min - 1,
    point: b.point,
    ...(b.remark ? { remark: b.remark } : {}),
  }));
}

export async function saveGrades(
  actor: StaffIdentity,
  scope: string,
  input: GradeBandInput[],
): Promise<ConfigResult> {
  if (!canGrade(actor)) return deny(NO_GRADING);
  const err = gradeBandsOrError(input);
  if (err) return deny(err);
  const bands = deriveGradeBands(input);
  const { db } = getDb();
  await db.transaction(async (tx) => {
    await tx
      .update(examGradeBands)
      .set({ active: false, updatedBy: actor.employeeId, updatedAt: new Date() })
      .where(and(eq(examGradeBands.scope, scope), eq(examGradeBands.active, true)));
    await tx.insert(examGradeBands).values(
      bands.map((b) => ({
        scope,
        grade: b.grade,
        minMark: String(b.min),
        maxMark: String(b.max),
        point: String(b.point),
        remark: b.remark ?? null,
        active: true,
        updatedBy: actor.employeeId,
      })),
    );
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "exam_grades.saved",
      entity: "exam_grade_bands",
      entityId: scope || "default",
      details: { bands: bands.length },
    });
  });
  return ok(scope || "default");
}

/** Active scale for a class; falls back to the default scale when the class has none of its own. */
export async function loadGrades(
  actor: StaffIdentity,
  className: string | null,
): Promise<{ source: "class" | "default"; bands: GradeBandOut[] } | null> {
  if (!canEdit(actor)) return null;
  const { db } = getDb();
  const read = async (scope: string) =>
    db
      .select()
      .from(examGradeBands)
      .where(and(eq(examGradeBands.scope, scope), eq(examGradeBands.active, true)));
  const toOut = (rows: Awaited<ReturnType<typeof read>>): GradeBandOut[] =>
    rows
      .map((r) => ({
        grade: r.grade,
        min: Number(r.minMark),
        max: Number(r.maxMark),
        point: Number(r.point),
        ...(r.remark ? { remark: r.remark } : {}),
      }))
      .sort((a, b) => b.min - a.min);
  if (className) {
    const own = await read(className);
    if (own.length) return { source: "class", bands: toOut(own) };
  }
  return { source: "default", bands: toOut(await read("")) };
}

export async function clearClassGrades(
  actor: StaffIdentity,
  className: string,
): Promise<ConfigResult> {
  if (!canGrade(actor)) return deny(NO_GRADING);
  const { db } = getDb();
  await db.transaction(async (tx) => {
    await tx
      .update(examGradeBands)
      .set({ active: false, updatedBy: actor.employeeId, updatedAt: new Date() })
      .where(and(eq(examGradeBands.scope, className), eq(examGradeBands.active, true)));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "exam_grades.cleared",
      entity: "exam_grade_bands",
      entityId: className,
      details: {},
    });
  });
  return ok(className);
}

// ---------- Class performance (out of 10) ----------

export async function saveClassPerf(
  actor: StaffIdentity,
  input: {
    term: string;
    className: string;
    section: string;
    subject: string;
    marks: Record<string, number>;
  },
): Promise<ConfigResult> {
  if (!canEdit(actor)) return deny(NO_ACCESS);
  if (!isTerm(input.term)) return deny("Pick a valid term.");
  const roster = await rosterIds(input.className, input.section);
  const entries = Object.entries(input.marks);
  for (const [id, m] of entries) {
    if (!roster.has(id)) return deny(`${id} is not in ${input.className} - ${input.section}.`);
    if (!Number.isFinite(m) || m < 0 || m > 10)
      return deny("Class performance marks must be from 0 to 10.");
    if (Math.round(m * 100) !== m * 100) return deny("Use at most 2 decimals.");
  }
  const { db } = getDb();
  await db.transaction(async (tx) => {
    for (const [id, m] of entries) {
      await tx
        .insert(examClassPerf)
        .values({
          term: input.term,
          className: input.className,
          section: input.section,
          subject: input.subject,
          studentId: id,
          marks: String(m),
          enteredBy: actor.employeeId,
        })
        .onConflictDoUpdate({
          target: [
            examClassPerf.term,
            examClassPerf.studentId,
            examClassPerf.className,
            examClassPerf.subject,
          ],
          set: {
            section: input.section,
            marks: String(m),
            enteredBy: actor.employeeId,
            updatedAt: new Date(),
          },
        });
    }
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "exam_class_perf.saved",
      entity: "exam_class_perf",
      entityId: `${input.term}|${input.className}|${input.section}|${input.subject}`,
      details: { students: entries.length },
    });
  });
  return ok();
}

export async function loadClassPerf(
  actor: StaffIdentity,
  input: { term: string; className: string; section: string; subject: string },
): Promise<Record<string, number> | null> {
  if (!canEdit(actor) || !isTerm(input.term)) return null;
  const roster = [...(await rosterIds(input.className, input.section))];
  if (!roster.length) return {};
  const { db } = getDb();
  const rows = await db
    .select({ id: examClassPerf.studentId, marks: examClassPerf.marks })
    .from(examClassPerf)
    .where(
      and(
        eq(examClassPerf.term, input.term),
        eq(examClassPerf.subject, input.subject),
        eq(examClassPerf.className, input.className),
        inArray(examClassPerf.studentId, roster),
      ),
    );
  return Object.fromEntries(rows.map((r) => [r.id, Number(r.marks)]));
}

// ---------- Behaviour ratings ----------

export interface BehaviourInput {
  punctuality: string;
  behavior: string;
  cleanliness: string;
  handwriting: string;
  comments: string;
}

export async function saveBehaviour(
  actor: StaffIdentity,
  input: { term: string; className: string; section: string; rows: Record<string, BehaviourInput> },
): Promise<ConfigResult> {
  if (!canEdit(actor)) return deny(NO_ACCESS);
  if (!isTerm(input.term)) return deny("Pick a valid term.");
  const roster = await rosterIds(input.className, input.section);
  const entries = Object.entries(input.rows);
  const allowed = new Set<string>(RATINGS);
  for (const [id, r] of entries) {
    if (!roster.has(id)) return deny(`${id} is not in ${input.className} - ${input.section}.`);
    for (const v of [r.punctuality, r.behavior, r.cleanliness, r.handwriting])
      if (!allowed.has(v))
        return deny("Ratings must be Excellent, Very Good, Good or Needs Improvement.");
    if (r.comments.length > 500) return deny("Comments are limited to 500 characters.");
  }
  const { db } = getDb();
  await db.transaction(async (tx) => {
    for (const [id, r] of entries) {
      await tx
        .insert(studentBehaviour)
        .values({
          term: input.term,
          studentId: id,
          className: input.className,
          section: input.section,
          ...r,
          updatedBy: actor.employeeId,
        })
        .onConflictDoUpdate({
          target: [studentBehaviour.term, studentBehaviour.studentId, studentBehaviour.className],
          set: { ...r, section: input.section, updatedBy: actor.employeeId, updatedAt: new Date() },
        });
    }
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "student_behaviour.saved",
      entity: "student_behaviour",
      entityId: `${input.term}|${input.className}|${input.section}`,
      details: { students: entries.length },
    });
  });
  return ok();
}

export async function loadBehaviour(
  actor: StaffIdentity,
  input: { term: string; className: string; section: string },
): Promise<Record<string, BehaviourInput> | null> {
  if (!canEdit(actor) || !isTerm(input.term)) return null;
  const roster = [...(await rosterIds(input.className, input.section))];
  if (!roster.length) return {};
  const { db } = getDb();
  const rows = await db
    .select()
    .from(studentBehaviour)
    .where(
      and(
        eq(studentBehaviour.term, input.term),
        eq(studentBehaviour.className, input.className),
        inArray(studentBehaviour.studentId, roster),
      ),
    );
  return Object.fromEntries(
    rows.map((r) => [
      r.studentId,
      {
        punctuality: r.punctuality,
        behavior: r.behavior,
        cleanliness: r.cleanliness,
        handwriting: r.handwriting,
        comments: r.comments,
      },
    ]),
  );
}

// ---------- Publication to guardians ----------

export async function setPublished(
  actor: StaffIdentity,
  input: { term: string; className: string; section: string; published: boolean },
): Promise<ConfigResult> {
  if (!canEdit(actor)) return deny(NO_ACCESS);
  if (!isTerm(input.term)) return deny("Pick a valid term.");
  const { db } = getDb();
  await db.transaction(async (tx) => {
    await tx
      .insert(examPublications)
      .values({ ...input, updatedBy: actor.employeeId })
      .onConflictDoUpdate({
        target: [examPublications.term, examPublications.className, examPublications.section],
        set: { published: input.published, updatedBy: actor.employeeId, updatedAt: new Date() },
      });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: input.published ? "exam_results.published" : "exam_results.unpublished",
      entity: "exam_publications",
      entityId: `${input.term}|${input.className}|${input.section}`,
      details: {},
    });
  });
  return ok();
}

// ---------- Term eligibility ----------

export async function setEligibility(
  actor: StaffIdentity,
  input: { term: string; studentIds: string[]; status: "Pending" | "Approved" | "Rejected" },
): Promise<ConfigResult> {
  if (!canEdit(actor)) return deny(NO_ACCESS);
  if (!isTerm(input.term)) return deny("Pick a valid term.");
  if (!input.studentIds.length) return deny("Pick at least one student.");
  for (const id of input.studentIds)
    if (!(await isActiveStudent(id))) return deny(`${id} is not an active student.`);
  const { db } = getDb();
  await db.transaction(async (tx) => {
    for (const id of input.studentIds) {
      await tx
        .insert(examEligibility)
        .values({
          term: input.term,
          studentId: id,
          status: input.status,
          decidedBy: actor.employeeId,
        })
        .onConflictDoUpdate({
          target: [examEligibility.term, examEligibility.studentId],
          set: { status: input.status, decidedBy: actor.employeeId, updatedAt: new Date() },
        });
    }
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "exam_eligibility.set",
      entity: "exam_eligibility",
      entityId: input.term,
      details: { status: input.status, students: input.studentIds.length },
    });
  });
  return ok();
}

// ---------- Temporary passes (maker ≠ checker) ----------

export interface PassRequest {
  term: Term;
  studentId: string;
  exam: string;
  start: string;
  end: string;
}

export async function requestPass(actor: StaffIdentity, input: PassRequest): Promise<ConfigResult> {
  if (!canEdit(actor)) return deny(NO_ACCESS);
  if (!isTerm(input.term)) return deny("Pick a valid term.");
  if (!ISO_DAY.test(input.start) || !ISO_DAY.test(input.end))
    return deny("Dates must be YYYY-MM-DD.");
  if (input.end < input.start) return deny("Pass end cannot be before pass start");
  if (!(await isActiveStudent(input.studentId)))
    return deny(`${input.studentId} is not an active student.`);
  const { db } = getDb();
  const id = `TP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const added = await db.transaction(async (tx) => {
    // One open pass per student and term: a second request waits here, then sees the first.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`temp_pass:${input.studentId}|${input.term}`}))`,
    );
    const open = await tx
      .select({ id: tempPasses.id })
      .from(tempPasses)
      .where(
        and(
          eq(tempPasses.studentId, input.studentId),
          eq(tempPasses.term, input.term),
          sql`${tempPasses.status} <> 'Rejected'`,
        ),
      )
      .limit(1);
    if (open.length) return false;
    await tx.insert(tempPasses).values({
      id,
      term: input.term,
      studentId: input.studentId,
      exam: input.exam,
      startDate: input.start,
      endDate: input.end,
      status: "Pending",
      requestedBy: actor.employeeId,
    });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "temp_pass.requested",
      entity: "temp_passes",
      entityId: id,
      details: { studentId: input.studentId, term: input.term },
    });
    return true;
  });
  return added ? ok(id) : deny("This student already has a pass for the term");
}

export async function decidePass(
  actor: StaffIdentity,
  input: { id: string; status: "Approved" | "Rejected" },
): Promise<ConfigResult> {
  if (!canEdit(actor)) return deny(NO_ACCESS);
  const { db } = getDb();
  const [pass] = await db.select().from(tempPasses).where(eq(tempPasses.id, input.id)).limit(1);
  if (!pass) return deny("Pass not found");
  if (pass.status !== "Pending") return deny("This pass is already decided");
  if (pass.requestedBy === actor.employeeId) return deny("You cannot decide a pass you requested.");
  const decided = await db.transaction(async (tx) => {
    const changed = await tx
      .update(tempPasses)
      .set({ status: input.status, decidedBy: actor.employeeId, updatedAt: new Date() })
      .where(
        and(
          eq(tempPasses.id, input.id),
          eq(tempPasses.status, "Pending"),
          isNull(tempPasses.decidedBy),
        ),
      )
      .returning({ id: tempPasses.id });
    // Someone else decided it between the read above and this write.
    if (!changed.length) return false;
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: `temp_pass.${input.status.toLowerCase()}`,
      entity: "temp_passes",
      entityId: input.id,
      details: { requestedBy: pass.requestedBy },
    });
    return true;
  });
  return decided ? ok(input.id) : deny("This pass is already decided");
}

// ---------- Exam timetable ----------

/** Routine file: PDF or image, at most 2 MB. Stored as base64 text in the row. */
export const ROUTINE_TYPES = ["application/pdf", "image/png", "image/jpeg"] as const;
export const ROUTINE_MAX_BYTES = 2 * 1024 * 1024;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

export interface RoutineFile {
  name: string;
  type: string;
  size: number;
  data: string;
}

function routineError(f: RoutineFile): string | null {
  if (!(ROUTINE_TYPES as readonly string[]).includes(f.type))
    return "The routine must be a PDF, PNG or JPG file.";
  if (!Number.isInteger(f.size) || f.size < 1 || f.size > ROUTINE_MAX_BYTES)
    return "The routine file must be 2 MB or smaller.";
  if (!f.data.length || f.data.length % 4 !== 0 || !BASE64.test(f.data))
    return "The routine file is not valid base64 data.";
  // base64 expands by 4/3; the decoded size must match the declared size within the padding.
  const decoded =
    Math.floor((f.data.length * 3) / 4) -
    (f.data.endsWith("==") ? 2 : f.data.endsWith("=") ? 1 : 0);
  if (decoded !== f.size) return "The routine file size does not match its data.";
  return null;
}

export async function addSchedule(
  actor: StaffIdentity,
  input: { examType: string; className: string; title: string; file?: RoutineFile | undefined },
): Promise<ConfigResult> {
  if (!canEdit(actor)) return deny(NO_ACCESS);
  if (!(EXAM_TYPE_LIST as readonly string[]).includes(input.examType))
    return deny("Pick a valid exam type.");
  if (!input.title.trim()) return deny("Title is required.");
  if (input.file) {
    const err = routineError(input.file);
    if (err) return deny(err);
  }
  const id = `ES-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const { db } = getDb();
  await db.transaction(async (tx) => {
    await tx.insert(examSchedules).values({
      id,
      examType: input.examType,
      className: input.className,
      title: input.title.trim(),
      fileName: input.file?.name.slice(0, 120) ?? null,
      fileType: input.file?.type ?? null,
      fileSize: input.file?.size ?? null,
      fileData: input.file?.data ?? null,
      addedBy: actor.employeeId,
    });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "exam_schedule.added",
      entity: "exam_schedules",
      entityId: id,
      details: { className: input.className },
    });
  });
  return ok(id);
}

export async function removeSchedule(actor: StaffIdentity, id: string): Promise<ConfigResult> {
  if (!canEdit(actor)) return deny(NO_ACCESS);
  const { db } = getDb();
  const found = await db.transaction(async (tx) => {
    const changed = await tx
      .update(examSchedules)
      .set({ archivedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(examSchedules.id, id), isNull(examSchedules.archivedAt)))
      .returning({ id: examSchedules.id });
    if (!changed.length) return false;
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "exam_schedule.archived",
      entity: "exam_schedules",
      entityId: id,
      details: {},
    });
    return true;
  });
  return found ? ok(id) : deny("This schedule was not found. Reload the page.");
}

export async function listSchedules(actor: StaffIdentity) {
  if (!canEdit(actor)) return null;
  const { db } = getDb();
  const rows = await db
    .select({
      id: examSchedules.id,
      examType: examSchedules.examType,
      className: examSchedules.className,
      title: examSchedules.title,
      fileName: examSchedules.fileName,
      fileType: examSchedules.fileType,
      createdAt: examSchedules.createdAt,
    })
    .from(examSchedules)
    .where(isNull(examSchedules.archivedAt));
  // The file body is not sent in the list; it is fetched one row at a time by getScheduleFile.
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
}

/** The routine file of one timetable entry. Null when there is none or the actor has no exam access. */
export async function getScheduleFile(
  actor: StaffIdentity,
  id: string,
): Promise<RoutineFile | null> {
  if (!canEdit(actor)) return null;
  const { db } = getDb();
  const [row] = await db
    .select({
      fileName: examSchedules.fileName,
      fileType: examSchedules.fileType,
      fileSize: examSchedules.fileSize,
      fileData: examSchedules.fileData,
    })
    .from(examSchedules)
    .where(and(eq(examSchedules.id, id), isNull(examSchedules.archivedAt)))
    .limit(1);
  if (!row || !row.fileData || !row.fileName || !row.fileType || row.fileSize === null) return null;
  return { name: row.fileName, type: row.fileType, size: row.fileSize, data: row.fileData };
}

/** Publication flag for one class and section. Null when the actor has no exam access. */
export async function loadPublished(
  actor: StaffIdentity,
  input: { term: string; className: string; section: string },
): Promise<boolean | null> {
  if (!canEdit(actor)) return null;
  if (!isTerm(input.term)) return null;
  const { db } = getDb();
  const [row] = await db
    .select({ published: examPublications.published })
    .from(examPublications)
    .where(
      and(
        eq(examPublications.term, input.term),
        eq(examPublications.className, input.className),
        eq(examPublications.section, input.section),
      ),
    )
    .limit(1);
  return row?.published ?? false;
}

/** Eligibility decisions for one term, per Student ID. Null when the actor has no exam access. */
export async function loadEligibility(
  actor: StaffIdentity,
  term: string,
): Promise<Record<string, "Pending" | "Approved" | "Rejected"> | null> {
  if (!canEdit(actor) || !isTerm(term)) return null;
  const { db } = getDb();
  const rows = await db
    .select({ id: examEligibility.studentId, status: examEligibility.status })
    .from(examEligibility)
    .where(eq(examEligibility.term, term));
  return Object.fromEntries(
    rows.map((r) => [r.id, r.status as "Pending" | "Approved" | "Rejected"]),
  );
}

export type PassRow = {
  id: string;
  term: string;
  studentId: string;
  exam: string;
  startDate: string;
  endDate: string;
  status: "Pending" | "Approved" | "Rejected";
  requestedBy: string;
  decidedBy: string | null;
};

/** Every temporary pass, newest first. Null when the actor has no exam access. */
export async function listPasses(actor: StaffIdentity): Promise<PassRow[] | null> {
  if (!canEdit(actor)) return null;
  const { db } = getDb();
  const rows = await db
    .select({
      id: tempPasses.id,
      term: tempPasses.term,
      studentId: tempPasses.studentId,
      exam: tempPasses.exam,
      startDate: tempPasses.startDate,
      endDate: tempPasses.endDate,
      status: tempPasses.status,
      requestedBy: tempPasses.requestedBy,
      decidedBy: tempPasses.decidedBy,
    })
    .from(tempPasses)
    .orderBy(sql`${tempPasses.createdAt} desc`);
  return rows.map((r) => ({ ...r, status: r.status as PassRow["status"] }));
}
