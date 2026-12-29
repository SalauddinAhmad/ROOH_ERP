// Server-only: departmental budgets. A budget is a plan, not money, so no ledger row is written; the
// approval rules are the same as the browser's and are checked here under a row lock. Callers must
// already be signed in (see finance-state.functions.ts).
import { eq } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, budgets } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { getLatestClosedMonth } from "./finance-controls.server";
import { isDateLocked } from "./finance-controls-rules";
import {
  budgetDecideProblem,
  budgetEditProblem,
  budgetLinesProblem,
  budgetSubmitProblem,
  type BudgetLineInput,
  type BudgetStatus,
} from "./finance-budget-rules";

export type BudgetResult = { ok: true; id?: string } | { ok: false; message: string };

export interface BudgetInput {
  id?: string | undefined;
  program: string;
  guests: number;
  campus: string;
  day: string;
  lines: BudgetLineInput[];
}

const PERIOD_CLOSED = "This accounting period is closed";
const NO_PERMISSION = "You do not have permission to enter money";

export async function saveBudget(
  input: BudgetInput,
  actor: StaffIdentity,
  newId: string,
): Promise<BudgetResult> {
  if (!serverPermsOf(actor.role).includes("finance.entry")) return fail(NO_PERMISSION);
  const linesProblem = budgetLinesProblem(input.lines);
  if (linesProblem) return fail(linesProblem);
  if (!input.program.trim()) return fail("Give the programme a name");
  if (!Number.isInteger(input.guests) || input.guests < 0) return fail("Guests must be 0 or more");
  if (isDateLocked(input.day, await getLatestClosedMonth())) return fail(PERIOD_CLOSED);

  const { db } = getDb();
  return db.transaction(async (tx) => {
    const id = input.id ?? newId;
    const [existing] = await tx
      .select({ status: budgets.status, byId: budgets.byId })
      .from(budgets)
      .where(eq(budgets.id, id))
      .for("update");
    const problem = budgetEditProblem(
      existing ? (existing.status as BudgetStatus) : null,
      existing?.byId ?? null,
      actor.employeeId,
    );
    if (problem) return { ok: false as const, message: problem };
    const row = {
      program: input.program.trim(),
      guests: input.guests,
      campus: input.campus.trim(),
      day: input.day,
      lines: input.lines.map((l) => ({ ...l, purpose: l.purpose.trim() })),
      updatedAt: new Date(),
    };
    if (existing) {
      await tx.update(budgets).set(row).where(eq(budgets.id, id));
    } else {
      await tx.insert(budgets).values({ ...row, id, status: "Draft", byId: actor.employeeId });
    }
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: existing ? "finance.budget_changed" : "finance.budget_created",
      entity: "budgets",
      entityId: id,
      details: { program: row.program },
    });
    return { ok: true as const, id };
  });
}

export async function submitBudget(id: string, actor: StaffIdentity): Promise<BudgetResult> {
  if (!serverPermsOf(actor.role).includes("finance.entry")) return fail(NO_PERMISSION);
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ status: budgets.status, byId: budgets.byId })
      .from(budgets)
      .where(eq(budgets.id, id))
      .for("update");
    if (!row) return { ok: false as const, message: "Budget not found" };
    const problem = budgetSubmitProblem(row.status as BudgetStatus, row.byId, actor.employeeId);
    if (problem) return { ok: false as const, message: problem };
    await tx
      .update(budgets)
      .set({ status: "Submitted", updatedAt: new Date() })
      .where(eq(budgets.id, id));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.budget_submitted",
      entity: "budgets",
      entityId: id,
      details: {},
    });
    return { ok: true as const };
  });
}

/** Maker-checker: the Chairman decides, and never on a budget of their own. */
export async function decideBudget(
  id: string,
  decision: "Approved" | "Rejected",
  actor: StaffIdentity,
): Promise<BudgetResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ status: budgets.status, byId: budgets.byId })
      .from(budgets)
      .where(eq(budgets.id, id))
      .for("update");
    if (!row) return { ok: false as const, message: "Budget not found" };
    const problem = budgetDecideProblem(
      row.status as BudgetStatus,
      row.byId,
      actor.employeeId,
      actor.role,
    );
    if (problem) return { ok: false as const, message: problem };
    await tx
      .update(budgets)
      .set({ status: decision, decidedBy: actor.employeeId, updatedAt: new Date() })
      .where(eq(budgets.id, id));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: `finance.budget_${decision.toLowerCase()}`,
      entity: "budgets",
      entityId: id,
      details: {},
    });
    return { ok: true as const };
  });
}

const fail = (message: string): BudgetResult => ({ ok: false, message });
