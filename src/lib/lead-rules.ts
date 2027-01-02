// Pure admission-lead rules and record shapes, shared by the server and the screens.
// Dedupe is by normalised phone; the DB enforces it with a unique index on the normalised phone.
import { parseCsv } from "./csv";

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
/** Timeline rows the system writes itself; staff can only log an ACTIVITY. */
export type TimelineKind = Activity | "Stage" | "Import" | "Created";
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

/** Any BD mobile (+880 / 880 / 0, spaces, dashes) → 01XXXXXXXXX, or "" when invalid. */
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

/** Field refusal for a lead, or null. */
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

/** Activity refusal, or null. */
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
 * Stage move rules:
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

/** Summary figures for the lead screen and the dashboard. */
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

export interface LeadActivity {
  id: string;
  at: string;
  kind: TimelineKind;
  outcome: string;
  note: string;
  by: string;
}
export interface Lead {
  id: string;
  createdAt: string;
  source: (typeof LEAD_SOURCES)[number];
  campaign: string;
  guardian: string;
  phone: string;
  email: string;
  child: string;
  classWanted: string;
  area: string;
  stage: Stage;
  assignedTo: string;
  nextFollowUp: string;
  lostReason: string;
  applicantId: string;
  studentId: string;
  activities: LeadActivity[];
}
export interface LeadData {
  /** Archived leads are left out. Newest first. */
  leads: Lead[];
  /** Who a lead can be assigned to, and the names behind the timeline. */
  staff: { id: string; name: string }[];
}
/** What the student record shows about the enquiry a student came from. */
export interface StudentLead {
  id: string;
  source: string;
  campaign: string;
  createdAt: string;
  /** Logged calls, messages, meetings and notes; system rows are not counted. */
  contacts: number;
}

// ---------- CSV import ----------

/** Import limits, as the import card promises. */
export const IMPORT_MAX_ROWS = 2000;
export const IMPORT_MAX_CHARS = 2_000_000;

export interface ImportRow {
  guardian: string;
  phone: string;
  email: string;
  child: string;
  classWanted: string;
  area: string;
  campaign: string;
  /** The file's own created time, or "" when it has none we can read. */
  createdAt: string;
}

/** One imported cell: trimmed, cannot start a spreadsheet formula, at most 120 characters. */
const importCell = (value: string | undefined) =>
  (value ?? "")
    .trim()
    .replace(/^[=+\-@\s]+/, "")
    .slice(0, 120);

function importTime(value: string): string {
  const time = new Date(value);
  const year = time.getUTCFullYear();
  return year >= 2000 && year <= 2100 ? time.toISOString() : "";
}

/**
 * Reads a CSV file (Facebook Lead Ads export or any sheet). Rows without a usable name, mobile
 * number or email are counted as invalid; a number repeated inside the file is a duplicate.
 * `phone` in the result is already normalised.
 */
export function readLeadCsv(
  text: string,
): { error: string } | { rows: ImportRow[]; duplicates: number; invalid: number } {
  if (text.length > IMPORT_MAX_CHARS) return { error: "File is larger than 2 MB" };
  const table = parseCsv(text);
  if (table.length < 2) return { error: "No rows found in the file" };
  if (table.length > IMPORT_MAX_ROWS + 1) return { error: "Import at most 2,000 leads at a time" };
  const head = table[0]!.map((h) =>
    h
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_"),
  );
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const ix = {
    name: col("full_name", "name", "guardian", "guardian_name", "parent_name"),
    phone: col("phone_number", "phone", "mobile", "mobile_number", "contact"),
    email: col("email", "email_address"),
    child: col("child_name", "student_name", "child"),
    cls: col("class", "class_wanted", "grade", "which_class"),
    area: col("area", "city", "address", "location"),
    campaign: col("campaign_name", "campaign", "ad_name", "form_name"),
    created: col("created_time", "date", "created_at"),
  };
  if (ix.name < 0 || ix.phone < 0) return { error: "File needs a name column and a phone column" };
  const rows: ImportRow[] = [];
  const seen = new Set<string>();
  let duplicates = 0;
  let invalid = 0;
  for (const r of table.slice(1)) {
    if (r.every((c) => !c.trim())) continue;
    const get = (i: number) => importCell(r[i]);
    const guardian = get(ix.name);
    const phone = normPhone(get(ix.phone));
    const email = get(ix.email);
    if (!guardian || guardian.length > 80 || !phone || (email && !EMAIL.test(email))) {
      invalid++;
      continue;
    }
    if (seen.has(phone)) {
      duplicates++;
      continue;
    }
    seen.add(phone);
    rows.push({
      guardian,
      phone,
      email,
      child: get(ix.child),
      classWanted: get(ix.cls),
      area: get(ix.area),
      campaign: get(ix.campaign),
      createdAt: importTime(get(ix.created)),
    });
  }
  return { rows, duplicates, invalid };
}
