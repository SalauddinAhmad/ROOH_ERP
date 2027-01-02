// Server-only: departmental budgets. A budget is a plan, not money, so no ledger row is written; the
// approval rules are the same as the browser's and are checked here under a row lock. Callers must
// already be signed in (see finance-state.functions.ts).
import { eq, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, budgets } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { getLatestClosedMonth } from "./finance-controls.server";
import { isDateLocked } from "./finance-controls-rules";
import { REPLAY_MISMATCH } from "./idempotency-rules";
import {
  budgetDecideProblem,
  budgetEditProblem,
  budgetLinesProblem,
  budgetSubmitProblem,
  type BudgetLineInput,
  type BudgetStatus,
} from "./finance-budget-rules";

export type BudgetResult =
  /** `status` is set when a repeated request found the budget it had already created. */
  { ok: true; id?: string; status?: BudgetStatus } | { ok: false; message: string };

export interface BudgetInput {
  id?: string | undefined;
  program: string;
  guests: number;
  campus: string;
  day: string;
  lines: BudgetLineInput[];
  /** One per new budget on the screen, so a double click or a retry creates it once. */
  idempotencyKey?: string | undefined;
}

const sameLines = (lines: BudgetLineInput[]) =>
  JSON.stringify(lines.map((l) => [l.purpose.trim(), l.unit, l.qty, l.details, l.remark]));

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
    const key = input.id ? undefined : input.idempotencyKey;
    if (key) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"budget_save:" + key}))`);
      const [first] = await tx.select().from(budgets).where(eq(budgets.idempotencyKey, key));
      if (first) {
        const same =
          first.byId === actor.employeeId &&
          first.program === input.program.trim() &&
          first.guests === input.guests &&
          first.campus === input.campus.trim() &&
          first.day === input.day &&
          sameLines(first.lines as BudgetLineInput[]) === sameLines(input.lines);
        return same
          ? { ok: true as const, id: first.id, status: first.status as BudgetStatus }
          : { ok: false as const, message: REPLAY_MISMATCH };
      }
    }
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
      await tx.insert(budgets).values({
        ...row,
        id,
        status: "Draft",
        byId: actor.employeeId,
        idempotencyKey: key ?? null,
      });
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
