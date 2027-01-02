// Server-only: monthly report periods per class and section, and their publication to guardians.
// Every call checks module.exams. Removing a period archives it. Every write is audited.
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, examMonthlyReports } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { TERMS, type Term } from "./academic-rules";

export type MonthlyResult = { ok: true; id?: string } | { ok: false; message: string };
const deny = (message: string) => ({ ok: false as const, message });
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const canEdit = (actor: StaffIdentity) => serverPermsOf(actor.role).includes("module.exams");
const NO_ACCESS = "You do not have access to exams.";
const GONE = "This report period was not found. Reload the page.";

export interface MonthlyInput {
  term: Term;
  className: string;
  section: string;
  from: string;
  to: string;
}

export interface MonthlyRow {
  id: string;
  term: Term;
  className: string;
  section: string;
  from: string;
  to: string;
  published: boolean;
}

/** Creates a monthly period. The end date must not be before the start date. */
export async function createMonthly(
  actor: StaffIdentity,
  input: MonthlyInput,
): Promise<MonthlyResult> {
  if (!canEdit(actor)) return deny(NO_ACCESS);
  if (!(TERMS as readonly string[]).includes(input.term)) return deny("Pick a valid term.");
  if (!input.className.trim() || !input.section.trim()) return deny("Pick a class and section.");
  if (!ISO_DAY.test(input.from) || !ISO_DAY.test(input.to))
    return deny("Dates must be YYYY-MM-DD.");
  if (input.to < input.from) return deny("The end date cannot be before the start date.");
  const { db } = getDb();
  const id = `MR-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
  const duplicate = await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`exam_monthly:${input.term}|${input.className}|${input.section}|${input.from}|${input.to}`}))`,
    );
    const dup = await tx
      .select({ id: examMonthlyReports.id })
      .from(examMonthlyReports)
      .where(
        and(
          eq(examMonthlyReports.term, input.term),
          eq(examMonthlyReports.className, input.className),
          eq(examMonthlyReports.section, input.section),
          eq(examMonthlyReports.fromDate, input.from),
          eq(examMonthlyReports.toDate, input.to),
          isNull(examMonthlyReports.archivedAt),
        ),
      )
      .limit(1);
    if (dup.length) return true;
    await tx.insert(examMonthlyReports).values({
      id,
      term: input.term,
      className: input.className,
      section: input.section,
      fromDate: input.from,
      toDate: input.to,
      addedBy: actor.employeeId,
    });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "monthly_report.created",
      entity: "exam_monthly_reports",
      entityId: id,
      details: { term: input.term, className: input.className, section: input.section },
    });
    return false;
  });
  if (duplicate) return deny("This monthly period already exists.");
  return { ok: true, id };
}

/** Publishes or unpublishes one monthly period to guardians. */
export async function setMonthlyPublished(
  actor: StaffIdentity,
  id: string,
  published: boolean,
): Promise<MonthlyResult> {
  if (!canEdit(actor)) return deny(NO_ACCESS);
  const { db } = getDb();
  const found = await db.transaction(async (tx) => {
    const changed = await tx
      .update(examMonthlyReports)
      .set({ published, updatedAt: new Date() })
      .where(and(eq(examMonthlyReports.id, id), isNull(examMonthlyReports.archivedAt)))
      .returning({ id: examMonthlyReports.id });
    if (!changed.length) return false;
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: published ? "monthly_report.published" : "monthly_report.unpublished",
      entity: "exam_monthly_reports",
      entityId: id,
      details: {},
    });
    return true;
  });
  return found ? { ok: true, id } : deny(GONE);
}

/** Archives a monthly period. The row is kept. */
export async function archiveMonthly(actor: StaffIdentity, id: string): Promise<MonthlyResult> {
  if (!canEdit(actor)) return deny(NO_ACCESS);
  const { db } = getDb();
  const found = await db.transaction(async (tx) => {
    const changed = await tx
      .update(examMonthlyReports)
      .set({ archivedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(examMonthlyReports.id, id), isNull(examMonthlyReports.archivedAt)))
      .returning({ id: examMonthlyReports.id });
    if (!changed.length) return false;
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "monthly_report.archived",
      entity: "exam_monthly_reports",
      entityId: id,
      details: {},
    });
    return true;
  });
  return found ? { ok: true, id } : deny(GONE);
}

/** Active monthly periods. Null when the actor has no exam access. */
export async function listMonthly(actor: StaffIdentity): Promise<MonthlyRow[] | null> {
  if (!canEdit(actor)) return null;
  const { db } = getDb();
  const rows = await db
    .select()
    .from(examMonthlyReports)
    .where(isNull(examMonthlyReports.archivedAt));
  return rows.map((r) => ({
    id: r.id,
    term: r.term as Term,
    className: r.className,
    section: r.section,
    from: r.fromDate,
    to: r.toDate,
    published: r.published,
  }));
}
