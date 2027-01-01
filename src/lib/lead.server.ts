// Admission leads on the server (Batch 5). Key: lead id for leads; Form No (applicants) and Student ID
// (students) for the admission hand-off. Permission: module.front-office (leads are a Front Office page).
// Dedupe is by normalised phone, enforced by a unique index as well as checked in code.
// Activities are append-only rows; stage changes are status fields, never deletes.
import { and, eq } from "drizzle-orm";
import type { StaffIdentity } from "./auth.server";
import { applicants, leadActivities, leadLeads, students } from "./db/schema";
import {
  activityProblem,
  dedupeMessage,
  leadProblem,
  moveProblem,
  normPhone,
  stageAfterActivity,
  type Activity,
  type Stage,
} from "./lead-rules";
import { guardedWrite, newId, refuse, type WriteResult } from "./staff-write.server";

const PERM = "module.front-office" as const;
export type LeadResult = WriteResult;

/** Bulk import limits, same as lead-store importCsv. */
export const IMPORT_MAX_ROWS = 2000;
export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;

export interface LeadInput {
  source: string;
  campaign: string;
  guardian: string;
  phone: string;
  email: string;
  child: string;
  classWanted: string;
  area: string;
  nextFollowUp: string;
  idempotencyKey: string;
}

/** Create a lead. A phone already on file is refused with the existing lead id. */
export async function createLead(input: LeadInput, identity: StaffIdentity): Promise<LeadResult> {
  const problem = leadProblem(input);
  if (problem) return { ok: false, message: problem };
  return guardedWrite(identity, PERM, input.idempotencyKey, "lead.create", input, async (tx) => {
    const phoneNorm = normPhone(input.phone);
    const [dupe] = await tx
      .select({ id: leadLeads.id, guardian: leadLeads.guardian })
      .from(leadLeads)
      .where(eq(leadLeads.phoneNorm, phoneNorm));
    if (dupe) refuse(dedupeMessage(dupe.id, dupe.guardian));
    const id = newId("LD");
    await tx.insert(leadLeads).values({
      id,
      source: input.source,
      campaign: input.campaign.trim(),
      guardian: input.guardian.trim(),
      phone: input.phone.trim(),
      phoneNorm,
      email: input.email.trim(),
      child: input.child.trim(),
      classWanted: input.classWanted.trim(),
      area: input.area.trim(),
      nextFollowUp: input.nextFollowUp || null,
    });
    return { id, action: "lead.create", entity: "lead_lead", details: { source: input.source } };
  });
}

export interface ActivityInput {
  leadId: string;
  kind: string;
  outcome: string;
  note: string;
  nextFollowUp: string;
  idempotencyKey: string;
}

/** Log a contact. The first real contact moves New to Contacted. Append-only. */
export async function logActivity(
  input: ActivityInput,
  identity: StaffIdentity,
): Promise<LeadResult> {
  const problem = activityProblem(input);
  if (problem) return { ok: false, message: problem };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "lead.activity",
    input,
    async (tx, actor) => {
      const [lead] = await tx.select().from(leadLeads).where(eq(leadLeads.id, input.leadId));
      if (!lead) refuse("Lead not found");
      const id = newId("LA");
      await tx.insert(leadActivities).values({
        id,
        leadId: input.leadId,
        kind: input.kind,
        outcome: input.outcome,
        note: input.note.trim(),
        byId: actor,
      });
      const next = stageAfterActivity(lead.stage as Stage, input.kind as Activity);
      const moved = await tx
        .update(leadLeads)
        .set({
          stage: next,
          nextFollowUp: input.nextFollowUp || lead.nextFollowUp,
        })
        .where(and(eq(leadLeads.id, input.leadId), eq(leadLeads.stage, lead.stage)))
        .returning({ id: leadLeads.id });
      // Another write changed the stage after we read it: refuse, so nothing is half-saved.
      if (moved.length === 0)
        refuse("This lead was changed by someone else. Reload and try again.");
      return {
        id,
        action: "lead.activity",
        entity: "lead_activity",
        details: { leadId: input.leadId, kind: input.kind, stage: next },
      };
    },
  );
}

export interface MoveInput {
  leadId: string;
  target: string;
  lostReason: string;
  applicantId: string;
  studentId: string;
  idempotencyKey: string;
}

/** Stage move (Applied / Admitted / Lost / other). The hand-off IDs are checked against the records. */
export async function moveLead(input: MoveInput, identity: StaffIdentity): Promise<LeadResult> {
  return guardedWrite(identity, PERM, input.idempotencyKey, "lead.move", input, async (tx) => {
    const [lead] = await tx.select().from(leadLeads).where(eq(leadLeads.id, input.leadId));
    if (!lead) refuse("Lead not found");
    const applicantExists = input.applicantId.trim()
      ? !!(
          await tx
            .select({ f: applicants.formNo })
            .from(applicants)
            .where(eq(applicants.formNo, input.applicantId.trim()))
        )[0]
      : false;
    const studentExists = input.studentId.trim()
      ? !!(
          await tx
            .select({ s: students.studentId })
            .from(students)
            .where(eq(students.studentId, input.studentId.trim()))
        )[0]
      : false;
    const problem = moveProblem({
      current: lead.stage as Stage,
      target: input.target,
      lostReason: input.lostReason,
      applicantId: input.applicantId,
      studentId: input.studentId,
      applicantExists,
      studentExists,
    });
    if (problem) refuse(problem);
    if (lead.stage === input.target)
      return {
        id: input.leadId,
        action: "lead.move",
        entity: "lead_lead",
        details: { noop: true },
      };
    // An Admitted move may leave the Form No blank: keep the link set at Applied in that case.
    const formNo = input.applicantId.trim() || lead.applicantFormNo;
    const moved = await tx
      .update(leadLeads)
      .set({
        stage: input.target,
        lostReason: input.target === "Lost" ? input.lostReason.trim() : lead.lostReason,
        applicantFormNo:
          input.target === "Applied" || input.target === "Admitted" ? formNo : lead.applicantFormNo,
        studentId: input.target === "Admitted" ? input.studentId.trim() : lead.studentId,
      })
      .where(and(eq(leadLeads.id, input.leadId), eq(leadLeads.stage, lead.stage)))
      .returning({ id: leadLeads.id });
    if (moved.length === 0) refuse("This lead was changed by someone else. Reload and try again.");
    return {
      id: input.leadId,
      action: "lead.move",
      entity: "lead_lead",
      details: { from: lead.stage, to: input.target },
    };
  });
}

export interface ImportInput {
  rows: Omit<LeadInput, "idempotencyKey">[];
  idempotencyKey: string;
}

/** Bulk import: one transaction, all rows or none. Row count and byte size are capped. */
export async function importLeads(
  input: ImportInput,
  identity: StaffIdentity,
): Promise<LeadResult> {
  if (input.rows.length === 0) return { ok: false, message: "No rows to import" };
  if (input.rows.length > IMPORT_MAX_ROWS)
    return { ok: false, message: `Import at most ${IMPORT_MAX_ROWS} rows at a time` };
  const bytes = new TextEncoder().encode(JSON.stringify(input.rows)).length;
  if (bytes > IMPORT_MAX_BYTES)
    return { ok: false, message: "The import file is too large (max 2 MB)" };
  for (const [i, r] of input.rows.entries()) {
    const p = leadProblem(r);
    if (p) return { ok: false, message: `Row ${i + 1}: ${p}` };
  }
  // Duplicates inside the file itself are refused before any write.
  const seen = new Set<string>();
  for (const [i, r] of input.rows.entries()) {
    const n = normPhone(r.phone);
    if (seen.has(n))
      return { ok: false, message: `Row ${i + 1}: this number appears twice in the file` };
    seen.add(n);
  }
  return guardedWrite(identity, PERM, input.idempotencyKey, "lead.import", input, async (tx) => {
    const ids: string[] = [];
    for (const r of input.rows) {
      const phoneNorm = normPhone(r.phone);
      const [dupe] = await tx
        .select({ id: leadLeads.id, guardian: leadLeads.guardian })
        .from(leadLeads)
        .where(eq(leadLeads.phoneNorm, phoneNorm));
      if (dupe) refuse(dedupeMessage(dupe.id, dupe.guardian));
      const id = newId("LD");
      ids.push(id);
      await tx.insert(leadLeads).values({
        id,
        source: r.source,
        campaign: r.campaign.trim(),
        guardian: r.guardian.trim(),
        phone: r.phone.trim(),
        phoneNorm,
        email: r.email.trim(),
        child: r.child.trim(),
        classWanted: r.classWanted.trim(),
        area: r.area.trim(),
        nextFollowUp: r.nextFollowUp || null,
      });
    }
    return {
      id: `IMPORT-${ids.length}`,
      action: "lead.import",
      entity: "lead_lead",
      details: { count: ids.length },
    };
  });
}
