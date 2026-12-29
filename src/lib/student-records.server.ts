// Server-only: student master records (Student ID is the key, exactly as issued).
// Every call is checked here against the signed-in actor; the browser RequirePerm is UX only.
// Writes are audited. Student rows are never deleted: status changes instead.
import { eq } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, students } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";

export const PROFILE_MAX_BYTES = 64 * 1024;

export type ProfileValue = string | number | boolean | null;

export type StudentRecordInput = {
  studentId: string;
  name: string;
  className: string | null;
  section: string | null;
  roll: string | null;
  branchId: string | null;
  sessionId: string | null;
  status: string;
  guardianName: string | null;
  guardianPhone: string | null;
  profile: Record<string, ProfileValue>;
};

export type StudentRecordResult =
  { ok: true; studentId: string; created: boolean } | { ok: false; message: string };

const deny = (message: string) => ({ ok: false as const, message });

/** Pure rule: which fields a record must have before it is saved. Returns a problem or null. */
export function studentRecordProblem(input: StudentRecordInput): string | null {
  if (!input.studentId.trim()) return "Student ID is required";
  if (!input.name.trim()) return "Student name is required";
  if (!["active", "left", "transferred", "inactive"].includes(input.status))
    return "Unknown student status";
  if (JSON.stringify(input.profile).length > PROFILE_MAX_BYTES)
    return "Student details are too large; remove attached images first";
  return null;
}

/** Create a new student, or update an existing one, in one transaction with an audit row. */
export async function saveStudentRecord(
  input: StudentRecordInput,
  actor: StaffIdentity,
): Promise<StudentRecordResult> {
  if (!serverPermsOf(actor.role).includes("students.manage"))
    return deny("You do not have permission to admit or edit students");
  const problem = studentRecordProblem(input);
  if (problem) return deny(problem);
  const { db } = getDb();
  const studentId = input.studentId.trim();
  const values = {
    name: input.name.trim(),
    className: input.className,
    section: input.section,
    roll: input.roll,
    branchId: input.branchId,
    sessionId: input.sessionId,
    status: input.status,
    guardianName: input.guardianName,
    guardianPhone: input.guardianPhone,
    profile: input.profile,
    updatedAt: new Date(),
  };
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ studentId: students.studentId })
      .from(students)
      .where(eq(students.studentId, studentId))
      .for("update");
    if (existing) {
      await tx.update(students).set(values).where(eq(students.studentId, studentId));
    } else {
      await tx.insert(students).values({ studentId, ...values });
    }
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: existing ? "students.updated" : "students.admitted",
      entity: "students",
      entityId: studentId,
      details: { status: input.status, className: input.className, section: input.section },
    });
    return { ok: true as const, studentId, created: !existing };
  });
}

/** Read the student list. Needs students.view; the profile is returned only to students.manage. */
export async function listStudentRecords(actor: StaffIdentity) {
  if (!serverPermsOf(actor.role).includes("students.view"))
    return deny("You do not have permission to view students");
  const canSeeProfile = serverPermsOf(actor.role).includes("students.manage");
  const { db } = getDb();
  const rows = await db.select().from(students).orderBy(students.studentId);
  return {
    ok: true as const,
    rows: rows.map((r) => ({
      studentId: r.studentId,
      name: r.name,
      className: r.className,
      section: r.section,
      roll: r.roll,
      branchId: r.branchId,
      sessionId: r.sessionId,
      status: r.status,
      guardianName: r.guardianName,
      guardianPhone: r.guardianPhone,
      // Private details (NID, medical notes, family data) go only to roles that can admit and edit.
      profile: canSeeProfile ? (r.profile as Record<string, ProfileValue>) : {},
      updatedAt: r.updatedAt.toISOString(),
    })),
  };
}
