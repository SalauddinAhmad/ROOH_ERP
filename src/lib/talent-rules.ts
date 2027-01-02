// HR evaluation, recruitment and daily-task rules and record shapes, shared by the screens and the
// school server (talent.server.ts). The server is the only store; nothing here saves anything.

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

export const EVAL_FORMS: Record<
  EvalKind,
  { label: string; target: string; by: string; criteria: readonly string[] }
> = {
  "teacher-hod": {
    label: "Teacher by A/HoD",
    target: "Teacher",
    by: "A/HoD",
    criteria: [
      "Lesson planning & preparation",
      "Classroom management",
      "Subject knowledge",
      "Student progress & assessment",
      "Punctuality & discipline",
      "Teamwork & communication",
    ],
  },
  "teacher-coord": {
    label: "Teacher by AC/Co-Ordinator",
    target: "Teacher",
    by: "AC/Co-Ordinator",
    criteria: [
      "Follows school curriculum",
      "Diary, HW & CW updates",
      "Parent communication",
      "Use of teaching aids",
      "Professional conduct",
      "Duty & event participation",
    ],
  },
  "hod-teacher": {
    label: "A/HoD by Teacher",
    target: "A/HoD",
    by: "Teacher",
    criteria: [
      "Clear guidance",
      "Fair distribution of work",
      "Support when needed",
      "Feedback quality",
      "Respectful behaviour",
    ],
  },
  "coord-teacher": {
    label: "AC/Co-Ordinator by Teacher",
    target: "AC/Co-Ordinator",
    by: "Teacher",
    criteria: [
      "Planning & scheduling",
      "Accessibility",
      "Problem solving",
      "Fair decisions",
      "Respectful behaviour",
    ],
  },
  "admin-hr": {
    label: "Admin by HR",
    target: "Admin staff",
    by: "HR",
    criteria: [
      "Job knowledge",
      "Quality of work",
      "Attendance & punctuality",
      "Initiative",
      "Communication",
      "Integrity",
    ],
  },
};

/** Criteria per evaluation kind, in the order they are rated. */
export const EVAL_CRITERIA = Object.fromEntries(
  EVAL_KINDS.map((k) => [k, EVAL_FORMS[k].criteria]),
) as Record<EvalKind, readonly string[]>;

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

/** Score as % of the best possible (all Excellent). */
export function evalScore(lines: { rating: Rating }[]): number {
  if (!lines.length) return 0;
  const got = lines.reduce((a, l) => a + RATING_POINTS[l.rating], 0);
  return Math.round((got / (lines.length * 4)) * 100);
}

export const scoreBand = (p: number) =>
  p >= 85 ? "Excellent" : p >= 70 ? "Good" : p >= 50 ? "Fair" : "Poor";

/** Interview score as % of the best possible; each area is 0–5. Null when unscored. */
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

/** The first scoring moves an applicant who was waiting or called on to Interview Done. */
export const interviewStatusAfterEval = (current: ApplicantStatus): ApplicantStatus =>
  current === "Pending" || current === "Call for Interview" ? "Interview Done" : current;

/** Admin-by-HR evaluations wait for the Principal Approval, which only a Super Admin gives. */
export const canDecideEvaluation = (role: string) => role === "super_admin";

/** Recruitment requests are approved, rejected and marked filled by HR Admin or a Super Admin. */
export const canDecideRequests = (role: string) => role === "super_admin" || role === "hr_admin";

/** A request goes Pending to Approved or Rejected, and an approved one to Filled. */
export function requestMoveProblem(
  r: { status: string; requestedBy: string },
  next: string,
  actor: { id: string; role: string },
): string | null {
  if (!canDecideRequests(actor.role)) return "Only HR Admin or a Super Admin can decide requests";
  if (next === "Filled")
    return r.status === "Approved" ? null : "Only an approved request can be marked filled";
  if (next !== "Approved" && next !== "Rejected") return "Choose approve or reject";
  if (r.status !== "Pending") return "This request is already decided";
  if (actor.id.toUpperCase() === r.requestedBy.toUpperCase())
    return "You cannot decide your own request";
  return null;
}

export const MAX_REQUEST_COUNT = 50;

export function requestProblem(
  r: {
    requester: string;
    designation: string;
    department: string;
    type: string;
    count: number;
    deadline: string;
  },
  today: string,
): string | null {
  if (
    !r.requester.trim() ||
    !r.designation.trim() ||
    !r.department.trim() ||
    !(REC_TYPES as readonly string[]).includes(r.type)
  )
    return "Fill requester, designation, employee type and department";
  if (!Number.isInteger(r.count) || r.count < 1 || r.count > MAX_REQUEST_COUNT)
    return "Number of employees must be 1–50";
  if (!DATE.test(r.deadline)) return "Choose a valid deadline";
  if (r.deadline < today) return "Deadline cannot be in the past";
  return null;
}

export function applicantProblem(a: {
  name: string;
  applyFor: string;
  department: string;
  type: string;
  date: string;
}): string | null {
  if (
    !a.name.trim() ||
    !a.applyFor.trim() ||
    !a.department.trim() ||
    !(APPLY_TYPES as readonly string[]).includes(a.type)
  )
    return "Fill name, apply for, department and type";
  if (a.name.length > 120 || a.applyFor.length > 120) return "Name or post is too long (max 120)";
  if (!DATE.test(a.date)) return "Choose a valid date";
  return null;
}

/** A finished score sheet: every area scored 1–5, a recommendation, and no negative figures. */
export function interviewSheetProblem(e: {
  scores: Record<string, number>;
  recommendation: string;
  expectedSalary: number;
  noticeDays: number;
}): string | null {
  const range = interviewProblem(e.scores);
  if (range) return range;
  if (INTERVIEW_CRITERIA.some((c) => !e.scores[c])) return "Score every criterion (1–5)";
  if (!(RECOMMENDATIONS as readonly string[]).includes(e.recommendation))
    return "Choose a recommendation";
  const whole = (n: number) => Number.isInteger(n) && n >= 0;
  if (!whole(e.expectedSalary) || !whole(e.noticeDays))
    return "Salary and notice days cannot be negative";
  return null;
}

export function taskProblem(t: {
  date: string;
  due: string;
  task: string;
  remark: string;
  priority: string;
}): string | null {
  if (!DATE.test(t.date)) return "Choose a valid create date";
  if (!DATE.test(t.due)) return "Choose a valid due date";
  if (!t.task.trim()) return "Write the task";
  if (t.task.length > 200 || t.remark.length > 200) return "Task or remark is too long (max 200)";
  if (!(TASK_PRIORITY as readonly string[]).includes(t.priority)) return "Choose the priority";
  if (t.due < t.date) return "Due date cannot be before the create date";
  return null;
}

// ---------- Attached files ----------

export const FEEDBACK_TERMS = ["Mid Term", "Final Term"] as const;
export const FEEDBACK_SECTIONS = ["All Section", "A", "B", "C"] as const;
export const CV_TYPES = ["application/pdf"] as const;
export const FEEDBACK_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "text/csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;
export const MAX_FILE = 5 * 1024 * 1024;

export interface FileInfo {
  name: string;
  size: number;
  type: string;
}
export type FileUpload = FileInfo & { data: string };

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
/** The first bytes of each type, as base64. CSV is plain text and has none. */
const SIGNATURE: Record<string, RegExp> = {
  "application/pdf": /^JVBERi/,
  "image/jpeg": /^\/9j\//,
  "image/png": /^iVBORw0KGgo/,
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": /^UEsDB/,
};

/** Type and size, checked before the file is read in the browser. */
export function fileProblem(f: FileInfo, types: readonly string[]): string | null {
  const cv = types === CV_TYPES;
  if (!types.includes(f.type))
    return cv ? "CV must be a PDF under 5 MB" : "Only PDF, image, CSV or Excel files";
  if (f.size > MAX_FILE) return cv ? "CV must be a PDF under 5 MB" : "File is larger than 5 MB";
  if (f.size < 1 || !f.name.trim()) return "The file is empty";
  return null;
}

/** The uploaded file must arrive whole, be the size it says and the type it says. */
export function uploadProblem(f: FileUpload, types: readonly string[]): string | null {
  const meta = fileProblem(f, types);
  if (meta) return meta;
  if (f.data.length % 4 !== 0 || !BASE64.test(f.data)) return "The attachment is not a valid file";
  const padding = f.data.endsWith("==") ? 2 : f.data.endsWith("=") ? 1 : 0;
  if ((f.data.length * 3) / 4 - padding !== f.size)
    return "The attachment did not upload completely";
  if (SIGNATURE[f.type] && !SIGNATURE[f.type]?.test(f.data))
    return "The file does not match its type";
  return null;
}

// ---------- Record shapes the server returns ----------

export interface TalentStaff {
  id: string;
  name: string;
  designation: string;
  department: string;
  employeeType: string;
  active: boolean;
}
export interface EvalLine {
  criterion: string;
  rating: Rating;
  comment: string;
}
export interface Evaluation {
  id: string;
  kind: EvalKind;
  targetId: string;
  byId: string;
  month: string;
  createdOn: string;
  shareDate: string;
  lines: EvalLine[];
  comment: string;
  score: number;
  approval: Approval;
  decidedBy: string;
}
export interface StudentFeedback {
  id: string;
  term: string;
  department: string;
  className: string;
  section: string;
  teacherId: string;
  file: FileInfo;
  byId: string;
  date: string;
}
export interface RecRequest {
  id: string;
  requester: string;
  designation: string;
  type: string;
  department: string;
  count: number;
  deadline: string;
  status: (typeof REQUEST_STATUS)[number];
  requestedBy: string;
  createdOn: string;
}
export interface ApplicantEval {
  interviewDate: string;
  demoDate: string;
  expectedSalary: number;
  noticeDays: number;
  strengths: string;
  concerns: string;
  byId: string;
}
export interface Applicant {
  id: string;
  name: string;
  applyFor: string;
  type: string;
  department: string;
  cv?: FileInfo | undefined;
  date: string;
  careOf: string;
  addedBy: string;
  status: ApplicantStatus;
  feedback: string;
  evaluatorId: string;
  scores: Record<string, number>;
  recommendation: string;
  evaluation?: ApplicantEval | undefined;
}
export interface Task {
  id: string;
  empId: string;
  assignedBy: string;
  date: string;
  due: string;
  task: string;
  remark: string;
  priority: (typeof TASK_PRIORITY)[number];
  status: TaskStatus;
  doneNote: string;
}
export interface TalentData {
  staff: TalentStaff[];
  evaluations: Evaluation[];
  feedback: StudentFeedback[];
  requests: RecRequest[];
  applicants: Applicant[];
  tasks: Task[];
}
/** What one person sees of the daily task list: their own rows, and the names on them. */
export interface MyTaskData {
  staff: TalentStaff[];
  tasks: Task[];
}
