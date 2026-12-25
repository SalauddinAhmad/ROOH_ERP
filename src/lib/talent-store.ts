// HR Evaluation (360°), Recruitment and Daily Task from the old ERP.
// Demo store in localStorage, keyed by Employee ID. The school's server must apply the
// same scoring in `evalScore()` and the same status rules before sharing results.
import { useSyncExternalStore } from "react";

export const RATINGS = ["Excellent", "Good", "Fair", "Poor"] as const;
export type Rating = (typeof RATINGS)[number];
export const RATING_POINTS: Record<Rating, number> = { Excellent: 4, Good: 3, Fair: 2, Poor: 1 };
export type Approval = "Pending" | "Approved" | "Rejected";

export const EVAL_KINDS = {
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
} as const;
export type EvalKind = keyof typeof EVAL_KINDS;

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
  approval: Approval;
}
export interface FileInfo {
  name: string;
  size: number;
  type: string;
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
export interface RecRequest {
  id: string;
  requester: string;
  designation: string;
  type: (typeof REC_TYPES)[number];
  department: string;
  count: number;
  deadline: string;
  status: Approval | "Filled";
  createdOn: string;
}
export const INTERVIEW_CRITERIA = [
  "Subject / job knowledge",
  "Communication",
  "Teaching demo / practical",
  "Attitude & values",
  "Islamic etiquette",
  "Experience fit",
] as const;
export interface ApplicantEval {
  interviewDate: string;
  demoDate: string;
  scores: Record<string, number>;
  expectedSalary: number;
  noticeDays: number;
  recommendation: "Recruit" | "Hold" | "Reject";
  strengths: string;
  concerns: string;
  byId: string;
}
export interface Applicant {
  id: string;
  name: string;
  applyFor: string;
  type: (typeof APPLY_TYPES)[number];
  department: string;
  cv?: FileInfo | undefined;
  date: string;
  careOf: string;
  addedBy: string;
  status: ApplicantStatus;
  feedback: string;
  evaluatorId: string;
  evaluation?: ApplicantEval | undefined;
}

export const TASK_STATUS = ["To do", "In progress", "Done"] as const;
export type TaskStatus = (typeof TASK_STATUS)[number];
export interface Task {
  id: string;
  empId: string;
  assignedBy: string;
  date: string;
  due: string;
  task: string;
  remark: string;
  priority: "Normal" | "High";
  status: TaskStatus;
  doneNote: string;
  doneAt?: string | undefined;
}

interface State {
  evaluations: Evaluation[];
  feedback: StudentFeedback[];
  requests: RecRequest[];
  applicants: Applicant[];
  tasks: Task[];
  seq: number;
}

const KEY = "rooh-talent-store-v1";
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};

function seed(): State {
  const t = today(),
    m = t.slice(0, 7);
  return {
    seq: 100,
    evaluations: [
      {
        id: "EV-0001",
        kind: "teacher-hod",
        targetId: "EMP-001",
        byId: "EMP-000",
        month: m,
        createdOn: daysAgo(3),
        shareDate: daysAgo(-7),
        comment: "Strong classroom presence.",
        approval: "Approved",
        lines: EVAL_KINDS["teacher-hod"].criteria.map((c, i) => ({
          criterion: c,
          rating: (i % 3 === 0 ? "Excellent" : "Good") as Rating,
          comment: "",
        })),
      },
      {
        id: "EV-0002",
        kind: "admin-hr",
        targetId: "EMP-002",
        byId: "EMP-000",
        month: m,
        createdOn: daysAgo(1),
        shareDate: daysAgo(-10),
        comment: "",
        approval: "Pending",
        lines: EVAL_KINDS["admin-hr"].criteria.map((c) => ({
          criterion: c,
          rating: "Good" as Rating,
          comment: "",
        })),
      },
    ],
    feedback: [],
    requests: [
      {
        id: "RR-0001",
        requester: "Farzana Chowdhury",
        designation: "Lead Teacher",
        type: "Academic",
        department: "Academic Department",
        count: 2,
        deadline: daysAgo(-20),
        status: "Approved",
        createdOn: daysAgo(6),
      },
      {
        id: "RR-0002",
        requester: "HR Admin",
        designation: "HR Executive",
        type: "Support Staff",
        department: "School Administration",
        count: 1,
        deadline: daysAgo(-30),
        status: "Pending",
        createdOn: daysAgo(2),
      },
    ],
    applicants: [
      {
        id: "AP-0001",
        name: "Nusrat Jahan",
        applyFor: "English Teacher",
        type: "Teacher",
        department: "Academic Department",
        date: daysAgo(5),
        careOf: "Website",
        addedBy: "EMP-000",
        status: "Call for Interview",
        feedback: "Good CV, 3 yrs experience",
        evaluatorId: "EMP-001",
      },
      {
        id: "AP-0002",
        name: "Md. Rakibul Hasan",
        applyFor: "Office Assistant",
        type: "Staff",
        department: "School Administration",
        date: daysAgo(4),
        careOf: "Referral",
        addedBy: "EMP-000",
        status: "Pending",
        feedback: "",
        evaluatorId: "",
      },
    ],
    tasks: [
      {
        id: "TK-0001",
        empId: "EMP-001",
        assignedBy: "EMP-000",
        date: t,
        due: t,
        task: "Submit Grade 1 lesson plans for next week",
        remark: "",
        priority: "High",
        status: "In progress",
        doneNote: "",
      },
      {
        id: "TK-0002",
        empId: "EMP-001",
        assignedBy: "EMP-000",
        date: daysAgo(1),
        due: t,
        task: "Update classwork diary for KG",
        remark: "",
        priority: "Normal",
        status: "To do",
        doneNote: "",
      },
    ],
  };
}

let state: State | null = null;
let SERVER: State | null = null;
const listeners = new Set<() => void>();
function load(): State {
  if (state) return state;
  if (typeof window === "undefined") return (SERVER ??= seed());
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? { ...seed(), ...JSON.parse(raw) } : seed();
  } catch {
    state = seed();
  }
  return state!;
}
function set(fn: (s: State) => State) {
  state = fn(load());
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* keep in memory */
  }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export function useTalent<T>(select: (s: State) => T): T {
  return select(useSyncExternalStore(subscribe, load, () => (SERVER ??= seed())));
}
export const getTalent = () => load();

const nextId = (prefix: string) => {
  const n = load().seq + 1;
  set((s) => ({ ...s, seq: n }));
  return `${prefix}-${String(n).padStart(4, "0")}`;
};

/** Score as % of the best possible (all Excellent). */
export function evalScore(e: Pick<Evaluation, "lines">) {
  if (!e.lines.length) return 0;
  const got = e.lines.reduce((a, l) => a + RATING_POINTS[l.rating], 0);
  return Math.round((got / (e.lines.length * 4)) * 100);
}
export const scoreBand = (p: number) =>
  p >= 85 ? "Excellent" : p >= 70 ? "Good" : p >= 50 ? "Fair" : "Poor";
export function applicantScore(a: Applicant) {
  const v = Object.values(a.evaluation?.scores ?? {});
  return v.length ? Math.round((v.reduce((x, y) => x + y, 0) / (v.length * 5)) * 100) : null;
}

export const talent = {
  addEvaluation(e: Omit<Evaluation, "id" | "createdOn" | "approval">) {
    const dup = load().evaluations.find(
      (x) =>
        x.kind === e.kind && x.targetId === e.targetId && x.byId === e.byId && x.month === e.month,
    );
    if (dup)
      return {
        ok: false as const,
        error: "This person already evaluated that employee for the month",
      };
    const ev: Evaluation = {
      ...e,
      id: nextId("EV"),
      createdOn: today(),
      approval: e.kind === "admin-hr" ? "Pending" : "Approved",
    };
    set((s) => ({ ...s, evaluations: [ev, ...s.evaluations] }));
    return { ok: true as const };
  },
  setApproval: (id: string, approval: Approval) =>
    set((s) => ({
      ...s,
      evaluations: s.evaluations.map((e) => (e.id === id ? { ...e, approval } : e)),
    })),
  removeEvaluation: (id: string) =>
    set((s) => ({ ...s, evaluations: s.evaluations.filter((e) => e.id !== id) })),
  addFeedback: (f: Omit<StudentFeedback, "id" | "date">) =>
    set((s) => ({ ...s, feedback: [{ ...f, id: nextId("SF"), date: today() }, ...s.feedback] })),
  removeFeedback: (id: string) =>
    set((s) => ({ ...s, feedback: s.feedback.filter((f) => f.id !== id) })),

  addRequest: (r: Omit<RecRequest, "id" | "status" | "createdOn">) =>
    set((s) => ({
      ...s,
      requests: [{ ...r, id: nextId("RR"), status: "Pending", createdOn: today() }, ...s.requests],
    })),
  setRequest: (id: string, status: RecRequest["status"]) =>
    set((s) => ({ ...s, requests: s.requests.map((r) => (r.id === id ? { ...r, status } : r)) })),
  addApplicant: (a: Omit<Applicant, "id" | "status" | "feedback" | "evaluatorId">) =>
    set((s) => ({
      ...s,
      applicants: [
        { ...a, id: nextId("AP"), status: "Pending", feedback: "", evaluatorId: "" },
        ...s.applicants,
      ],
    })),
  updateApplicant: (id: string, patch: Partial<Applicant>) =>
    set((s) => ({
      ...s,
      applicants: s.applicants.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    })),
  removeApplicant: (id: string) =>
    set((s) => ({ ...s, applicants: s.applicants.filter((a) => a.id !== id) })),
  evaluateApplicant(id: string, ev: ApplicantEval) {
    set((s) => ({
      ...s,
      applicants: s.applicants.map((a) =>
        a.id === id
          ? {
              ...a,
              evaluation: ev,
              evaluatorId: ev.byId,
              status:
                a.status === "Pending" || a.status === "Call for Interview"
                  ? "Interview Done"
                  : a.status,
            }
          : a,
      ),
    }));
  },

  addTask: (t: Omit<Task, "id" | "status" | "doneNote">) =>
    set((s) => ({
      ...s,
      tasks: [{ ...t, id: nextId("TK"), status: "To do", doneNote: "" }, ...s.tasks],
    })),
  setTask: (id: string, status: TaskStatus, doneNote = "") =>
    set((s) => ({
      ...s,
      tasks: s.tasks.map((t) =>
        t.id === id
          ? {
              ...t,
              status,
              doneNote: doneNote || t.doneNote,
              doneAt: status === "Done" ? today() : undefined,
            }
          : t,
      ),
    })),
  removeTask: (id: string) => set((s) => ({ ...s, tasks: s.tasks.filter((t) => t.id !== id) })),
};
