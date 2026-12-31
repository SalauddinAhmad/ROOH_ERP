// Pure rules for lesson plans, the diary and project groups. No database, no browser APIs, so the
// server and the tests use the same checks. The server repeats them before every write.
import { TERMS, WEEKS, type Term } from "./academic-rules";

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const blank = (s: string) => s.trim().length === 0;

export type LessonDecision = "Approved" | "Returned";

export interface LessonInput {
  term: Term;
  className: string;
  subject: string;
  week: string;
  chapter: string;
  topic: string;
  lesson: string;
  duration: string;
}

/** Checks the fields of a lesson plan before it is sent for approval. */
export function lessonProblem(i: LessonInput): string | null {
  if (!(TERMS as readonly string[]).includes(i.term)) return "Pick a valid term.";
  if (blank(i.className)) return "Pick a class.";
  if (blank(i.subject) || i.subject.length > 60) return "Pick a subject (up to 60 characters).";
  if (!(WEEKS as readonly string[]).includes(i.week)) return "Pick a valid week.";
  if (blank(i.chapter) || i.chapter.length > 120)
    return "Chapter is required (up to 120 characters).";
  if (blank(i.topic) || i.topic.length > 120) return "Topic is required (up to 120 characters).";
  if (blank(i.lesson) || i.lesson.length > 1500)
    return "Lesson is required (up to 1500 characters).";
  if (blank(i.duration) || i.duration.length > 30)
    return "Duration is required (up to 30 characters).";
  return null;
}

/**
 * Approve or return. Only a plan still Pending can be decided, and nobody decides a plan they sent
 * (maker ≠ checker, also enforced by a database check).
 */
export function lessonDecideProblem(args: {
  status: string;
  submittedBy: string | null;
  actorId: string;
  decision: string;
}): string | null {
  if (args.decision !== "Approved" && args.decision !== "Returned")
    return "Decision must be Approved or Returned.";
  if (args.status !== "Pending") return "This lesson plan is already decided.";
  if (args.submittedBy === args.actorId) return "You cannot decide a lesson plan you sent.";
  return null;
}

export interface DiaryInput {
  date: string;
  term: Term;
  className: string;
  section: string;
  /** Empty string = the whole class. */
  studentId: string;
  subject: string;
  homeworkId: string;
  classworkId: string;
  note: string;
}

/** Checks a diary note. Links to homework and class work are checked against the database by the server. */
export function diaryProblem(i: DiaryInput): string | null {
  if (!ISO_DAY.test(i.date)) return "Date must be YYYY-MM-DD.";
  if (!(TERMS as readonly string[]).includes(i.term)) return "Pick a valid term.";
  if (blank(i.className) || blank(i.section)) return "Pick a class and section.";
  if (blank(i.subject) || i.subject.length > 60) return "Pick a subject (up to 60 characters).";
  if (blank(i.note) || i.note.length > 800) return "Write the note (up to 800 characters).";
  if (i.studentId.length > 30) return "Student ID is too long.";
  if (i.homeworkId.length > 40 || i.classworkId.length > 40) return "Work reference is too long.";
  return null;
}

export interface GroupInput {
  className: string;
  section: string;
  name: string;
  subject: string;
  topic: string;
  members: string[];
}

export const GROUP_MIN = 2;
export const GROUP_MAX = 60;

/** Checks a project group: a name, a subject and between 2 and 60 different students. */
export function groupProblem(i: GroupInput): string | null {
  if (blank(i.className) || blank(i.section)) return "Pick a class and section.";
  if (blank(i.name) || i.name.length > 60) return "Group name is required (up to 60 characters).";
  if (blank(i.subject) || i.subject.length > 60) return "Pick a subject (up to 60 characters).";
  if (blank(i.topic) || i.topic.length > 160) return "Topic is required (up to 160 characters).";
  const ids = i.members.map((m) => m.trim());
  if (ids.some((m) => m === "")) return "A member has no Student ID.";
  if (new Set(ids).size !== ids.length) return "A student is listed twice in the group.";
  if (ids.length < GROUP_MIN) return `Pick at least ${GROUP_MIN} students.`;
  if (ids.length > GROUP_MAX) return `A group can have at most ${GROUP_MAX} students.`;
  return null;
}
