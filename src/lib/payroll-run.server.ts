// Server-only: the salary sheet workflow (F30–F31). HR sends a month's sheet; only the Managing
// Director approves it (final) or returns it to HR with a reason. Every check runs here, on the
// database, inside a transaction that locks the month's row, so two clicks cannot both decide it.
// The salary maths is still computed in the browser (payroll-store.ts); the server stores the sheet
// as it was sent and refuses one that does not add up. Callers must already be signed in
// (see payroll-run.functions.ts).
import { eq, inArray, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, employees, payRuns } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { today, thisMonth } from "./dates";
import {
  decideProblem,
  rowsProblem,
  submitProblem,
  type RunActor,
  type RunStatus,
  type SubmittedRow,
} from "./payroll-run-rules";

export type PayRunResult = { ok: true } | { ok: false; message: string };
type Tx = Parameters<Parameters<ReturnType<typeof getDb>["db"]["transaction"]>[0]>[0];

/** The actor as the database knows them now: role and login state come from employees, not the browser. */
async function loadActor(tx: Tx, identity: StaffIdentity): Promise<RunActor | null> {
  const [row] = await tx
    .select({ role: employees.role, loginActive: employees.loginActive })
    .from(employees)
    .where(eq(employees.employeeId, identity.employeeId));
  if (!row) return null;
  return { employeeId: identity.employeeId, role: row.role, loginActive: row.loginActive };
}

const canManage = (role: string) => serverPermsOf(role).includes("module.hr");

/** HR sends the sheet for a month. The rows are stored as sent and locked until the MD decides. */
export async function submitPayRun(
  month: string,
  rows: SubmittedRow[],
  identity: StaffIdentity,
): Promise<PayRunResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return { ok: false, message: "Your account is not in the staff list" };
    // The month has no row before its first submission, so there is nothing to lock FOR UPDATE yet.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"pay_run:" + month}))`);
    const [run] = await tx.select().from(payRuns).where(eq(payRuns.month, month)).for("update");
    const problem =
      submitProblem(
        actor,
        canManage(actor.role),
        month,
        thisMonth(),
        (run?.status ?? null) as RunStatus | null,
      ) ?? rowsProblem(rows);
    if (problem) return { ok: false, message: problem };
    const ids = rows.map((r) => r.empId);
    const known = await tx
      .select({ id: employees.employeeId })
      .from(employees)
      .where(inArray(employees.employeeId, ids));
    if (known.length !== ids.length)
      return { ok: false, message: "A row has an Employee ID that is not in the staff list" };
    const on = today();
    await tx
      .insert(payRuns)
      .values({ month, status: "Waiting", rows, submittedBy: actor.employeeId, submittedOn: on })
      .onConflictDoUpdate({
        target: payRuns.month,
        set: { status: "Waiting", rows, submittedBy: actor.employeeId, submittedOn: on },
      });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "payroll.submitted",
      entity: "pay_runs",
      entityId: month,
      details: { rows: rows.length },
    });
    return { ok: true as const };
  });
}

/** The Managing Director approves (final) or returns the sheet to HR. Only one decision can land. */
export async function decidePayRun(
  month: string,
  decision: "Approve" | "Return",
  reason: string,
  identity: StaffIdentity,
): Promise<PayRunResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return { ok: false, message: "Your account is not in the staff list" };
    const [run] = await tx.select().from(payRuns).where(eq(payRuns.month, month)).for("update");
    const problem = decideProblem(
      actor,
      (run?.status ?? null) as RunStatus | null,
      run?.submittedBy ?? null,
      decision,
      reason,
    );
    if (problem || !run)
      return { ok: false, message: problem ?? "This salary sheet does not exist" };
    const on = today();
    if (decision === "Approve") {
      await tx
        .update(payRuns)
        .set({ status: "Approved", approvedBy: actor.employeeId, approvedOn: on })
        .where(eq(payRuns.month, month));
    } else {
      const returns = [
        ...((run.returns as { by: string; on: string; reason: string }[]) ?? []),
        { by: actor.employeeId, on, reason: reason.trim() },
      ];
      await tx.update(payRuns).set({ status: "Draft", returns }).where(eq(payRuns.month, month));
    }
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: decision === "Approve" ? "payroll.approved" : "payroll.returned",
      entity: "pay_runs",
      entityId: month,
      details: decision === "Return" ? { reason: reason.trim() } : {},
    });
    return { ok: true as const };
  });
}
