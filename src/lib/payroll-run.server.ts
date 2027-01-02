// Server-only: the salary sheet workflow (F30–F31). HR sends a month's sheet; only the Managing
// Director approves it (final) or returns it to HR with a reason. The server computes the rows from
// its own records with payroll-store.ts, freezes them, and checks them again before approving. Every
// write holds the payroll lock, so nothing that changes pay can slip in between the check and the
// decision. Callers must already be signed in (see payroll-run.functions.ts).
import { eq } from "drizzle-orm";
import { employees, payRuns, salaryChanges } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { thisMonth, today } from "./dates";
import { lockPayroll } from "./hr-payroll.server";
import { loadPayrollState } from "./hr-state.server";
import { arrearsDueIn, isUpToDate, salarySheet } from "./payroll-store";
import { decideProblem, submitProblem, type RunActor, type RunStatus } from "./payroll-run-rules";
import { guardedWrite, refuse, type Tx, type WriteResult } from "./staff-write.server";

/** What the sender saw, so a sheet is never sent with figures nobody looked at. */
export interface SeenRow {
  empId: string;
  net: number;
}

const actorOf = async (tx: Tx, employeeId: string, role: string): Promise<RunActor> => {
  const [row] = await tx
    .select({ loginActive: employees.loginActive })
    .from(employees)
    .where(eq(employees.employeeId, employeeId));
  return { employeeId, role, loginActive: Boolean(row?.loginActive) };
};

const textOf = (rows: readonly SeenRow[]) =>
  rows
    .map((r) => `${r.empId}:${r.net}`)
    .sort()
    .join();

/** HR sends the sheet for a month. It is locked until the Managing Director decides. */
export function submitPayRun(
  input: { month: string; seen: SeenRow[]; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<WriteResult> {
  const { month } = input;
  return guardedWrite(
    identity,
    null,
    input.idempotencyKey,
    "payroll.submit",
    input,
    async (tx, by, role) => {
      await lockPayroll(tx);
      const [run] = await tx.select().from(payRuns).where(eq(payRuns.month, month));
      const problem = submitProblem(
        await actorOf(tx, by, role),
        serverPermsOf(role).includes("module.hr"),
        month,
        thisMonth(),
        (run?.status ?? null) as RunStatus | null,
      );
      if (problem) refuse(problem);
      const rows = salarySheet(month, await loadPayrollState(tx));
      if (!rows.length) refuse("The salary sheet has no rows");
      if (textOf(rows) !== textOf(input.seen))
        refuse("The salary sheet changed since this page was loaded. Check it again and send it");
      const values = { status: "Waiting", rows, submittedBy: by, submittedOn: today() };
      await tx
        .insert(payRuns)
        .values({ month, ...values })
        .onConflictDoUpdate({ target: payRuns.month, set: { ...values, updatedAt: new Date() } });
      return {
        id: month,
        action: "payroll.submitted",
        entity: "pay_runs",
        details: { rows: rows.length },
      };
    },
  );
}

/** The Managing Director approves (final) or returns the sheet to HR. Only one decision can land. */
export function decidePayRun(
  input: { month: string; decision: "Approve" | "Return"; reason: string; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<WriteResult> {
  const { month, decision } = input;
  const reason = input.reason.trim();
  return guardedWrite(
    identity,
    null,
    input.idempotencyKey,
    "payroll.decide",
    input,
    async (tx, by, role) => {
      await lockPayroll(tx);
      const [run] = await tx.select().from(payRuns).where(eq(payRuns.month, month)).for("update");
      const problem = decideProblem(
        await actorOf(tx, by, role),
        (run?.status ?? null) as RunStatus | null,
        run?.submittedBy ?? null,
        decision,
        reason,
      );
      if (problem || !run) refuse(problem ?? "This salary sheet does not exist");
      const on = today();
      if (decision === "Return") {
        const returns = [...(run.returns as unknown[]), { by, on, reason }];
        await tx
          .update(payRuns)
          .set({ status: "Draft", returns, updatedAt: new Date() })
          .where(eq(payRuns.month, month));
        return { id: month, action: "payroll.returned", entity: "pay_runs", details: { reason } };
      }
      const state = await loadPayrollState(tx);
      const sheet = state.runs[month]!;
      // A salary, a leave, a resignation or a rule may have changed since HR sent it.
      if (!isUpToDate(sheet, state))
        refuse(
          "Something on this sheet changed after it was sent. Return it, so HR can send it again",
        );
      // The arrears on the sheet count as paid from now on.
      const paid = new Set(
        sheet.rows.flatMap((r) => arrearsDueIn(r.empId, month, state)).map((change) => change.id),
      );
      for (const id of paid)
        await tx
          .update(salaryChanges)
          .set({ arrearsPaidIn: month, updatedAt: new Date() })
          .where(eq(salaryChanges.id, id));
      await tx
        .update(payRuns)
        .set({ status: "Approved", approvedBy: by, approvedOn: on, updatedAt: new Date() })
        .where(eq(payRuns.month, month));
      return {
        id: month,
        action: "payroll.approved",
        entity: "pay_runs",
        details: { arrearsPaid: [...paid] },
      };
    },
  );
}
