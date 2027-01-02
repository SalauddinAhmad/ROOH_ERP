// Browser side of HR Evaluation, Recruitment and Daily Task. The school server is the only source:
// what is shown is kept in memory for this page session, never in browser storage, and is null until
// the server answers. Every write goes to the server first, and the screen then reloads what it holds.
import { sessionKeyStore, writeOnce } from "./canteen-write";
import { today } from "./dates";
import { createServerList } from "./server-list";
import {
  addApplicantFn,
  addFeedbackFn,
  archiveApplicantFn,
  archiveEvaluationFn,
  archiveFeedbackFn,
  archiveTaskFn,
  createRecRequestFn,
  createTaskFn,
  decideEvaluationFn,
  loadTalentFn,
  myTasksFn,
  saveInterviewFn,
  setRequestStatusFn,
  setTaskStatusFn,
  submitEvaluationFn,
  talentFileFn,
  updateApplicantFn,
} from "./talent.functions";
import {
  applicantProblem,
  CV_TYPES,
  FEEDBACK_TYPES,
  fileProblem,
  interviewSheetProblem,
  requestProblem,
  taskProblem,
  type EvalKind,
  type EvalLine,
  type MyTaskData,
  type TalentData,
  type TaskStatus,
} from "./talent-rules";
import type { TalentResult } from "./talent.server";

const hr = createServerList<TalentData>(() => loadTalentFn());
const mine = createServerList<MyTaskData>(() => myTasksFn());
export const useTalentData = hr.use;
export const refreshTalent = hr.refresh;
export const useMyTasks = mine.use;
export const refreshMyTasks = mine.refresh;
const keys = sessionKeyStore();

/** Null when the server saved it; otherwise the sentence to show. The screen reloads either way. */
async function send(
  details: unknown,
  call: (idempotencyKey: string) => Promise<TalentResult>,
  reload: () => Promise<unknown> = refreshTalent,
): Promise<string | null> {
  const out = await writeOnce(keys, details, call, () => crypto.randomUUID());
  await reload();
  return out.kind === "saved" ? null : out.message;
}

/** A chosen file as the server takes it, with a short stand-in so a resend is recognised. */
async function upload(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return {
    key: Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join(""),
    send: {
      name: file.name.slice(0, 120),
      type: file.type as "application/pdf",
      size: file.size,
      data: btoa(binary),
    },
  };
}

export interface EvaluationDraft {
  kind: EvalKind;
  targetId: string;
  month: string;
  shareDate: string;
  lines: EvalLine[];
  comment: string;
}
export interface FeedbackDraft {
  term: string;
  department: string;
  className: string;
  section: string;
  teacherId: string;
  file: File;
}
export interface RequestDraft {
  requester: string;
  designation: string;
  department: string;
  type: string;
  count: number;
  deadline: string;
}
export interface ApplicantDraft {
  name: string;
  applyFor: string;
  type: string;
  department: string;
  date: string;
  careOf: string;
  cv?: File | undefined;
}
export interface InterviewDraft {
  applicantId: string;
  scores: Record<string, number>;
  recommendation: string;
  interviewDate: string;
  demoDate: string;
  expectedSalary: number;
  noticeDays: number;
  strengths: string;
  concerns: string;
}
export interface TaskDraft {
  assigneeId: string;
  date: string;
  due: string;
  task: string;
  remark: string;
  priority: "Normal" | "High";
}

/** The forms hold selects as plain text; the server checks every value again. */
export const talent = {
  submitEvaluation(d: EvaluationDraft): Promise<string | null> {
    return send({ evaluation: d }, (idempotencyKey) =>
      submitEvaluationFn({ data: { ...d, idempotencyKey } }),
    );
  },
  decideEvaluation(id: string, decision: "Approved" | "Rejected"): Promise<string | null> {
    return send({ decide: id, decision }, (idempotencyKey) =>
      decideEvaluationFn({ data: { id, decision, idempotencyKey } }),
    );
  },
  removeEvaluation(id: string): Promise<string | null> {
    return send({ archiveEvaluation: id }, (idempotencyKey) =>
      archiveEvaluationFn({ data: { id, idempotencyKey } }),
    );
  },
  async addFeedback({ file, ...x }: FeedbackDraft): Promise<string | null> {
    const problem = fileProblem(file, FEEDBACK_TYPES);
    if (problem) return problem;
    const a = await upload(file);
    const input = { ...x, term: x.term as "Mid Term", section: x.section as "A" };
    return send({ feedback: input, file: a.key }, (idempotencyKey) =>
      addFeedbackFn({ data: { ...input, file: a.send, idempotencyKey } }),
    );
  },
  removeFeedback(id: string): Promise<string | null> {
    return send({ archiveFeedback: id }, (idempotencyKey) =>
      archiveFeedbackFn({ data: { id, idempotencyKey } }),
    );
  },
  async addRequest(d: RequestDraft): Promise<string | null> {
    const problem = requestProblem(d, today());
    if (problem) return problem;
    const input = { ...d, type: d.type as "Academic" };
    return send({ request: input }, (idempotencyKey) =>
      createRecRequestFn({ data: { ...input, idempotencyKey } }),
    );
  },
  setRequest(id: string, status: "Approved" | "Rejected" | "Filled"): Promise<string | null> {
    return send({ request: id, status }, (idempotencyKey) =>
      setRequestStatusFn({ data: { id, status, idempotencyKey } }),
    );
  },
  async addApplicant({ cv, ...x }: ApplicantDraft): Promise<string | null> {
    const problem = applicantProblem(x) ?? (cv ? fileProblem(cv, CV_TYPES) : null);
    if (problem) return problem;
    const a = cv ? await upload(cv) : null;
    const input = { ...x, type: x.type as "Teacher" };
    return send({ applicant: input, cv: a?.key }, (idempotencyKey) =>
      addApplicantFn({ data: { ...input, cv: a?.send, idempotencyKey } }),
    );
  },
  updateApplicant(
    id: string,
    patch: { status?: string; feedback?: string; evaluatorId?: string },
  ): Promise<string | null> {
    const input = { id, ...patch, status: patch.status as "Pending" | undefined };
    return send({ applicantPatch: input }, (idempotencyKey) =>
      updateApplicantFn({ data: { ...input, idempotencyKey } }),
    );
  },
  removeApplicant(id: string): Promise<string | null> {
    return send({ archiveApplicant: id }, (idempotencyKey) =>
      archiveApplicantFn({ data: { id, idempotencyKey } }),
    );
  },
  async saveInterview(d: InterviewDraft): Promise<string | null> {
    const problem = interviewSheetProblem(d);
    if (problem) return problem;
    const input = { ...d, recommendation: d.recommendation as "Hold" };
    return send({ interview: input }, (idempotencyKey) =>
      saveInterviewFn({ data: { ...input, idempotencyKey } }),
    );
  },
  async addTask(d: TaskDraft): Promise<string | null> {
    const problem = taskProblem(d);
    if (problem) return problem;
    return send({ task: d }, (idempotencyKey) => createTaskFn({ data: { ...d, idempotencyKey } }));
  },
  /** `own` is the Task View list, which every employee has; the other is the HR list. */
  setTask(id: string, status: TaskStatus, doneNote: string, own: boolean): Promise<string | null> {
    return send(
      { taskStatus: id, status, doneNote },
      (idempotencyKey) => setTaskStatusFn({ data: { id, status, doneNote, idempotencyKey } }),
      own ? refreshMyTasks : refreshTalent,
    );
  },
  removeTask(id: string): Promise<string | null> {
    return send({ archiveTask: id }, (idempotencyKey) =>
      archiveTaskFn({ data: { id, idempotencyKey } }),
    );
  },
  /** Downloads a stored attachment. Null when it started; otherwise the sentence to show. */
  async download(list: "cv" | "feedback", id: string): Promise<string | null> {
    try {
      const file = await talentFileFn({ data: { list, id } });
      // Only the allowed types become a link.
      if (!file || !(FEEDBACK_TYPES as readonly string[]).includes(file.type))
        return "The attachment could not be found";
      const link = document.createElement("a");
      link.href = `data:${file.type};base64,${file.data}`;
      link.download = file.name;
      link.click();
      return null;
    } catch {
      return "The school server did not respond.";
    }
  },
};
