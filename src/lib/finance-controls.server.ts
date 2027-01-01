// Server-only: the school's finance approval limit in the central database. Callers must already be
// signed in with the permission checked (see finance-controls.functions.ts). Every change adds one
// audit row with the old and new value, so the history can be read years later.
import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, closedPeriods, financeSettings } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import {
  approvalLimitProblem,
  approvalProblem,
  DEFAULT_APPROVAL_LIMIT,
  isDateLocked,
} from "./finance-controls-rules";

export type FinanceResult = { ok: true } | { ok: false; message: string };

/** The latest closed month (YYYY-MM), or null when no month is closed yet. */
export async function getLatestClosedMonth(
  conn?: ReturnType<typeof getDb>["db"],
): Promise<string | null> {
  const db = conn ?? getDb().db;
  const [row] = await db
    .select({ month: closedPeriods.month })
    .from(closedPeriods)
    .orderBy(desc(closedPeriods.month))
    .limit(1);
  return row ? row.month : null;
}

/**
 * Refuses a posting dated inside a closed month. Every money write that moves to the server must
 * call this first, so a closed period cannot change from the browser or a direct request.
 */
export async function postingDateProblem(date: string): Promise<string | null> {
  const latest = await getLatestClosedMonth();
  return isDateLocked(date, latest) ? "This period is already closed" : null;
}

type ApprovalConn = ReturnType<typeof getDb>["db"];

/** The limit the school has saved, or null when none is saved yet. */
export async function getSavedApprovalLimit(): Promise<number | null> {
  const [row] = await getDb()
    .db.select({ approvalLimit: financeSettings.approvalLimit })
    .from(financeSettings)
    .where(eq(financeSettings.id, 1))
    .limit(1);
  return row ? Number(row.approvalLimit) : null;
}

/** The current approval limit. Falls back to the default until the school sets one. */
export async function getApprovalLimit(conn?: ApprovalConn): Promise<number> {
  // A caller inside a transaction passes its tx, so the read does not need a second connection.
  const db = conn ?? getDb().db;
  const [row] = await db
    .select({ approvalLimit: financeSettings.approvalLimit })
    .from(financeSettings)
    .where(eq(financeSettings.id, 1))
    .limit(1);
  return row ? Number(row.approvalLimit) : DEFAULT_APPROVAL_LIMIT;
}

/**
 * Whether `actor` may approve `amount` under the server's limit. Used by every approval that moves
 * to the server; it never trusts the browser's copy of the limit.
 */
export async function checkApproval(
  actor: StaffIdentity,
  amount: number,
  conn?: ApprovalConn,
): Promise<string | null> {
  const limit = await getApprovalLimit(conn);
  return approvalProblem({ role: actor.role, perms: serverPermsOf(actor.role) }, amount, limit);
}

/** Only Super Admin sets the limit (the Chairman's role). Writes the new value and one audit row. */
export async function setApprovalLimit(
  input: unknown,
  actor: StaffIdentity,
): Promise<FinanceResult> {
  if (actor.role !== "super_admin")
    return { ok: false, message: "Only the Chairman can change the approval limit" };
  const problem = approvalLimitProblem(input);
  if (problem) return { ok: false, message: problem };
  const next = input as number;

  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select({ approvalLimit: financeSettings.approvalLimit })
      .from(financeSettings)
      .where(eq(financeSettings.id, 1))
      .for("update")
      .limit(1);
    // With no row yet, even the starting figure must be written: some checks require the row.
    const previous = current ? Number(current.approvalLimit) : null;
    if (previous === next) return { ok: true as const };

    await tx
      .insert(financeSettings)
      .values({ id: 1, approvalLimit: String(next), updatedBy: actor.employeeId })
      .onConflictDoUpdate({
        target: financeSettings.id,
        set: {
          approvalLimit: String(next),
          updatedBy: actor.employeeId,
          updatedAt: sql`now()`,
        },
      });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.approval_limit_set",
      entity: "finance_settings",
      entityId: "1",
      details: { from: previous, to: next },
    });
    return { ok: true as const };
  });
}
