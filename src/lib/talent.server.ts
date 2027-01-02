// HR talent on the server: staff evaluations with maker-checker, student feedback, recruitment
// requests, applicants and interview scoring, and the daily task list. Permission: module.hr, except
// that anyone may read and update a task given to them. Keys are Employee IDs. Rules live in
// talent-rules.ts. Nothing is deleted: a removed record is archived.
import { and, desc, eq, getTableColumns, inArray, isNull, sql } from "drizzle-orm";
import type { StaffIdentity } from "./auth.server";
import { dateOf, today } from "./dates";
import {
  employees,
  hrEvaluations,
  hrFeedback,
  hrTasks,
  recApplicants,
  recRequests,
} from "./db/schema";
import { getDb } from "./db/client.server";
import {
  allowed,
  guardedWrite,
  newId,
  refuse,
  type Tx,
  type WriteResult,
} from "./staff-write.server";
import {
  applicantProblem,
  applicantScore,
  canDecideEvaluation,
  CV_TYPES,
  decideProblem,
  evalApprovalOnSave,
  evalProblem,
  evalScore,
  FEEDBACK_TYPES,
  interviewSheetProblem,
  interviewStatusAfterEval,
  requestMoveProblem,
  requestProblem,
  scoreBand,
  taskProblem,
  uploadProblem,
  APPLICANT_STATUS,
  TASK_STATUS,
  type Applicant,
  type ApplicantEval,
  type ApplicantStatus,
  type EvalKind,
  type EvalLine,
  type Evaluation,
  type FileUpload,
  type MyTaskData,
  type RecRequest,
  type TalentData,
  type TalentStaff,
  type Task,
} from "./talent-rules";

export type TalentResult = WriteResult;
const PERM = "module.hr" as const;

const sameId = (a: string, b: string) => a.toUpperCase() === b.toUpperCase();

/** The staff member with this Employee ID, whatever its case, as the ID was issued. */
async function findStaff(tx: Tx, employeeId: string) {
  const [row] = await tx
    .select({ id: employees.employeeId, active: employees.loginActive })
    .from(employees)
    .where(sql`upper(${employees.employeeId}) = upper(${employeeId.trim()})`);
  return row ?? null;
}

// ---------- Evaluations ----------

export interface EvaluationInput {
  kind: string;
  targetId: string;
  month: string;
  shareDate: string;
  lines: { criterion: string; rating: string; comment?: string | undefined }[];
  comment?: string | undefined;
  idempotencyKey: string;
}

/** Submit one evaluation. The evaluator is the signed-in staff member, never a client field. */
export async function submitEvaluation(
  input: EvaluationInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  const problem = evalProblem({ ...input, byId: identity.employeeId });
  if (problem) return { ok: false, message: problem };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.evaluation",
    input,
    async (tx, actor) => {
      const target = await findStaff(tx, input.targetId);
      if (!target?.active) refuse("Employee not found or inactive");
      if (sameId(target.id, actor)) refuse("You cannot evaluate yourself");
      // One per kind, person, evaluator and month: locked before the check it protects.
      const once = `hr-eval:${input.kind}:${target.id.toUpperCase()}:${actor.toUpperCase()}:${input.month}`;
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${once}))`);
      const [dupe] = await tx
        .select({ id: hrEvaluations.id })
        .from(hrEvaluations)
        .where(
          and(
            eq(hrEvaluations.kind, input.kind),
            sql`upper(${hrEvaluations.targetId}) = upper(${target.id})`,
            sql`upper(${hrEvaluations.byId}) = upper(${actor})`,
            eq(hrEvaluations.month, input.month),
            isNull(hrEvaluations.archivedAt),
          ),
        );
      if (dupe) refuse("This person already evaluated that employee for the month");
      const lines = input.lines.map((l) => ({
        criterion: l.criterion,
        rating: l.rating,
        comment: (l.comment ?? "").trim(),
      })) as EvalLine[];
      const score = evalScore(lines);
      const approval = evalApprovalOnSave(input.kind as EvalKind);
      const id = newId("EV");
      await tx.insert(hrEvaluations).values({
        id,
        kind: input.kind,
        targetId: target.id,
        byId: actor,
        month: input.month,
        shareDate: input.shareDate || null,
        lines,
        comment: (input.comment ?? "").trim(),
        score,
        band: scoreBand(score),
        approval,
      });
      return {
        id,
        action: "talent.evaluation.submit",
        entity: "hr_evaluation",
        details: { kind: input.kind, targetId: target.id, month: input.month, score, approval },
      };
    },
  );
}

export interface DecisionInput {
  id: string;
  decision: "Approved" | "Rejected";
  idempotencyKey: string;
}

/** Principal Approval (Super Admin) of a pending admin evaluation; never by either party to it. */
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
    async (tx, actor, role) => {
      if (!canDecideEvaluation(role)) refuse("Only a Super Admin can approve evaluations");
      const [row] = await tx
        .select()
        .from(hrEvaluations)
        .where(and(eq(hrEvaluations.id, input.id), isNull(hrEvaluations.archivedAt)))
        .for("update");
      if (!row) refuse("Evaluation not found");
      const problem = decideProblem(row, actor, input.decision);
      if (problem) refuse(problem);
      await tx
        .update(hrEvaluations)
        .set({ approval: input.decision, decidedBy: actor, decidedAt: sql`now()` })
        .where(eq(hrEvaluations.id, input.id));
      return {
        id: input.id,
        action: "talent.evaluation.decide",
        entity: "hr_evaluation",
        details: { decision: input.decision, evaluatorId: row.byId, targetId: row.targetId },
      };
    },
  );
}

export interface ArchiveInput {
  id: string;
  idempotencyKey: string;
}

export async function archiveEvaluation(
  input: ArchiveInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.evaluation.archive",
    input,
    async (tx, actor) => {
      const [row] = await tx
        .select()
        .from(hrEvaluations)
        .where(and(eq(hrEvaluations.id, input.id), isNull(hrEvaluations.archivedAt)))
        .for("update");
      if (!row) refuse("Evaluation not found");
      if (sameId(row.targetId, actor)) refuse("You cannot delete an evaluation about yourself");
      await tx
        .update(hrEvaluations)
        .set({ archivedAt: sql`now()`, archivedBy: actor })
        .where(eq(hrEvaluations.id, input.id));
      return {
        id: input.id,
        action: "talent.evaluation.archive",
        entity: "hr_evaluation",
        details: { kind: row.kind, targetId: row.targetId, month: row.month },
      };
    },
  );
}

// ---------- Student feedback ----------

export interface FeedbackInput {
  term: string;
  department: string;
  className: string;
  section: string;
  teacherId: string;
  file: FileUpload;
  idempotencyKey: string;
}

export async function addFeedback(
  input: FeedbackInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  if (!input.term || !input.department.trim() || !input.className.trim() || !input.section)
    return { ok: false, message: "Choose term, department, class and teacher" };
  const problem = uploadProblem(input.file, FEEDBACK_TYPES);
  if (problem) return { ok: false, message: problem };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.feedback",
    input,
    async (tx, actor) => {
      const teacher = await findStaff(tx, input.teacherId);
      if (!teacher) refuse("Teacher not found");
      if (sameId(teacher.id, actor)) refuse("You cannot upload feedback about yourself");
      const id = newId("SF");
      await tx.insert(hrFeedback).values({
        id,
        term: input.term,
        department: input.department.trim(),
        className: input.className.trim(),
        section: input.section,
        teacherId: teacher.id,
        fileName: input.file.name.slice(0, 120),
        fileType: input.file.type,
        fileSize: input.file.size,
        fileData: input.file.data,
        createdBy: actor,
      });
      return {
        id,
        action: "talent.feedback.add",
        entity: "hr_feedback",
        details: { teacherId: teacher.id, term: input.term },
      };
    },
  );
}

export async function archiveFeedback(
  input: ArchiveInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.feedback.archive",
    input,
    async (tx, actor) => {
      const [row] = await tx
        .select({ teacherId: hrFeedback.teacherId })
        .from(hrFeedback)
        .where(and(eq(hrFeedback.id, input.id), isNull(hrFeedback.archivedAt)))
        .for("update");
      if (!row) refuse("Feedback not found");
      if (sameId(row.teacherId, actor)) refuse("You cannot delete feedback about yourself");
      await tx
        .update(hrFeedback)
        .set({ archivedAt: sql`now()`, archivedBy: actor })
        .where(eq(hrFeedback.id, input.id));
      return {
        id: input.id,
        action: "talent.feedback.archive",
        entity: "hr_feedback",
        details: { teacherId: row.teacherId },
      };
    },
  );
}

// ---------- Recruitment ----------

export interface RequestInput {
  requester: string;
  designation: string;
  department: string;
  type: string;
  count: number;
  deadline: string;
  idempotencyKey: string;
}

export async function createRecRequest(
  input: RequestInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  const problem = requestProblem(input, today());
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
        requester: input.requester.trim(),
        designation: input.designation.trim(),
        department: input.department.trim(),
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

export interface RequestDecisionInput {
  id: string;
  status: "Approved" | "Rejected" | "Filled";
  idempotencyKey: string;
}

export async function setRequestStatus(
  input: RequestDecisionInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.request.status",
    input,
    async (tx, actor, role) => {
      const [row] = await tx
        .select()
        .from(recRequests)
        .where(eq(recRequests.id, input.id))
        .for("update");
      if (!row) refuse("Request not found");
      const problem = requestMoveProblem(row, input.status, { id: actor, role });
      if (problem) refuse(problem);
      // Marking filled keeps who approved; only a decision records the decider.
      await tx
        .update(recRequests)
        .set({
          status: input.status,
          ...(input.status === "Filled" ? {} : { decidedBy: actor, decidedAt: sql`now()` }),
        })
        .where(eq(recRequests.id, input.id));
      return {
        id: input.id,
        action: "talent.request.status",
        entity: "rec_request",
        details: { from: row.status, to: input.status, requestedBy: row.requestedBy },
      };
    },
  );
}

export interface ApplicantInput {
  name: string;
  applyFor: string;
  type: string;
  department: string;
  date: string;
  careOf: string;
  cv?: FileUpload | undefined;
  idempotencyKey: string;
}

export async function addApplicant(
  input: ApplicantInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  const problem = applicantProblem(input) ?? (input.cv ? uploadProblem(input.cv, CV_TYPES) : null);
  if (problem) return { ok: false, message: problem };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.applicant",
    input,
    async (tx, actor) => {
      const id = newId("AP");
      await tx.insert(recApplicants).values({
        id,
        name: input.name.trim(),
        applyType: input.type,
        appliedFor: input.applyFor.trim(),
        department: input.department.trim(),
        careOf: input.careOf.trim(),
        receivedOn: input.date,
        createdBy: actor,
        ...(input.cv
          ? {
              fileName: input.cv.name.slice(0, 120),
              fileType: input.cv.type,
              fileSize: input.cv.size,
              fileData: input.cv.data,
            }
          : {}),
      });
      return {
        id,
        action: "talent.applicant.add",
        entity: "rec_applicant",
        details: { applyType: input.type },
      };
    },
  );
}

async function lockApplicant(tx: Tx, id: string) {
  const [row] = await tx
    .select({ id: recApplicants.id, status: recApplicants.status })
    .from(recApplicants)
    .where(and(eq(recApplicants.id, id), isNull(recApplicants.archivedAt)))
    .for("update");
  if (!row) refuse("Applicant not found");
  return row;
}

export interface ApplicantPatchInput {
  id: string;
  status?: string | undefined;
  feedback?: string | undefined;
  evaluatorId?: string | undefined;
  idempotencyKey: string;
}

/** Status, feedback and evaluator from the applicant list; only the fields sent are changed. */
export async function updateApplicant(
  input: ApplicantPatchInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  if (input.status !== undefined && !(APPLICANT_STATUS as readonly string[]).includes(input.status))
    return { ok: false, message: "Choose a valid status" };
  if ((input.feedback?.length ?? 0) > 200)
    return { ok: false, message: "Feedback is too long (max 200)" };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.applicant.update",
    input,
    async (tx) => {
      const row = await lockApplicant(tx, input.id);
      let evaluatorId = input.evaluatorId?.trim();
      if (evaluatorId) {
        const staff = await findStaff(tx, evaluatorId);
        if (!staff) refuse("Choose a staff member from the list");
        evaluatorId = staff.id;
      }
      const patch = {
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.feedback !== undefined ? { feedback: input.feedback.trim() } : {}),
        ...(evaluatorId !== undefined ? { evaluatorId } : {}),
      };
      if (Object.keys(patch).length === 0) refuse("Nothing to change");
      await tx
        .update(recApplicants)
        .set({ ...patch, updatedAt: sql`now()` })
        .where(eq(recApplicants.id, input.id));
      return {
        id: input.id,
        action: "talent.applicant.update",
        entity: "rec_applicant",
        details: {
          fields: Object.keys(patch),
          ...(input.status !== undefined ? { from: row.status, to: input.status } : {}),
        },
      };
    },
  );
}

export async function archiveApplicant(
  input: ArchiveInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.applicant.archive",
    input,
    async (tx, actor) => {
      await lockApplicant(tx, input.id);
      await tx
        .update(recApplicants)
        .set({ archivedAt: sql`now()`, archivedBy: actor })
        .where(eq(recApplicants.id, input.id));
      return {
        id: input.id,
        action: "talent.applicant.archive",
        entity: "rec_applicant",
        details: {},
      };
    },
  );
}

export interface InterviewInput {
  applicantId: string;
  scores: Record<string, number>;
  recommendation: string;
  interviewDate: string;
  demoDate: string;
  expectedSalary: number;
  noticeDays: number;
  strengths: string;
  concerns: string;
  idempotencyKey: string;
}

/** Saves the score sheet. The signed-in staff member is recorded as the evaluator. */
export async function saveInterview(
  input: InterviewInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  const problem = interviewSheetProblem(input);
  if (problem) return { ok: false, message: problem };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.interview",
    input,
    async (tx, actor) => {
      const row = await lockApplicant(tx, input.applicantId);
      const status = interviewStatusAfterEval(row.status as ApplicantStatus);
      const evaluation: ApplicantEval = {
        interviewDate: input.interviewDate,
        demoDate: input.demoDate,
        expectedSalary: input.expectedSalary,
        noticeDays: input.noticeDays,
        strengths: input.strengths.slice(0, 500),
        concerns: input.concerns.slice(0, 500),
        byId: actor,
      };
      await tx
        .update(recApplicants)
        .set({
          interviewScores: input.scores,
          recommendation: input.recommendation,
          evaluation,
          evaluatorId: actor,
          status,
          updatedAt: sql`now()`,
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

// ---------- Daily task ----------

export interface TaskInput {
  assigneeId: string;
  date: string;
  due: string;
  task: string;
  remark: string;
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
      const assignee = await findStaff(tx, input.assigneeId);
      if (!assignee?.active) refuse("Assignee not found or inactive");
      const id = newId("TK");
      await tx.insert(hrTasks).values({
        id,
        assignedOn: input.date,
        due: input.due,
        task: input.task.trim(),
        remark: input.remark.trim(),
        priority: input.priority,
        assigneeId: assignee.id,
        createdBy: actor,
      });
      return {
        id,
        action: "talent.task.create",
        entity: "hr_task",
        details: { assigneeId: assignee.id, due: input.due },
      };
    },
  );
}

export interface TaskStatusInput {
  id: string;
  status: string;
  doneNote?: string | undefined;
  idempotencyKey: string;
}

/** The person the task was given to may move it; anyone else needs module.hr. */
export async function setTaskStatus(
  input: TaskStatusInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  if (!(TASK_STATUS as readonly string[]).includes(input.status))
    return { ok: false, message: "Choose a valid status" };
  const note = (input.doneNote ?? "").trim().slice(0, 200);
  return guardedWrite(
    identity,
    null,
    input.idempotencyKey,
    "talent.task.status",
    input,
    async (tx, actor) => {
      const [row] = await tx
        .select({ assigneeId: hrTasks.assigneeId })
        .from(hrTasks)
        .where(and(eq(hrTasks.id, input.id), isNull(hrTasks.archivedAt)))
        .for("update");
      // A task that is not yours and one that does not exist get the same answer without module.hr.
      if (!row || !sameId(row.assigneeId, actor)) {
        if (!(await allowed(identity, PERM, tx))) refuse("You can only update your own task");
        if (!row) refuse("Task not found");
      }
      await tx
        .update(hrTasks)
        .set({
          status: input.status,
          doneAt: input.status === "Done" ? sql`now()` : null,
          ...(note ? { doneNote: note } : {}),
          updatedAt: sql`now()`,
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

export async function archiveTask(
  input: ArchiveInput,
  identity: StaffIdentity,
): Promise<TalentResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "talent.task.archive",
    input,
    async (tx, actor) => {
      const archived = await tx
        .update(hrTasks)
        .set({ archivedAt: sql`now()`, archivedBy: actor })
        .where(and(eq(hrTasks.id, input.id), isNull(hrTasks.archivedAt)))
        .returning({ assigneeId: hrTasks.assigneeId });
      if (!archived[0]) refuse("Task not found");
      return {
        id: input.id,
        action: "talent.task.archive",
        entity: "hr_task",
        details: { assigneeId: archived[0].assigneeId },
      };
    },
  );
}

// ---------- Reads ----------

async function readStaff(ids?: string[]): Promise<TalentStaff[]> {
  const rows = await getDb()
    .db.select({
      id: employees.employeeId,
      name: employees.name,
      role: employees.role,
      active: employees.loginActive,
      profile: employees.profile,
    })
    .from(employees)
    .where(ids ? inArray(employees.employeeId, ids) : undefined)
    .orderBy(employees.employeeId);
  return rows.map((r) => {
    const p = (r.profile ?? {}) as Partial<Record<string, unknown>>;
    const text = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : "");
    return {
      id: r.id,
      name: r.name,
      active: r.active,
      designation: text("designation"),
      department: text("department"),
      // A profile never saved on the server: the same default the browser directory uses.
      employeeType: text("employeeType") || (r.role === "teacher" ? "Academic" : "Admin"),
    };
  });
}

const toTask = (r: typeof hrTasks.$inferSelect): Task => ({
  id: r.id,
  empId: r.assigneeId,
  assignedBy: r.createdBy,
  date: r.assignedOn,
  due: r.due,
  task: r.task,
  remark: r.remark,
  priority: r.priority as Task["priority"],
  status: r.status as Task["status"],
  doneNote: r.doneNote,
});

const fileOf = (r: {
  fileName: string | null;
  fileType: string | null;
  fileSize: number | null;
}) =>
  r.fileName ? { name: r.fileName, type: r.fileType ?? "", size: r.fileSize ?? 0 } : undefined;

/** Everything the HR talent pages show. Null without module.hr. Attached files are never listed. */
export async function loadTalent(identity: StaffIdentity): Promise<TalentData | null> {
  if (!(await allowed(identity, PERM))) return null;
  const { db } = getDb();
  const { fileData: _feedbackFile, ...feedbackColumns } = getTableColumns(hrFeedback);
  const { fileData: _cvFile, ...applicantColumns } = getTableColumns(recApplicants);
  void _feedbackFile;
  void _cvFile;
  const evaluations = await db
    .select()
    .from(hrEvaluations)
    .where(isNull(hrEvaluations.archivedAt))
    .orderBy(desc(hrEvaluations.createdAt));
  const feedback = await db
    .select(feedbackColumns)
    .from(hrFeedback)
    .where(isNull(hrFeedback.archivedAt))
    .orderBy(desc(hrFeedback.createdAt));
  const requests = await db.select().from(recRequests).orderBy(desc(recRequests.createdAt));
  const applicants = await db
    .select(applicantColumns)
    .from(recApplicants)
    .where(isNull(recApplicants.archivedAt))
    .orderBy(desc(recApplicants.createdAt));
  const tasks = await db
    .select()
    .from(hrTasks)
    .where(isNull(hrTasks.archivedAt))
    .orderBy(desc(hrTasks.createdAt));
  return {
    staff: await readStaff(),
    evaluations: evaluations.map((r): Evaluation => ({
      id: r.id,
      kind: r.kind as EvalKind,
      targetId: r.targetId,
      byId: r.byId,
      month: r.month,
      createdOn: dateOf(r.createdAt.toISOString()),
      shareDate: r.shareDate ?? "",
      lines: r.lines as EvalLine[],
      comment: r.comment,
      score: r.score,
      approval: r.approval as Evaluation["approval"],
      decidedBy: r.decidedBy ?? "",
    })),
    feedback: feedback.map((r) => ({
      id: r.id,
      term: r.term,
      department: r.department,
      className: r.className,
      section: r.section,
      teacherId: r.teacherId,
      file: fileOf(r) ?? { name: "", type: "", size: 0 },
      byId: r.createdBy,
      date: dateOf(r.createdAt.toISOString()),
    })),
    requests: requests.map((r): RecRequest => ({
      id: r.id,
      requester: r.requester,
      designation: r.designation,
      type: r.type,
      department: r.department,
      count: r.count,
      deadline: r.deadline,
      status: r.status as RecRequest["status"],
      requestedBy: r.requestedBy,
      createdOn: dateOf(r.createdAt.toISOString()),
    })),
    applicants: applicants.map((r): Applicant => ({
      id: r.id,
      name: r.name,
      applyFor: r.appliedFor,
      type: r.applyType,
      department: r.department,
      cv: fileOf(r),
      date: r.receivedOn ?? dateOf(r.createdAt.toISOString()),
      careOf: r.careOf,
      addedBy: r.createdBy,
      status: r.status as ApplicantStatus,
      feedback: r.feedback,
      evaluatorId: r.evaluatorId,
      scores: r.interviewScores as Record<string, number>,
      recommendation: r.recommendation ?? "",
      evaluation: (r.evaluation as ApplicantEval | null) ?? undefined,
    })),
    tasks: tasks.map(toTask),
  };
}

/** The signed-in person's own tasks. Any active login; nobody else's rows are read. */
export async function myTasks(identity: StaffIdentity): Promise<MyTaskData> {
  const rows = await getDb()
    .db.select()
    .from(hrTasks)
    .where(
      and(
        sql`upper(${hrTasks.assigneeId}) = upper(${identity.employeeId})`,
        isNull(hrTasks.archivedAt),
      ),
    )
    .orderBy(desc(hrTasks.createdAt));
  const ids = [...new Set([identity.employeeId, ...rows.map((r) => r.createdBy)])];
  return {
    // Only the names on these rows: no directory details beyond what the list shows.
    staff: (await readStaff(ids)).map((s) => ({ ...s, department: "", employeeType: "" })),
    tasks: rows.map(toTask),
  };
}

export interface StoredFile {
  name: string;
  type: string;
  data: string;
}

/** One attached file, under module.hr. Archived records give nothing. */
export async function talentFile(
  input: { list: "cv" | "feedback"; id: string },
  identity: StaffIdentity,
): Promise<StoredFile | null> {
  if (!(await allowed(identity, PERM))) return null;
  const table = input.list === "cv" ? recApplicants : hrFeedback;
  const [row] = await getDb()
    .db.select({ name: table.fileName, type: table.fileType, data: table.fileData })
    .from(table)
    .where(and(eq(table.id, input.id), isNull(table.archivedAt)));
  return row?.name && row.type && row.data
    ? { name: row.name, type: row.type, data: row.data }
    : null;
}
