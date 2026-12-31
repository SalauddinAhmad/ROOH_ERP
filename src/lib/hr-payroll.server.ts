// Server-only: HR and payroll inputs (Batch 1). Pay profile, salary changes, overtime, festival and
// adjustments, leave, check-ins, resignations, letters and exit interviews. Each write runs in one
// transaction. A decision locks its row and only moves a Pending item, so two clicks cannot both decide
// it, and the maker can never be the checker. Callers must already be signed in (hr-payroll.functions.ts).
import { and, eq } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  auditLog,
  employees,
  exitInterviews,
  leaveRequests,
  payProfiles,
  payrollMonthInputs,
  resignations,
  salaryChanges,
  staffCheckins,
  staffLetters,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { today } from "./dates";
import {
  decisionProblem,
  leaveDaysOf,
  nextSalaryProblem,
  overtimeProblem,
  ratingProblem,
  timeProblem,
} from "./hr-payroll-rules";

export type HrResult = { ok: true; id?: string } | { ok: false; message: string };
type Tx = Parameters<Parameters<ReturnType<typeof getDb>["db"]["transaction"]>[0]>[0];

const canManage = (role: string) => serverPermsOf(role).includes("module.hr");

/** Reads the actor's role and login state from the database, never from the browser. */
async function loadActor(tx: Tx, identity: StaffIdentity) {
  const [row] = await tx
    .select({ role: employees.role, loginActive: employees.loginActive })
    .from(employees)
    .where(eq(employees.employeeId, identity.employeeId));
  if (!row || !row.loginActive) return null;
  return { employeeId: identity.employeeId, role: row.role, canHr: canManage(row.role) };
}

async function employeeExists(tx: Tx, employeeId: string): Promise<boolean> {
  const [row] = await tx
    .select({ id: employees.employeeId })
    .from(employees)
    .where(eq(employees.employeeId, employeeId));
  return Boolean(row);
}

async function audit(
  tx: Tx,
  actorId: string,
  action: string,
  entity: string,
  entityId: string,
  details: Record<string, unknown>,
) {
  await tx.insert(auditLog).values({ actorId, action, entity, entityId, details });
}

const newId = () => crypto.randomUUID();
const MONEY = 2;
const fmt = (n: number) => n.toFixed(MONEY);

/** HR proposes a salary change. Nothing is paid on it until another HR person approves it. */
export async function proposeSalaryChange(
  input: { employeeId: string; increment: number; month: string },
  identity: StaffIdentity,
): Promise<HrResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor?.canHr) return { ok: false, message: "You cannot change salaries." };
    if (!(await employeeExists(tx, input.employeeId)))
      return { ok: false, message: "Staff not found." };
    const [profile] = await tx
      .select({ gross: payProfiles.gross })
      .from(payProfiles)
      .where(eq(payProfiles.employeeId, input.employeeId))
      .for("update");
    const previous = Number(profile?.gross ?? 0);
    const problem = nextSalaryProblem(previous, input.increment);
    if (problem) return { ok: false, message: problem };
    const id = newId();
    const next = previous + input.increment;
    await tx.insert(salaryChanges).values({
      id,
      employeeId: input.employeeId,
      previous: fmt(previous),
      increment: fmt(input.increment),
      next: fmt(next),
      month: input.month,
      status: "Pending",
      createdBy: actor.employeeId,
    });
    await audit(tx, actor.employeeId, "salary.propose", "salary_change", id, {
      employeeId: input.employeeId,
      next,
    });
    return { ok: true, id };
  });
}

/** Another HR person approves or rejects. Approval sets the gross in the same transaction. */
export async function decideSalaryChange(
  id: string,
  decision: "Approve" | "Reject",
  identity: StaffIdentity,
): Promise<HrResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor?.canHr) return { ok: false, message: "You cannot decide salary changes." };
    const [row] = await tx
      .select()
      .from(salaryChanges)
      .where(eq(salaryChanges.id, id))
      .for("update");
    if (!row) return { ok: false, message: "Not found." };
    const problem = decisionProblem(actor.employeeId, row.createdBy, row.status);
    if (problem) return { ok: false, message: problem };
    const status = decision === "Approve" ? "Approved" : "Rejected";
    const updated = await tx
      .update(salaryChanges)
      .set({ status, decidedBy: actor.employeeId, decidedOn: today() })
      .where(and(eq(salaryChanges.id, id), eq(salaryChanges.status, "Pending")))
      .returning({ id: salaryChanges.id });
    if (updated.length === 0) return { ok: false, message: "This is already decided." };
    if (decision === "Approve") {
      await tx
        .insert(payProfiles)
        .values({ employeeId: row.employeeId, gross: row.next, updatedBy: actor.employeeId })
        .onConflictDoUpdate({
          target: payProfiles.employeeId,
          set: { gross: row.next, updatedBy: actor.employeeId },
        });
    }
    await audit(tx, actor.employeeId, `salary.${status.toLowerCase()}`, "salary_change", id, {
      employeeId: row.employeeId,
    });
    return { ok: true, id };
  });
}

/** Overtime, festival and adjustment for one employee and month. */
export async function setMonthInputs(
  input: {
    employeeId: string;
    month: string;
    overtimeHours: number;
    festival: number;
    adjustmentAdd: number;
    adjustmentDeduct: number;
    adjustmentNote: string;
  },
  identity: StaffIdentity,
): Promise<HrResult> {
  const problem =
    overtimeProblem(input.overtimeHours) ??
    (input.festival < 0 || input.adjustmentAdd < 0 || input.adjustmentDeduct < 0
      ? "Amounts cannot be negative."
      : null);
  if (problem) return { ok: false, message: problem };
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor?.canHr) return { ok: false, message: "You cannot change payroll inputs." };
    if (!(await employeeExists(tx, input.employeeId)))
      return { ok: false, message: "Staff not found." };
    const values = {
      overtimeHours: input.overtimeHours.toFixed(2),
      festival: fmt(input.festival),
      adjustmentAdd: fmt(input.adjustmentAdd),
      adjustmentDeduct: fmt(input.adjustmentDeduct),
      adjustmentNote: input.adjustmentNote,
      updatedBy: actor.employeeId,
    };
    await tx
      .insert(payrollMonthInputs)
      .values({ employeeId: input.employeeId, month: input.month, ...values })
      .onConflictDoUpdate({
        target: [payrollMonthInputs.employeeId, payrollMonthInputs.month],
        set: values,
      });
    await audit(
      tx,
      actor.employeeId,
      "payroll.inputs",
      "payroll_month_input",
      `${input.employeeId}|${input.month}`,
      values,
    );
    return { ok: true };
  });
}

/** An employee applies for leave for themselves. */
export async function requestLeave(
  input: { type: string; from: string; to: string; reason: string; contact: string },
  identity: StaffIdentity,
): Promise<HrResult> {
  const span = leaveDaysOf(input.from, input.to);
  if ("problem" in span) return { ok: false, message: span.problem };
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return { ok: false, message: "Your account is not active." };
    const id = newId();
    await tx.insert(leaveRequests).values({
      id,
      employeeId: actor.employeeId,
      type: input.type,
      fromDay: input.from,
      toDay: input.to,
      days: span.days,
      reason: input.reason,
      contact: input.contact,
      status: "Pending",
      appliedOn: today(),
    });
    await audit(tx, actor.employeeId, "leave.request", "leave_request", id, { days: span.days });
    return { ok: true, id };
  });
}

/** HR decides a leave request. The applicant cannot decide their own (also a database check). */
export async function decideLeave(
  id: string,
  decision: "Approve" | "Reject",
  identity: StaffIdentity,
): Promise<HrResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor?.canHr) return { ok: false, message: "You cannot decide leave." };
    const [row] = await tx
      .select()
      .from(leaveRequests)
      .where(eq(leaveRequests.id, id))
      .for("update");
    if (!row) return { ok: false, message: "Not found." };
    const problem = decisionProblem(actor.employeeId, row.employeeId, row.status);
    if (problem) return { ok: false, message: problem };
    const status = decision === "Approve" ? "Approved" : "Rejected";
    const updated = await tx
      .update(leaveRequests)
      .set({ status, decidedBy: actor.employeeId, decidedOn: today() })
      .where(and(eq(leaveRequests.id, id), eq(leaveRequests.status, "Pending")))
      .returning({ id: leaveRequests.id });
    if (updated.length === 0) return { ok: false, message: "This is already decided." };
    await audit(tx, actor.employeeId, `leave.${status.toLowerCase()}`, "leave_request", id, {
      employeeId: row.employeeId,
    });
    return { ok: true, id };
  });
}

/** Records check-in and check-out for an employee on a day. Only the staff member or HR may do it. */
export async function recordCheckin(
  input: { employeeId: string; day: string; inTime: string | null; outTime: string | null },
  identity: StaffIdentity,
): Promise<HrResult> {
  const problem = timeProblem(input.inTime, input.outTime);
  if (problem) return { ok: false, message: problem };
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return { ok: false, message: "Your account is not active." };
    if (actor.employeeId !== input.employeeId && !actor.canHr) {
      return { ok: false, message: "You can record only your own check-in." };
    }
    if (!(await employeeExists(tx, input.employeeId)))
      return { ok: false, message: "Staff not found." };
    await tx
      .insert(staffCheckins)
      .values({
        employeeId: input.employeeId,
        day: input.day,
        inTime: input.inTime,
        outTime: input.outTime,
      })
      .onConflictDoUpdate({
        target: [staffCheckins.employeeId, staffCheckins.day],
        set: { inTime: input.inTime, outTime: input.outTime },
      });
    await audit(
      tx,
      actor.employeeId,
      "checkin.record",
      "staff_checkin",
      `${input.employeeId}|${input.day}`,
      {
        inTime: input.inTime,
        outTime: input.outTime,
      },
    );
    return { ok: true };
  });
}

/** An employee submits a resignation. The approver must be someone other than the employee. */
export async function requestResign(
  input: { lastDay: string; reason: string; approverId: string },
  identity: StaffIdentity,
): Promise<HrResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.lastDay))
    return { ok: false, message: "Pick a valid last day." };
  if (input.approverId === identity.employeeId)
    return { ok: false, message: "Choose someone other than yourself." };
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return { ok: false, message: "Your account is not active." };
    if (!(await employeeExists(tx, input.approverId)))
      return { ok: false, message: "Approver not found." };
    const id = newId();
    await tx.insert(resignations).values({
      id,
      employeeId: actor.employeeId,
      lastDay: input.lastDay,
      createdOn: today(),
      reason: input.reason,
      approverId: input.approverId,
      status: "Pending",
    });
    await audit(tx, actor.employeeId, "resign.request", "resignation", id, {
      lastDay: input.lastDay,
    });
    return { ok: true, id };
  });
}

/** HR decides a resignation. The employee cannot approve their own. */
export async function decideResign(
  id: string,
  decision: "Approve" | "Reject",
  identity: StaffIdentity,
): Promise<HrResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor?.canHr) return { ok: false, message: "You cannot decide resignations." };
    const [row] = await tx.select().from(resignations).where(eq(resignations.id, id)).for("update");
    if (!row) return { ok: false, message: "Not found." };
    const problem = decisionProblem(actor.employeeId, row.employeeId, row.status);
    if (problem) return { ok: false, message: problem };
    const status = decision === "Approve" ? "Approved" : "Rejected";
    const updated = await tx
      .update(resignations)
      .set({ status, decidedBy: actor.employeeId })
      .where(and(eq(resignations.id, id), eq(resignations.status, "Pending")))
      .returning({ id: resignations.id });
    if (updated.length === 0) return { ok: false, message: "This is already decided." };
    await audit(tx, actor.employeeId, `resign.${status.toLowerCase()}`, "resignation", id, {
      employeeId: row.employeeId,
    });
    return { ok: true, id };
  });
}

/** Issues a letter to staff. HR only. Letters are never edited or deleted. */
export async function issueLetter(
  input: { employeeId: string; kind: string; day: string; startDay: string | null; body: string },
  identity: StaffIdentity,
): Promise<HrResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor?.canHr) return { ok: false, message: "You cannot issue letters." };
    if (!(await employeeExists(tx, input.employeeId)))
      return { ok: false, message: "Staff not found." };
    const id = newId();
    await tx.insert(staffLetters).values({
      id,
      employeeId: input.employeeId,
      kind: input.kind,
      day: input.day,
      startDay: input.startDay,
      body: input.body,
      createdBy: actor.employeeId,
    });
    await audit(tx, actor.employeeId, "letter.issue", "staff_letter", id, {
      employeeId: input.employeeId,
      kind: input.kind,
    });
    return { ok: true, id };
  });
}

/** Records an exit interview. HR only. Append-only; rating 1 to 5. */
export async function recordExitInterview(
  input: {
    employeeId: string;
    day: string;
    reasons: string[];
    strongest: string;
    improve: string;
    supervisor: string;
    rating: number;
  },
  identity: StaffIdentity,
): Promise<HrResult> {
  const problem = ratingProblem(input.rating);
  if (problem) return { ok: false, message: problem };
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor?.canHr) return { ok: false, message: "You cannot record exit interviews." };
    if (!(await employeeExists(tx, input.employeeId)))
      return { ok: false, message: "Staff not found." };
    const id = newId();
    await tx.insert(exitInterviews).values({
      id,
      employeeId: input.employeeId,
      day: input.day,
      reasons: input.reasons,
      strongest: input.strongest,
      improve: input.improve,
      supervisor: input.supervisor,
      rating: input.rating,
      recordedBy: actor.employeeId,
    });
    await audit(tx, actor.employeeId, "exit.record", "exit_interview", id, {
      employeeId: input.employeeId,
      rating: input.rating,
    });
    return { ok: true, id };
  });
}
