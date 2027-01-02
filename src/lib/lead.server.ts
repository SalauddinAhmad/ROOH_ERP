// Admission leads on the server. Key: lead id for leads; Form No (applicants) and Student ID
// (students) for the admission hand-off. Permission: module.front-office (leads are a Front Office page).
// Dedupe is by normalised phone, enforced by a unique index as well as checked in code under one lock.
// The timeline is append-only; deleting a lead only archives it.
import { and, desc, eq, isNull, ne, sql } from "drizzle-orm";
import type { StaffIdentity } from "./auth.server";
import { getDb } from "./db/client.server";
import { applicants, employees, leadActivities, leadLeads, students } from "./db/schema";
import {
  activityProblem,
  dedupeMessage,
  leadProblem,
  moveProblem,
  normPhone,
  readLeadCsv,
  stageAfterActivity,
  type Activity,
  type Lead,
  type LeadData,
  type Stage,
  type StudentLead,
  type TimelineKind,
} from "./lead-rules";
import {
  allowed,
  guardedWrite,
  newId,
  refuse,
  type Tx,
  type WriteResult,
} from "./staff-write.server";

const PERM = "module.front-office" as const;
export type LeadResult = WriteResult;
export type ImportResult =
  | (Extract<WriteResult, { ok: true }> & {
      /** Absent when the server had already done this import. */
      added?: number;
      duplicates?: number;
      invalid?: number;
    })
  | Extract<WriteResult, { ok: false }>;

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
  assignedTo?: string | undefined;
  idempotencyKey: string;
}

/** One lock for every write that adds or changes a phone number, taken before the duplicate check. */
const lockPhones = (tx: Tx) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext('lead:phones'))`);

/** The highest lead number used so far, archived leads included. Call under lockPhones. */
async function lastNumber(tx: Tx): Promise<number> {
  const [row] = await tx
    .select({
      n: sql<number>`coalesce(max(substring(${leadLeads.id} from '^LD-([0-9]{1,9})$')::int), 1000)::int`,
    })
    .from(leadLeads);
  return Math.max(1000, row?.n ?? 1000);
}

async function refuseTakenPhone(tx: Tx, phoneNorm: string, exceptId = "") {
  const [dupe] = await tx
    .select({ id: leadLeads.id, guardian: leadLeads.guardian })
    .from(leadLeads)
    .where(
      and(
        eq(leadLeads.phoneNorm, phoneNorm),
        isNull(leadLeads.archivedAt),
        ne(leadLeads.id, exceptId),
      ),
    );
  if (dupe) refuse(dedupeMessage(dupe.id, dupe.guardian));
}

/** The lead, locked until the transaction ends. */
async function lockLead(tx: Tx, id: string) {
  const [lead] = await tx
    .select()
    .from(leadLeads)
    .where(and(eq(leadLeads.id, id), isNull(leadLeads.archivedAt)))
    .for("update");
  if (!lead) refuse("Lead not found");
  return lead;
}

async function refuseUnknownStaff(tx: Tx, employeeId: string) {
  if (!employeeId) return;
  const [row] = await tx
    .select({ id: employees.employeeId })
    .from(employees)
    .where(eq(employees.employeeId, employeeId));
  if (!row) refuse("Choose a staff member from the list");
}

const timeline = (
  tx: Tx,
  leadId: string,
  kind: TimelineKind,
  note: string,
  byId: string,
  outcome = "",
) =>
  tx.insert(leadActivities).values({
    id: newId("LA"),
    leadId,
    kind,
    outcome,
    note: note.slice(0, 1000),
    byId,
  });

const columns = (x: Omit<LeadInput, "idempotencyKey" | "assignedTo">) => ({
  source: x.source,
  campaign: x.campaign.trim(),
  guardian: x.guardian.trim(),
  phone: normPhone(x.phone),
  phoneNorm: normPhone(x.phone),
  email: x.email.trim(),
  child: x.child.trim(),
  classWanted: x.classWanted.trim(),
  area: x.area.trim(),
  nextFollowUp: x.nextFollowUp || null,
});

/** Create a lead. A phone already on file is refused with the existing lead id. */
export async function createLead(input: LeadInput, identity: StaffIdentity): Promise<LeadResult> {
  const problem = leadProblem(input);
  if (problem) return { ok: false, message: problem };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "lead.create",
    input,
    async (tx, actor) => {
      await lockPhones(tx);
      await refuseTakenPhone(tx, normPhone(input.phone));
      const assignedTo = input.assignedTo?.trim() ?? "";
      await refuseUnknownStaff(tx, assignedTo);
      const id = `LD-${(await lastNumber(tx)) + 1}`;
      await tx.insert(leadLeads).values({ id, ...columns(input), assignedTo });
      await timeline(tx, id, "Created", "Lead added", actor);
      return { id, action: "lead.create", entity: "lead_lead", details: { source: input.source } };
    },
  );
}

/** Edit a lead's details. The stage and the timeline are not changed here. */
export async function updateLead(
  input: LeadInput & { id: string },
  identity: StaffIdentity,
): Promise<LeadResult> {
  const problem = leadProblem(input);
  if (problem) return { ok: false, message: problem };
  return guardedWrite(identity, PERM, input.idempotencyKey, "lead.update", input, async (tx) => {
    await lockPhones(tx);
    const lead = await lockLead(tx, input.id);
    await refuseTakenPhone(tx, normPhone(input.phone), lead.id);
    const assignedTo = input.assignedTo?.trim() ?? lead.assignedTo;
    if (assignedTo !== lead.assignedTo) await refuseUnknownStaff(tx, assignedTo);
    const next = { ...columns(input), assignedTo };
    await tx.update(leadLeads).set(next).where(eq(leadLeads.id, lead.id));
    const changed = Object.entries(next)
      .filter(([k, v]) => lead[k as keyof typeof next] !== v)
      .map(([k]) => k);
    return { id: lead.id, action: "lead.update", entity: "lead_lead", details: { changed } };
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
      const lead = await lockLead(tx, input.leadId);
      await timeline(tx, lead.id, input.kind as Activity, input.note.trim(), actor, input.outcome);
      const next = stageAfterActivity(lead.stage as Stage, input.kind as Activity);
      await tx
        .update(leadLeads)
        .set({ stage: next, nextFollowUp: input.nextFollowUp || lead.nextFollowUp })
        .where(eq(leadLeads.id, lead.id));
      return {
        id: lead.id,
        action: "lead.activity",
        entity: "lead_lead",
        details: { kind: input.kind, stage: next },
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

/** The Student ID exactly as issued, whatever case was typed; "" when there is no such student. */
async function issuedStudentId(tx: Tx, typed: string): Promise<string> {
  if (!typed) return "";
  const rows = await tx
    .select({ id: students.studentId })
    .from(students)
    .where(sql`upper(${students.studentId}) = upper(${typed})`);
  return (rows.find((r) => r.id === typed) ?? rows[0])?.id ?? "";
}

/** Stage move (Applied / Admitted / Lost / other). The hand-off IDs are checked against the records. */
export async function moveLead(input: MoveInput, identity: StaffIdentity): Promise<LeadResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "lead.move",
    input,
    async (tx, actor) => {
      const lead = await lockLead(tx, input.leadId);
      // A move that does not carry an ID keeps the one the lead already has.
      const formNo = input.applicantId.trim();
      const typed = input.studentId.trim();
      const applicantExists = formNo
        ? !!(
            await tx
              .select({ f: applicants.formNo })
              .from(applicants)
              .where(eq(applicants.formNo, formNo))
          )[0]
        : false;
      const studentId = await issuedStudentId(tx, typed);
      const problem = moveProblem({
        current: lead.stage as Stage,
        target: input.target,
        lostReason: input.lostReason,
        applicantId: formNo,
        studentId: typed,
        applicantExists,
        studentExists: !!studentId,
      });
      if (problem) refuse(problem);
      const done = { id: lead.id, action: "lead.move", entity: "lead_lead" };
      if (lead.stage === input.target) return { ...done, details: { noop: true } };
      const lostReason = input.target === "Lost" ? input.lostReason.trim().slice(0, 300) : "";
      await tx
        .update(leadLeads)
        .set({
          stage: input.target,
          lostReason,
          applicantFormNo: input.target === "Applied" ? formNo : lead.applicantFormNo,
          studentId: input.target === "Admitted" ? studentId : lead.studentId,
        })
        .where(eq(leadLeads.id, lead.id));
      await timeline(
        tx,
        lead.id,
        "Stage",
        `${lead.stage} → ${input.target}${lostReason ? ` · ${lostReason}` : ""}${input.target === "Admitted" ? ` · Student ID ${studentId}` : ""}`,
        actor,
      );
      return { ...done, details: { from: lead.stage, to: input.target } };
    },
  );
}

/** Hide a lead and its history. Nothing is removed; its number can be entered again. */
export async function archiveLead(
  input: { leadId: string; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<LeadResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "lead.archive",
    input,
    async (tx, actor) => {
      const lead = await lockLead(tx, input.leadId);
      await tx
        .update(leadLeads)
        .set({ archivedAt: new Date(), archivedBy: actor })
        .where(eq(leadLeads.id, lead.id));
      return { id: lead.id, action: "lead.archive", entity: "lead_lead", details: {} };
    },
  );
}

export interface ImportInput {
  text: string;
  source: string;
  idempotencyKey: string;
}

/**
 * CSV import in one transaction. Invalid rows and numbers already on file (or repeated in the file)
 * are skipped and counted.
 */
export async function importLeads(
  input: ImportInput,
  identity: StaffIdentity,
): Promise<ImportResult> {
  const file = readLeadCsv(input.text);
  if ("error" in file) return { ok: false, message: file.error };
  let counts: { added: number; duplicates: number; invalid: number } | undefined;
  const result = await guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "lead.import",
    input,
    async (tx, actor) => {
      await lockPhones(tx);
      const taken = new Set(
        (
          await tx
            .select({ p: leadLeads.phoneNorm })
            .from(leadLeads)
            .where(isNull(leadLeads.archivedAt))
        ).map((r) => r.p),
      );
      const rows = file.rows.filter((r) => !taken.has(r.phone));
      let n = await lastNumber(tx);
      for (const r of rows) {
        const id = `LD-${++n}`;
        await tx.insert(leadLeads).values({
          id,
          ...columns({ ...r, source: input.source, nextFollowUp: "" }),
          assignedTo: actor,
          ...(r.createdAt ? { createdAt: new Date(r.createdAt) } : {}),
        });
        await timeline(tx, id, "Import", `Imported from ${input.source} file`, actor);
      }
      counts = {
        added: rows.length,
        duplicates: file.duplicates + file.rows.length - rows.length,
        invalid: file.invalid,
      };
      return {
        id: newId("IMPORT"),
        action: "lead.import",
        entity: "lead_lead",
        details: { source: input.source, ...counts },
      };
    },
  );
  return result.ok && !result.replayed ? { ...result, ...counts } : result;
}

const leadNumber = (id: string) => Number(id.slice(3)) || 0;

/** Every lead that is not archived, with its timeline. Null without the Front Office permission. */
export async function listLeads(identity: StaffIdentity): Promise<LeadData | null> {
  if (!(await allowed(identity, PERM))) return null;
  const { db } = getDb();
  const rows = await db.select().from(leadLeads).where(isNull(leadLeads.archivedAt));
  const acts = await db
    .select({ a: leadActivities })
    .from(leadActivities)
    .innerJoin(leadLeads, eq(leadLeads.id, leadActivities.leadId))
    .where(isNull(leadLeads.archivedAt))
    .orderBy(desc(leadActivities.at));
  const staff = await db
    .select({ id: employees.employeeId, name: employees.name })
    .from(employees)
    .orderBy(employees.name);
  const byLead = new Map<string, Lead["activities"]>();
  for (const { a } of acts) {
    const list = byLead.get(a.leadId) ?? [];
    list.push({
      id: a.id,
      at: a.at.toISOString(),
      kind: a.kind as TimelineKind,
      outcome: a.outcome,
      note: a.note,
      by: a.byId,
    });
    byLead.set(a.leadId, list);
  }
  return {
    staff,
    leads: rows
      .sort((x, y) => leadNumber(y.id) - leadNumber(x.id))
      .map((l) => ({
        id: l.id,
        createdAt: l.createdAt.toISOString(),
        source: l.source as Lead["source"],
        campaign: l.campaign,
        guardian: l.guardian,
        phone: l.phone,
        email: l.email,
        child: l.child,
        classWanted: l.classWanted,
        area: l.area,
        stage: l.stage as Stage,
        assignedTo: l.assignedTo,
        nextFollowUp: l.nextFollowUp ?? "",
        lostReason: l.lostReason,
        applicantId: l.applicantFormNo ?? "",
        studentId: l.studentId ?? "",
        activities: byLead.get(l.id) ?? [],
      })),
  };
}

/** The enquiry one student came from, by Student ID. `lead` is null when there is none. */
export async function studentLead(
  studentId: string,
  identity: StaffIdentity,
): Promise<{ lead: StudentLead | null } | null> {
  if (!(await allowed(identity, PERM))) return null;
  const { db } = getDb();
  const rows = await db
    .select()
    .from(leadLeads)
    .where(and(eq(leadLeads.studentId, studentId), isNull(leadLeads.archivedAt)));
  const l = rows.sort((x, y) => leadNumber(y.id) - leadNumber(x.id))[0];
  if (!l) return { lead: null };
  const acts = await db
    .select({ kind: leadActivities.kind })
    .from(leadActivities)
    .where(eq(leadActivities.leadId, l.id));
  return {
    lead: {
      id: l.id,
      source: l.source,
      campaign: l.campaign,
      createdAt: l.createdAt.toISOString(),
      contacts: acts.filter((a) => !["Stage", "Import", "Created"].includes(a.kind)).length,
    },
  };
}
