// Server-only: student master records. The full StudentRec (as the browser store uses it) is kept in
// students.profile as JSON; the indexed columns (name, class, section, status, guardian) are copied from it
// here, never trusted from the browser. Student ID is the key, exactly as issued.
// Every call is checked against the signed-in actor. Writes are audited. Records are never hard-deleted.
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "./db/client.server";
import { applicants, auditLog, students } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { RECORD_MAX_BYTES } from "./student-records.limits";

// A record carries one photo as a resized WebP data URL (about 640 px), so the limit is set well above that.

const CORE = z
  .object({
    id: z.string().trim().min(1).max(40),
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().max(80),
    className: z.string().max(40),
    section: z.string().max(10),
    status: z.enum(["Active", "Alumni"]),
    fatherName: z.string().max(160),
    fatherPhone: z.string().max(30),
  })
  .passthrough();

export type SaveMode = "admit" | "update";
export type StudentRecordResult =
  { ok: true; studentId: string; created: boolean } | { ok: false; message: string };

const deny = (message: string) => ({ ok: false as const, message });

/** Parse and check the record sent by the browser. Returns the record or a problem. */
export function parseStudentRecord(
  studentId: string,
  recordJson: string,
): { record: z.infer<typeof CORE> & Record<string, unknown> } | { problem: string } {
  if (Buffer.byteLength(recordJson, "utf8") > RECORD_MAX_BYTES)
    return { problem: "Student details are too large; remove attached images first" };
  let raw: unknown;
  try {
    raw = JSON.parse(recordJson);
  } catch {
    return { problem: "Student details could not be read" };
  }
  const parsed = CORE.safeParse(raw);
  if (!parsed.success) return { problem: "Student details are incomplete or invalid" };
  if (parsed.data.id !== studentId.trim()) return { problem: "Student ID does not match" };
  return { record: parsed.data as z.infer<typeof CORE> & Record<string, unknown> };
}

/**
 * Admit a new student, or update one that exists. Refuses to overwrite in the wrong direction.
 * legacyUpload is set when old browser records are sent: a former student the server does not hold yet
 * keeps Alumni. It changes nothing for a student the server already has.
 */
export async function saveStudentRecord(
  mode: SaveMode,
  studentId: string,
  recordJson: string,
  actor: StaffIdentity,
  { legacyUpload = false }: { legacyUpload?: boolean | undefined } = {},
): Promise<StudentRecordResult> {
  if (!serverPermsOf(actor.role).includes("module.students"))
    return deny("You do not have permission to admit or edit students");
  const parsed = parseStudentRecord(studentId, recordJson);
  if ("problem" in parsed) return deny(parsed.problem);
  const rec = parsed.record;
  const id = rec.id;
  const { db } = getDb();
  return db.transaction(async (tx) => {
    // A new Student ID has no row to lock, so two admissions queue on the ID itself.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"student:" + id}))`);
    const [existing] = await tx
      .select({ studentId: students.studentId, status: students.status })
      .from(students)
      .where(eq(students.studentId, id))
      .for("update");
    if (mode === "admit" && existing) return deny("This student ID already exists");
    if (mode === "update" && !existing) return deny("Student not found");
    // Only an approved exit (two people) moves a student to Alumni, so a save never changes status.
    // A former student first sent from an old browser record left before the server held them.
    const legacy = legacyUpload && mode === "admit";
    const status = existing ? existing.status : legacy ? rec.status : "Active";
    const values = {
      name: `${rec.firstName} ${rec.lastName}`.trim(),
      className: rec.className || null,
      section: rec.section || null,
      status,
      guardianName: rec.fatherName || null,
      guardianPhone: rec.fatherPhone || null,
      profile: { ...rec, status },
      updatedAt: new Date(),
    };
    if (existing) await tx.update(students).set(values).where(eq(students.studentId, id));
    else await tx.insert(students).values({ studentId: id, ...values });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: existing ? "students.updated" : "students.admitted",
      entity: "students",
      entityId: id,
      details: {
        status,
        className: rec.className,
        section: rec.section,
        ...(legacy ? { legacyUpload: true } : {}),
      },
    });
    // Admitting from an application marks that application Admitted in the same transaction.
    const fromForm: unknown = rec["fromForm"];
    const formNo = typeof fromForm === "string" ? fromForm.trim() : "";
    if (formNo) {
      await tx
        .update(applicants)
        .set({ status: "Admitted", updatedAt: new Date() })
        .where(eq(applicants.formNo, formNo));
    }
    return { ok: true as const, studentId: id, created: !existing };
  });
}

/** List students. Needs students.view. The profile and photo go only to module.students. */
export async function listStudentRecords(actor: StaffIdentity) {
  const perms = serverPermsOf(actor.role);
  if (!perms.includes("students.view")) return deny("You do not have permission to view students");
  const full = perms.includes("module.students");
  const { db } = getDb();
  const rows = await db.select().from(students).orderBy(students.studentId);
  return {
    ok: true as const,
    rows: rows.map((r) => {
      const rec = { ...(r.profile as Record<string, unknown>) };
      if (!full) {
        delete rec["profile"];
        delete rec["photo"];
      }
      return {
        studentId: r.studentId,
        status: r.status,
        // JSON text keeps the wire type simple; the browser parses it back into a StudentRec.
        record: JSON.stringify(rec),
        updatedAt: r.updatedAt.toISOString(),
      };
    }),
  };
}
