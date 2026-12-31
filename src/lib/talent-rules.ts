// Pure HR evaluation, recruitment and daily-task rules. Server-side mirror of talent-store.ts.
// Scoring formulas must stay identical to evalScore / scoreBand / applicantScore in talent-store.ts
// (tested for equivalence in talent-rules.test.ts).

export const RATINGS = ["Excellent", "Good", "Fair", "Poor"] as const;
export type Rating = (typeof RATINGS)[number];
export const RATING_POINTS: Record<Rating, number> = { Excellent: 4, Good: 3, Fair: 2, Poor: 1 };

export const APPROVALS = ["Pending", "Approved", "Rejected"] as const;
export type Approval = (typeof APPROVALS)[number];

export const EVAL_KINDS = [
  "teacher-hod",
  "teacher-coord",
  "hod-teacher",
  "coord-teacher",
  "admin-hr",
] as const;
export type EvalKind = (typeof EVAL_KINDS)[number];

/** Criteria per evaluation kind, as in talent-store.ts EVAL_KINDS. */
export const EVAL_CRITERIA: Record<EvalKind, readonly string[]> = {
  "teacher-hod": [
    "Lesson planning & preparation",
    "Classroom management",
    "Subject knowledge",
    "Student progress & assessment",
    "Punctuality & discipline",
    "Teamwork & communication",
  ],
  "teacher-coord": [
    "Follows school curriculum",
    "Diary, HW & CW updates",
    "Parent communication",
    "Use of teaching aids",
    "Professional conduct",
    "Duty & event participation",
  ],
  "hod-teacher": [
    "Clear guidance",
    "Fair distribution of work",
    "Support when needed",
    "Feedback quality",
    "Respectful behaviour",
  ],
  "coord-teacher": [
    "Planning & scheduling",
    "Accessibility",
    "Problem solving",
    "Fair decisions",
    "Respectful behaviour",
  ],
  "admin-hr": [
    "Job knowledge",
    "Quality of work",
    "Attendance & punctuality",
    "Initiative",
    "Communication",
    "Integrity",
  ],
};

export const INTERVIEW_CRITERIA = [
  "Subject / job knowledge",
  "Communication",
  "Teaching demo / practical",
  "Attitude & values",
  "Islamic etiquette",
  "Experience fit",
] as const;

export const REC_TYPES = ["Academic", "Admin", "Support Staff"] as const;
export const APPLY_TYPES = ["Teacher", "Staff", "Administration"] as const;
export const APPLICANT_STATUS = [
  "Pending",
  "Call for Interview",
  "Interview Done",
  "Recruited",
  "Not Recruited",
] as const;
export type ApplicantStatus = (typeof APPLICANT_STATUS)[number];
export const RECOMMENDATIONS = ["Recruit", "Hold", "Reject"] as const;
export const REQUEST_STATUS = ["Pending", "Approved", "Rejected", "Filled"] as const;
export const TASK_STATUS = ["To do", "In progress", "Done"] as const;
export type TaskStatus = (typeof TASK_STATUS)[number];
export const TASK_PRIORITY = ["Normal", "High"] as const;

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Score as % of the best possible (all Excellent). Same as talent-store.ts evalScore. */
export function evalScore(lines: { rating: Rating }[]): number {
  if (!lines.length) return 0;
  const got = lines.reduce((a, l) => a + RATING_POINTS[l.rating], 0);
  return Math.round((got / (lines.length * 4)) * 100);
}

/** Same as talent-store.ts scoreBand. */
export const scoreBand = (p: number) =>
  p >= 85 ? "Excellent" : p >= 70 ? "Good" : p >= 50 ? "Fair" : "Poor";

/** Same as talent-store.ts applicantScore; each interview score is 0–5. Null when unscored. */
export function applicantScore(scores: Record<string, number>): number | null {
  const v = Object.values(scores);
  return v.length ? Math.round((v.reduce((x, y) => x + y, 0) / (v.length * 5)) * 100) : null;
}

/** Evaluations of the admin kind need HR approval; the others are approved on save. */
export const evalApprovalOnSave = (kind: EvalKind): Approval =>
  kind === "admin-hr" ? "Pending" : "Approved";

/** Returns a refusal message, or null when the evaluation may be saved. */
export function evalProblem(e: {
  kind: string;
  targetId: string;
  byId: string;
  month: string;
  lines: { criterion: string; rating: string }[];
}): string | null {
  if (!(EVAL_KINDS as readonly string[]).includes(e.kind)) return "Choose the evaluation type";
  if (e.targetId.toUpperCase() === e.byId.toUpperCase()) return "You cannot evaluate yourself";
  if (!MONTH.test(e.month)) return "Choose the month (YYYY-MM)";
  const expected = EVAL_CRITERIA[e.kind as EvalKind];
  if (e.lines.length !== expected.length) return "Rate every criterion";
  for (let i = 0; i < expected.length; i++) {
    const line = e.lines[i]!;
    if (line.criterion !== expected[i]) return "Criteria do not match this evaluation type";
    if (!(RATINGS as readonly string[]).includes(line.rating))
      return "Choose a rating for every criterion";
  }
  return null;
}

/** A decision on a pending evaluation: maker ≠ checker, and only from Pending. */
export function decideProblem(
  e: { approval: string; byId: string; targetId: string },
  deciderId: string,
  decision: "Approved" | "Rejected",
): string | null {
  if (!(decision === "Approved" || decision === "Rejected")) return "Choose approve or reject";
  if (e.approval !== "Pending") return "This evaluation is already decided";
  if (deciderId.toUpperCase() === e.byId.toUpperCase())
    return "The evaluator cannot approve their own evaluation";
  if (deciderId.toUpperCase() === e.targetId.toUpperCase())
    return "A person cannot decide an evaluation about themselves";
  return null;
}

/** Applicant interview scoring: each criterion 0–5, known criteria only. */
export function interviewProblem(scores: Record<string, number>): string | null {
  for (const [k, v] of Object.entries(scores)) {
    if (!(INTERVIEW_CRITERIA as readonly string[]).includes(k))
      return "Unknown interview criterion";
    if (!Number.isInteger(v) || v < 0 || v > 5) return "Each interview score must be 0 to 5";
  }
  return null;
}

/** Same status move as talent-store.ts evaluateApplicant. */
export const interviewStatusAfterEval = (current: ApplicantStatus): ApplicantStatus =>
  current === "Pending" || current === "Call for Interview" ? "Interview Done" : current;

export function requestProblem(r: {
  count: number;
  deadline: string;
  type: string;
}): string | null {
  if (!(REC_TYPES as readonly string[]).includes(r.type)) return "Choose the request type";
  if (!Number.isInteger(r.count) || r.count < 1 || r.count > 100) return "Count must be 1 to 100";
  if (!DATE.test(r.deadline)) return "Choose a valid deadline";
  return null;
}

export function taskProblem(t: { due: string; task: string; priority: string }): string | null {
  if (!DATE.test(t.due)) return "Choose a valid due date";
  if (!t.task.trim()) return "Write the task";
  if (t.task.length > 300) return "Task is too long (max 300)";
  if (!(TASK_PRIORITY as readonly string[]).includes(t.priority)) return "Choose the priority";
  return null;
}

/** Done moves set doneAt (as talent-store setTask); other moves clear it. */
export function taskDoneAt(status: TaskStatus, today: string): string | null {
  return status === "Done" ? today : null;
}
