// HR talent on the server (Batch 5): staff evaluations with maker-checker, recruitment requests,
// applicants and interview scoring, and the daily task list. Permission: module.hr.
// Rules live in talent-rules.ts; this file only reads and writes inside a guarded transaction.
import { and, eq, sql } from "drizzle-orm";
import type { StaffIdentity } from "./auth.server";
import { hrEvaluations, hrTasks, recApplicants, recRequests } from "./db/schema";
import { getDb } from "./db/client.server";
import {
  activeEmployee,
  allowed,
  guardedWrite,
  newId,
  refuse,
  type WriteResult,
} from "./staff-write.server";
import {
  applicantScore,
  decideProblem,
  evalApprovalOnSave,
  evalProblem,
  evalScore,
  interviewProblem,
  interviewStatusAfterEval,
  requestProblem,
  scoreBand,
  taskProblem,
  type EvalKind,
  type Rating,
} from "./talent-rules";

export type TalentResult = WriteResult;
const PERM = "module.hr" as const;

export interface EvaluationInput {
  kind: string;
  targetId: string;
  month: string;
  lines: { criterion: string; rating: string }[];
  idempotencyKey: string;
}

/** Submit one evaluation. The evaluator is the signed-in staff member, never a client field. */
export async function submitEvaluation(
  input: EvaluationInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  const byId = identity.employeeId;
  const problem = evalProblem({ ...input, byId });
  if (problem) return { ok: false, message: problem };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.evaluation",
    input,
    async (tx, actor) => {
      if (!(await activeEmployee(tx, input.targetId))) refuse("Employee not found or inactive");
      const [dupe] = await tx
        .select({ id: hrEvaluations.id })
        .from(hrEvaluations)
        .where(
          and(
            eq(hrEvaluations.kind, input.kind),
            eq(hrEvaluations.targetId, input.targetId),
            eq(hrEvaluations.byId, actor),
            eq(hrEvaluations.month, input.month),
          ),
        );
      if (dupe) refuse("This person already evaluated that employee for the month");
      const score = evalScore(input.lines as { rating: Rating }[]);
      const band = scoreBand(score);
      const approval = evalApprovalOnSave(input.kind as EvalKind);
      const id = newId("EV");
      await tx.insert(hrEvaluations).values({
        id,
        kind: input.kind,
        targetId: input.targetId,
        byId: actor,
        month: input.month,
        lines: input.lines,
        score,
        band,
        approval,
      });
      return {
        id,
        action: "talent.evaluation.submit",
        entity: "hr_evaluation",
        details: {
          kind: input.kind,
          targetId: input.targetId,
          month: input.month,
          score,
          approval,
        },
      };
    },
  );
}

export interface DecisionInput {
  id: string;
  decision: "Approved" | "Rejected";
  idempotencyKey: string;
}

/** HR decides a pending admin evaluation. Decider cannot be the evaluator or the person evaluated. */
export async function decideEvaluation(
  input: DecisionInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.decision",
    input,
    async (tx, actor) => {
      const [row] = await tx.select().from(hrEvaluations).where(eq(hrEvaluations.id, input.id));
      if (!row) refuse("Evaluation not found");
      const problem = decideProblem(row, actor, input.decision);
      if (problem) refuse(problem);
      // Only a row still Pending can be decided: a concurrent decision is refused, not overwritten.
      const decided = await tx
        .update(hrEvaluations)
        .set({ approval: input.decision, decidedBy: actor, decidedAt: sql`now()` })
        .where(and(eq(hrEvaluations.id, input.id), eq(hrEvaluations.approval, "Pending")))
        .returning({ id: hrEvaluations.id });
      if (decided.length === 0) refuse("This evaluation was already decided");
      return {
        id: input.id,
        action: "talent.evaluation.decide",
        entity: "hr_evaluation",
        details: { decision: input.decision, evaluatorId: row.byId, targetId: row.targetId },
      };
    },
  );
}

export interface RequestInput {
  type: string;
  count: number;
  deadline: string;
  idempotencyKey: string;
}

export async function createRecRequest(
  input: RequestInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  const problem = requestProblem(input);
  if (problem) return { ok: false, message: problem };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.request",
    input,
    async (tx, actor) => {
      const id = newId("RR");
      await tx.insert(recRequests).values({
        id,
        type: input.type,
        count: input.count,
        deadline: input.deadline,
        requestedBy: actor,
      });
      return {
        id,
        action: "talent.request.create",
        entity: "rec_request",
        details: { type: input.type, count: input.count },
      };
    },
  );
}

export interface ApplicantInput {
  name: string;
  applyType: string;
  appliedFor: string;
  phone: string;
  idempotencyKey: string;
}

export async function addApplicant(
  input: ApplicantInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  const name = input.name.trim();
  if (!name || name.length > 120)
    return { ok: false, message: "Enter the applicant name (max 120)" };
  if (!["Teacher", "Staff", "Administration"].includes(input.applyType))
    return { ok: false, message: "Choose the post type" };
  if (!input.appliedFor.trim() || input.appliedFor.length > 120)
    return { ok: false, message: "Enter the post applied for (max 120)" };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.applicant",
    input,
    async (tx) => {
      const id = newId("AP");
      await tx.insert(recApplicants).values({
        id,
        name,
        applyType: input.applyType,
        appliedFor: input.appliedFor.trim(),
        phone: input.phone.trim(),
      });
      return {
        id,
        action: "talent.applicant.add",
        entity: "rec_applicant",
        details: { applyType: input.applyType },
      };
    },
  );
}

export interface InterviewInput {
  applicantId: string;
  scores: Record<string, number>;
  recommendation: string;
  idempotencyKey: string;
}

/** Saves interview scores. The first scoring moves Pending or Call for Interview to Interview Done. */
export async function saveInterview(
  input: InterviewInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  const problem = interviewProblem(input.scores);
  if (problem) return { ok: false, message: problem };
  if (input.recommendation && !["Recruit", "Hold", "Reject"].includes(input.recommendation))
    return { ok: false, message: "Choose a valid recommendation" };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.interview",
    input,
    async (tx) => {
      const [row] = await tx
        .select()
        .from(recApplicants)
        .where(eq(recApplicants.id, input.applicantId));
      if (!row) refuse("Applicant not found");
      const status = interviewStatusAfterEval(row.status as never);
      await tx
        .update(recApplicants)
        .set({
          interviewScores: input.scores,
          recommendation: input.recommendation || null,
          status,
        })
        .where(eq(recApplicants.id, input.applicantId));
      return {
        id: input.applicantId,
        action: "talent.interview.save",
        entity: "rec_applicant",
        details: { score: applicantScore(input.scores), status },
      };
    },
  );
}

export interface TaskInput {
  assigneeId: string;
  due: string;
  task: string;
  priority: string;
  idempotencyKey: string;
}

export async function createTask(input: TaskInput, identity: StaffIdentity): Promise<TalentResult> {
  const problem = taskProblem(input);
  if (problem) return { ok: false, message: problem };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.task",
    input,
    async (tx, actor) => {
      if (!(await activeEmployee(tx, input.assigneeId))) refuse("Assignee not found or inactive");
      const id = newId("TK");
      await tx.insert(hrTasks).values({
        id,
        due: input.due,
        task: input.task.trim(),
        priority: input.priority,
        assigneeId: input.assigneeId,
        createdBy: actor,
      });
      return {
        id,
        action: "talent.task.create",
        entity: "hr_task",
        details: { assigneeId: input.assigneeId, due: input.due },
      };
    },
  );
}

export interface TaskStatusInput {
  id: string;
  status: string;
  idempotencyKey: string;
}

export async function setTaskStatus(
  input: TaskStatusInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  if (!["To do", "In progress", "Done"].includes(input.status))
    return { ok: false, message: "Choose a valid status" };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.task.status",
    input,
    async (tx) => {
      const [row] = await tx.select().from(hrTasks).where(eq(hrTasks.id, input.id));
      if (!row) refuse("Task not found");
      await tx
        .update(hrTasks)
        .set({
          status: input.status,
          doneAt: input.status === "Done" ? sql`now()` : null,
        })
        .where(eq(hrTasks.id, input.id));
      return {
        id: input.id,
        action: "talent.task.status",
        entity: "hr_task",
        details: { status: input.status },
      };
    },
  );
}

/** Read: evaluations waiting for an HR decision. Requires module.hr, checked in the database. */
export async function pendingEvaluations(identity: StaffIdentity): Promise<
  | { ok: false; message: string }
  | {
      ok: true;
      rows: {
        id: string;
        kind: string;
        targetId: string;
        byId: string;
        month: string;
        score: number;
        band: string;
      }[];
    }
> {
  if (!(await allowed(identity, PERM)))
    return { ok: false, message: "You do not have access to this section" };
  const { db } = getDb();
  const rows = await db
    .select({
      id: hrEvaluations.id,
      kind: hrEvaluations.kind,
      targetId: hrEvaluations.targetId,
      byId: hrEvaluations.byId,
      month: hrEvaluations.month,
      score: hrEvaluations.score,
      band: hrEvaluations.band,
    })
    .from(hrEvaluations)
    .where(eq(hrEvaluations.approval, "Pending"));
  return { ok: true, rows };
}
