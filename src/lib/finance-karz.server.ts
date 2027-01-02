// Server-only: Karz-e-Hassana staff loans. A loan needs three approvals in order (HR, Manager, Super
// Admin), then one payout from an account, then repayments. Every step is an insert-only row, locked
// in a transaction, so a decision or payout cannot happen twice. Callers must already be signed in
// (see finance-karz.functions.ts).
import { and, asc, eq, notExists, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  auditLog,
  employees,
  financeLedger,
  karzApprovals,
  karzLoans,
  karzRepayments,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { getLatestClosedMonth } from "./finance-controls.server";
import { balanceOn } from "./finance-entries.server";
import {
  entryProblem,
  karzDisburseProblem,
  KARZ_STEP_LIST,
  type KarzStepName,
  karzRepayProblem,
  karzRequestProblem,
  karzSignerProblem,
  type LedgerAccount,
  round2,
} from "./finance-ledger-rules";
import { today } from "./dates";
import { REPLAY_MISMATCH } from "./idempotency-rules";

export type KarzResult = { ok: true } | { ok: false; message: string };
type Tx = Parameters<Parameters<ReturnType<typeof getDb>["db"]["transaction"]>[0]>[0];

export type KarzStatus = "Pending" | "Rejected" | "Approved" | "Running" | "Closed";

/** A loan's current state, read on the given connection or transaction. */
async function loadLoan(tx: Tx, loanId: string) {
  const [loan] = await tx.select().from(karzLoans).where(eq(karzLoans.id, loanId));
  if (!loan) return null;
  const decisions = await tx
    .select({ step: karzApprovals.step, decision: karzApprovals.decision })
    .from(karzApprovals)
    .where(eq(karzApprovals.loanId, loanId));
  const approved = new Set(decisions.filter((d) => d.decision === "Approved").map((d) => d.step));
  const rejected = decisions.some((d) => d.decision === "Rejected");
  const [sum] = await tx
    .select({ paid: sql<number>`coalesce(sum(${karzRepayments.amount}), 0)::float8` })
    .from(karzRepayments)
    .where(eq(karzRepayments.loanId, loanId));
  const paid = Number(sum?.paid ?? 0);
  const allApproved = KARZ_STEP_LIST.every((s) => approved.has(s));
  const paidOut = loan.disbursedOn !== null;
  const status: KarzStatus = rejected
    ? "Rejected"
    : !allApproved
      ? "Pending"
      : !paidOut
        ? "Approved"
        : paid >= Number(loan.amount)
          ? "Closed"
          : "Running";
  return { loan, approved, allApproved, paidOut, paid, status };
}

export async function requestKarz(
  input: {
    empId: string;
    designation: string;
    day: string;
    reason: string;
    amount: number;
    months: number;
    session: string;
  },
  actor: StaffIdentity,
  id: string,
): Promise<KarzResult> {
  const empId = input.empId.trim();
  // An employee may ask for their own loan; anyone entering for someone else needs finance.entry.
  const forSelf = empId === actor.employeeId;
  if (!forSelf && !serverPermsOf(actor.role).includes("finance.entry"))
    return { ok: false, message: "You can only request a Karz loan for yourself" };
  if (!empId) return { ok: false, message: "Choose an employee" };
  const dayProblem = entryProblem(
    { day: input.day, amount: input.amount },
    today(),
    await getLatestClosedMonth(),
  );
  if (dayProblem) return { ok: false, message: dayProblem };
  const { db } = getDb();
  return db.transaction(async (tx) => {
    // One request per employee at a time, so the open-loan check sees the one just saved.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"karz_request:" + empId}))`);
    const others = await tx
      .select({ id: karzLoans.id })
      .from(karzLoans)
      .where(eq(karzLoans.empId, empId));
    let hasOpen = false;
    for (const o of others) {
      const l = await loadLoan(tx, o.id);
      if (l && (l.status === "Pending" || l.status === "Approved" || l.status === "Running"))
        hasOpen = true;
    }
    const problem = karzRequestProblem(input, hasOpen);
    if (problem) return { ok: false as const, message: problem };
    await tx.insert(karzLoans).values({
      id,
      empId,
      designation: input.designation.trim(),
      day: input.day,
      reason: input.reason.trim(),
      amount: String(round2(input.amount)),
      months: input.months,
      monthly: String(Math.ceil(input.amount / input.months)),
      session: input.session.trim(),
      requestedBy: actor.employeeId,
    });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.karz_requested",
      entity: "karz_loans",
      entityId: id,
      details: { empId, amount: round2(input.amount), months: input.months },
    });
    return { ok: true as const };
  });
}

/** One request waiting for HR: only what is needed to decide it. No money balances or ledger rows. */
export interface KarzHrRow {
  id: string;
  empId: string;
  name: string;
  designation: string;
  date: string;
  reason: string;
  amount: number;
  months: number;
  monthly: number;
  session: string;
  /** False on HR's own loan, or one HR entered: another person must sign it. */
  canSign: boolean;
}

/** Requests with no decision yet. HR signs first, so any decision means HR's step is over. */
export async function loadKarzHrQueue(actor: StaffIdentity): Promise<KarzHrRow[]> {
  if (!serverPermsOf(actor.role).includes("finance.karz_hr")) return [];
  const { db } = getDb();
  const rows = await db
    .select({ loan: karzLoans, name: employees.name })
    .from(karzLoans)
    .innerJoin(employees, eq(employees.employeeId, karzLoans.empId))
    .where(
      notExists(
        db
          .select({ id: karzApprovals.id })
          .from(karzApprovals)
          .where(eq(karzApprovals.loanId, karzLoans.id)),
      ),
    )
    .orderBy(asc(karzLoans.day), asc(karzLoans.id));
  return rows.map(({ loan, name }) => ({
    id: loan.id,
    empId: loan.empId,
    name,
    designation: loan.designation,
    date: loan.day,
    reason: loan.reason,
    amount: Number(loan.amount),
    months: loan.months,
    monthly: Number(loan.monthly),
    session: loan.session,
    canSign: loan.empId !== actor.employeeId && loan.requestedBy !== actor.employeeId,
  }));
}

/** Record one approval or rejection for a loan step. The loan row is locked while it is decided. */
export async function signKarz(
  loanId: string,
  step: KarzStepName,
  decision: "Approved" | "Rejected",
  actor: StaffIdentity,
): Promise<KarzResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    await tx
      .select({ id: karzLoans.id })
      .from(karzLoans)
      .where(eq(karzLoans.id, loanId))
      .for("update");
    const state = await loadLoan(tx, loanId);
    if (!state) return { ok: false as const, message: "Not found" };
    const stepIndex = KARZ_STEP_LIST.indexOf(step);
    const problem = karzSignerProblem({
      step,
      role: actor.role,
      requesterId: state.loan.empId,
      actorId: actor.employeeId,
      enteredById: state.loan.requestedBy,
      alreadyDecided: await stepDecided(tx, loanId, step),
      earlierStepsApproved: KARZ_STEP_LIST.slice(0, stepIndex).every((s) => state.approved.has(s)),
      // Read under the loan lock above, so two signatures by one person cannot both pass.
      signedAnotherStep: await signedBy(tx, loanId, actor.employeeId),
    });
    if (problem) return { ok: false as const, message: problem };
    await tx.insert(karzApprovals).values({ loanId, step, decision, byId: actor.employeeId });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.karz_signed",
      entity: "karz_loans",
      entityId: loanId,
      details: { step, decision },
    });
    return { ok: true as const };
  });
}

async function signedBy(tx: Tx, loanId: string, employeeId: string): Promise<boolean> {
  const rows = await tx
    .select({ id: karzApprovals.id })
    .from(karzApprovals)
    .where(and(eq(karzApprovals.loanId, loanId), eq(karzApprovals.byId, employeeId)))
    .limit(1);
  return rows.length > 0;
}

async function stepDecided(tx: Tx, loanId: string, step: string): Promise<boolean> {
  const rows = await tx
    .select({ id: karzApprovals.id })
    .from(karzApprovals)
    .where(and(eq(karzApprovals.loanId, loanId), eq(karzApprovals.step, step)))
    .limit(1);
  return rows.length > 0;
}

/** Pay out an approved loan once. Only the Chairman (super_admin) pays out. Posts one ledger row. */
export async function disburseKarz(
  loanId: string,
  account: LedgerAccount,
  actor: StaffIdentity,
): Promise<KarzResult> {
  if (actor.role !== "super_admin")
    return { ok: false, message: "Only the Chairman can pay out a Karz loan" };
  const day = today();
  const { db } = getDb();
  return db.transaction(async (tx) => {
    await tx
      .select({ id: karzLoans.id })
      .from(karzLoans)
      .where(eq(karzLoans.id, loanId))
      .for("update");
    const state = await loadLoan(tx, loanId);
    if (!state) return { ok: false as const, message: "Not found" };
    const amount = Number(state.loan.amount);
    const balance = await balanceOn(tx, account);
    const problem = karzDisburseProblem(
      {
        allApproved: state.allApproved,
        alreadyPaid: state.paidOut,
        amount,
        account,
      },
      balance,
      day,
      await getLatestClosedMonth(tx),
    );
    if (problem) return { ok: false as const, message: problem };
    await tx.insert(financeLedger).values({
      day,
      account,
      head: "Karz-e-Hassana",
      direction: "out",
      amount: String(round2(amount)),
      sourceType: "karz",
      sourceId: loanId,
      postedBy: actor.employeeId,
      approvedBy: actor.employeeId,
    });
    await tx
      .update(karzLoans)
      .set({
        disbursedOn: day,
        disbursedFrom: account,
        disbursedBy: actor.employeeId,
        updatedAt: new Date(),
      })
      .where(eq(karzLoans.id, loanId));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.karz_disbursed",
      entity: "karz_loans",
      entityId: loanId,
      details: { account, amount: round2(amount) },
    });
    return { ok: true as const };
  });
}

/** Record a repayment received in Cash. Refuses more than what remains on the loan. */
export async function repayKarz(
  loanId: string,
  amount: number,
  actor: StaffIdentity,
  idempotencyKey?: string,
): Promise<KarzResult> {
  if (!serverPermsOf(actor.role).includes("finance.entry"))
    return { ok: false, message: "You do not have permission to enter money" };
  const day = today();
  const { db } = getDb();
  return db.transaction(async (tx) => {
    if (idempotencyKey) {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${"karz_repay:" + idempotencyKey}))`,
      );
      const [first] = await tx
        .select({
          loanId: karzRepayments.loanId,
          amount: karzRepayments.amount,
          byId: karzRepayments.byId,
        })
        .from(karzRepayments)
        .where(eq(karzRepayments.idempotencyKey, idempotencyKey))
        .limit(1);
      if (first) {
        // The day is not compared: a retry after midnight must still find the first repayment.
        const same =
          first.loanId === loanId &&
          Number(first.amount) === round2(amount) &&
          first.byId === actor.employeeId;
        return same ? { ok: true as const } : { ok: false as const, message: REPLAY_MISMATCH };
      }
    }
    await tx
      .select({ id: karzLoans.id })
      .from(karzLoans)
      .where(eq(karzLoans.id, loanId))
      .for("update");
    const state = await loadLoan(tx, loanId);
    if (!state) return { ok: false as const, message: "Not found" };
    const remaining = Number(state.loan.amount) - state.paid;
    const problem = karzRepayProblem(
      { amount, paidOut: state.paidOut, remaining },
      day,
      await getLatestClosedMonth(tx),
    );
    if (problem) return { ok: false as const, message: problem };
    await tx.insert(karzRepayments).values({
      loanId,
      day,
      amount: String(round2(amount)),
      idempotencyKey: idempotencyKey ?? null,
      byId: actor.employeeId,
    });
    await tx.insert(financeLedger).values({
      day,
      account: "Cash",
      head: "Karz return",
      direction: "in",
      amount: String(round2(amount)),
      sourceType: "karz_repay",
      sourceId: loanId,
      postedBy: actor.employeeId,
      approvedBy: actor.employeeId,
    });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "finance.karz_repaid",
      entity: "karz_loans",
      entityId: loanId,
      details: { amount: round2(amount) },
    });
    return { ok: true as const };
  });
}
