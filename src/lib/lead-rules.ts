// Pure admission-lead rules. Mirror of lead-store.ts rules.
// Dedupe is by normalised phone; the DB enforces it with a unique index on the normalised phone.

export const LEAD_SOURCES = [
  "Facebook Ads",
  "Instagram",
  "Website",
  "Google",
  "Walk-in",
  "Phone call",
  "Referral",
  "Event",
  "Other",
] as const;
export const STAGES = [
  "New",
  "Contacted",
  "Interested",
  "Visit scheduled",
  "Visited",
  "Applied",
  "Admitted",
  "Lost",
] as const;
export type Stage = (typeof STAGES)[number];
export const ACTIVITY = ["Call", "SMS", "WhatsApp", "Email", "Meeting / Visit", "Note"] as const;
export type Activity = (typeof ACTIVITY)[number];
export const OUTCOMES = [
  "Answered",
  "No answer",
  "Busy",
  "Call back later",
  "Interested",
  "Not interested",
  "Sent",
  "Done",
] as const;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Any BD mobile (+880 / 880 / 0, spaces, dashes) → 01XXXXXXXXX, or "" when invalid. Same as lead-store normPhone. */
export function normPhone(p: string): string {
  const d = p.replace(/[^\d]/g, "");
  const local = d.startsWith("880")
    ? `0${d.slice(3)}`
    : d.length === 10 && d.startsWith("1")
      ? `0${d}`
      : d;
  return /^01[3-9]\d{8}$/.test(local) ? local : "";
}

export interface LeadFields {
  source: string;
  campaign: string;
  guardian: string;
  phone: string;
  email: string;
  child: string;
  classWanted: string;
  area: string;
  nextFollowUp: string;
}

/** Field refusal for a lead, or null. Same checks as lead-store check(). */
export function leadProblem(x: LeadFields): string | null {
  if (!(LEAD_SOURCES as readonly string[]).includes(x.source)) return "Choose the lead source";
  if (!x.guardian.trim() || x.guardian.length > 80) return "Enter the guardian name (max 80)";
  if (!normPhone(x.phone)) return "Enter a valid Bangladesh mobile number";
  if (x.email && (!EMAIL.test(x.email) || x.email.length > 120)) return "Enter a valid email";
  if (x.nextFollowUp && !DATE.test(x.nextFollowUp)) return "Choose a valid follow-up date";
  for (const [k, v] of [
    ["campaign", x.campaign],
    ["child", x.child],
    ["class", x.classWanted],
    ["area", x.area],
  ] as const)
    if (v.length > 120) return `${k} is too long`;
  return null;
}

/** Activity refusal, or null. Same checks as lead-store log(). */
export function activityProblem(a: {
  kind: string;
  outcome: string;
  note: string;
  nextFollowUp: string;
}): string | null {
  if (!(ACTIVITY as readonly string[]).includes(a.kind)) return "Choose the activity type";
  if (a.outcome && !(OUTCOMES as readonly string[]).includes(a.outcome))
    return "Choose a valid outcome";
  if (a.kind === "Note" && !a.note.trim()) return "Write the note";
  if (a.nextFollowUp && !DATE.test(a.nextFollowUp)) return "Choose a valid follow-up date";
  return null;
}

/** Stage after an activity: the first real contact moves New → Contacted (notes do not). */
export const stageAfterActivity = (current: Stage, kind: Activity): Stage =>
  current === "New" && kind !== "Note" ? "Contacted" : current;

export interface MoveInput {
  current: Stage;
  target: string;
  lostReason: string;
  applicantId: string;
  studentId: string;
  /** Whether the Form No exists in admission applicant records. */
  applicantExists: boolean;
  /** Whether the Student ID exists in students. */
  studentExists: boolean;
}

/**
 * Stage move rules, same as lead-store move():
 * - Admitted is closed (no further move).
 * - Lost needs a reason.
 * - Applied needs a valid admission Form No.
 * - Admitted needs a valid Student ID.
 * Returns a refusal, or null. A move to the same stage is a no-op (null).
 */
export function moveProblem(m: MoveInput): string | null {
  if (!(STAGES as readonly string[]).includes(m.target)) return "Unknown stage";
  if (m.current === m.target) return null;
  if (m.current === "Admitted") return "An admitted lead is closed";
  if (m.target === "Lost" && !m.lostReason.trim()) return "Give the reason this lead was lost";
  if (m.target === "Applied" && (!m.applicantId.trim() || !m.applicantExists))
    return "Enter a valid admission Form No from Admissions";
  if (m.target === "Admitted" && (!m.studentId.trim() || !m.studentExists))
    return "Enter the Student ID given at admission";
  return null;
}

/** Imports and saves map a phone to exactly one lead. */
export const dedupeMessage = (existingId: string, guardian: string) =>
  `This number already belongs to lead ${existingId} (${guardian})`;

/** Summary stats, same as lead-store stats(). */
export function leadStats(
  list: { stage: string; nextFollowUp: string }[],
  today: string,
): { total: number; fresh: number; admitted: number; due: number; conversion: number } {
  const admitted = list.filter((l) => l.stage === "Admitted").length;
  const closed = admitted + list.filter((l) => l.stage === "Lost").length;
  return {
    total: list.length,
    fresh: list.filter((l) => l.stage === "New").length,
    admitted,
    due: list.filter(
      (l) =>
        l.nextFollowUp && l.nextFollowUp <= today && l.stage !== "Admitted" && l.stage !== "Lost",
    ).length,
    conversion: closed ? Math.round((admitted / list.length) * 100) : 0,
  };
}
