// Admission applications on the server. Keyed by the printed form number.
// Rules: a new application starts Pending; an Admitted application is final. "Admitted" is saved only when a
// student record on the server already points at this form (profile.fromForm), so an admission cannot be
// faked from a plain save. Every write is audited.
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "./db/client.server";
import { applicants, auditLog, students } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { RECORD_MAX_BYTES } from "./student-records.limits";

export const APPLICANT_STATUSES = ["Pending", "Eligible", "Not Eligible", "Admitted"] as const;
type ApplicantStatus = (typeof APPLICANT_STATUSES)[number];

const APPLICANT = z
  .object({
    formNo: z.string().trim().min(1).max(40),
    session: z.string().max(40),
    classFor: z.string().max(60),
    status: z.enum(APPLICANT_STATUSES).optional(),
  })
  .passthrough();

type Result = { ok: true; formNo: string } | { ok: false; message: string };
const deny = (message: string): Result => ({ ok: false, message });

/** Creates an application (mode "submit") or updates one (mode "update", e.g. the entrance test result). */
export async function saveApplicantRecord(
  mode: "submit" | "update",
  recordJson: string,
  actor: StaffIdentity,
): Promise<Result> {
  if (!serverPermsOf(actor.role).includes("module.students"))
    return deny("You do not have permission to change applications");
  if (Buffer.byteLength(recordJson, "utf8") > RECORD_MAX_BYTES)
    return deny("Application details are too large; remove attached images first");
  let raw: unknown;
  try {
    raw = JSON.parse(recordJson);
  } catch {
    return deny("Application details could not be read");
  }
  const parsed = APPLICANT.safeParse(raw);
  if (!parsed.success) return deny("Application details are incomplete or invalid");
  const rec = parsed.data;
  const formNo = rec.formNo;
  const { db } = getDb();
  return db.transaction(async (tx) => {
    // A new form number has no row to lock, so two submissions queue on the number itself.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"applicant:" + formNo}))`);
    const [existing] = await tx
      .select({ status: applicants.status })
      .from(applicants)
      .where(eq(applicants.formNo, formNo))
      .for("update");
    if (mode === "submit" && existing)
      return deny("An application for this form number already exists");
    if (mode === "update" && !existing) return deny("Application not found");
    if (existing?.status === "Admitted") return deny("An admitted application cannot be changed");
    if (rec.status === "Admitted") {
      const [linked] = await tx
        .select({ studentId: students.studentId })
        .from(students)
        .where(sql`${students.profile}->>'fromForm' = ${formNo}`)
        .limit(1);
      if (!linked) return deny("Admit the applicant from the admission screen");
    }
    const status: ApplicantStatus = (rec.status ??
      existing?.status ??
      "Pending") as ApplicantStatus;
    const values = {
      status,
      session: rec.session || null,
      classFor: rec.classFor || null,
      data: { ...rec, status },
      updatedAt: new Date(),
    };
    if (existing) await tx.update(applicants).set(values).where(eq(applicants.formNo, formNo));
    else await tx.insert(applicants).values({ formNo, ...values });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: existing ? "applicant.updated" : "applicant.submitted",
      entity: "applicants",
      entityId: formNo,
      details: { status },
    });
    return { ok: true as const, formNo };
  });
}

export type ApplicantRow = {
  formNo: string;
  status: string;
  session: string;
  classFor: string;
  /** Full application JSON. Only sent to module.students, since it holds a photo and personal details. */
  record: string | null;
  updatedAt: string;
};

/** Lists applications. Needs students.view; the full record needs module.students. */
export async function listApplicantRecords(actor: StaffIdentity): Promise<ApplicantRow[] | null> {
  const perms = serverPermsOf(actor.role);
  if (!perms.includes("students.view")) return null;
  const full = perms.includes("module.students");
  const { db } = getDb();
  const rows = await db.select().from(applicants);
  return rows.map((r) => ({
    formNo: r.formNo,
    status: r.status,
    session: r.session ?? "",
    classFor: r.classFor ?? "",
    record: full ? JSON.stringify({ ...(r.data as object), status: r.status }) : null,
    updatedAt: r.updatedAt.toISOString(),
  }));
}
