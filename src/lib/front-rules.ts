// Pure Front Office rules. Mirror of the validation in front-store.ts.
// Attachments are metadata only on the server (name, type, size): the file body is never stored here.
// SMS is never sent by this module: a notice with SMS requested is recorded as "Waiting for SMS service".

export const COMPLAINT_TYPES = [
  "Academic Issues",
  "Administrative Issues",
  "Infrastructure Issues",
  "Technical Issues",
  "Extracurricular Activities",
] as const;
export const COMPLAINT_STATUS = ["Open", "In progress", "Resolved"] as const;
export const NOTICE_FOR = ["Student", "Academic", "Admin"] as const;
export const EVENT_TYPES = [
  "Academic",
  "Cultural",
  "Sports",
  "Religious",
  "Meeting",
  "Holiday",
  "Other",
] as const;
export const POST_KINDS = ["dispatch", "receive"] as const;

export const FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export const MAX_FILE = 5 * 1024 * 1024;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;
export const MOBILE = /^(?:\+?880|0)1[3-9]\d{8}$/;

export interface FileMeta {
  name: string;
  size: number;
  type: string;
}

/** Refusal for an attachment's metadata, or null. */
export function fileProblem(f?: FileMeta): string | null {
  if (!f) return null;
  if (!(FILE_TYPES as readonly string[]).includes(f.type))
    return "Attachment must be JPG, PNG, WebP or PDF";
  if (!Number.isInteger(f.size) || f.size < 1 || f.size > MAX_FILE)
    return "Attachment must be 5 MB or less";
  if (!f.name.trim() || f.name.length > 200) return "Attachment name is required (max 200)";
  return null;
}

const need = (v: string, label: string, max = 120): string | null =>
  !v.trim() ? `Enter ${label}` : v.length > max ? `${label} is too long (max ${max})` : null;
const checkDate = (d: string, label = "date"): string | null =>
  DATE.test(d) ? null : `Choose the ${label}`;
export const normMobile = (m: string) => m.replace(/[\s-]/g, "");
const checkMobile = (m: string): string | null =>
  MOBILE.test(normMobile(m)) ? null : "Enter a valid Bangladesh mobile number";
const first = (...rs: (string | null)[]): string | null => rs.find((r) => r) ?? null;

export function complaintProblem(c: {
  date: string;
  type: string;
  by: string;
  mobile: string;
  details: string;
  status: string;
  resolution: string;
  file?: FileMeta | undefined;
}): string | null {
  return first(
    checkDate(c.date),
    (COMPLAINT_TYPES as readonly string[]).includes(c.type) ? null : "Choose the complaint type",
    need(c.by, "who complained", 80),
    checkMobile(c.mobile),
    need(c.details, "complaint details", 2000),
    fileProblem(c.file),
    (COMPLAINT_STATUS as readonly string[]).includes(c.status) ? null : "Choose the status",
    c.status === "Resolved" && !c.resolution.trim() ? "Write how it was resolved" : null,
    c.resolution.length > 1000 ? "Resolution is too long" : null,
  );
}

export function postProblem(p: {
  kind: string;
  date: string;
  from: string;
  to: string;
  ref: string;
  address: string;
  note: string;
  file?: FileMeta | undefined;
}): string | null {
  return first(
    (POST_KINDS as readonly string[]).includes(p.kind) ? null : "Choose dispatch or receive",
    checkDate(p.date),
    need(p.from, "post from", 100),
    need(p.to, "post to", 100),
    need(p.ref, "reference no", 60),
    p.address.length > 300 ? "Address is too long" : null,
    p.note.length > 1000 ? "Note is too long" : null,
    fileProblem(p.file),
  );
}

export function visitorProblem(v: {
  date: string;
  name: string;
  purpose: string;
  mobile: string;
  meet: string;
  inTime: string;
  outTime: string;
  today: string;
}): string | null {
  return first(
    checkDate(v.date),
    need(v.name, "visitor name", 80),
    need(v.purpose, "purpose", 160),
    checkMobile(v.mobile),
    v.meet.length > 80 ? "Meeting with is too long" : null,
    TIME.test(v.inTime) ? null : "Enter the in time",
    v.outTime && !TIME.test(v.outTime) ? "Enter a valid out time" : null,
    v.outTime && v.outTime <= v.inTime ? "Out time must be after in time" : null,
    v.date > v.today ? "Visit date cannot be in the future" : null,
  );
}

/** Check-out: only once, and only after the in time. Same rule as front-store checkOut. */
export function checkOutProblem(
  v: { inTime: string; outTime: string },
  time: string,
): string | null {
  if (v.outTime) return "Already checked out";
  if (!TIME.test(time) || time <= v.inTime) return "Out time must be after in time";
  return null;
}

export function noticeProblem(n: {
  for: string;
  name: string;
  description: string;
  from: string;
  to: string;
  file?: FileMeta | undefined;
}): string | null {
  return first(
    (NOTICE_FOR as readonly string[]).includes(n.for) ? null : "Choose who the event is for",
    need(n.name, "event name", 120),
    need(n.description, "description", 2000),
    checkDate(n.from, "start date"),
    checkDate(n.to, "end date"),
    n.to < n.from ? "End date cannot be before start date" : null,
    fileProblem(n.file),
  );
}

/** SMS status recorded on save. Never sends SMS from here. */
export const smsStatusFor = (sms: boolean): "Not requested" | "Waiting for SMS service" =>
  sms ? "Waiting for SMS service" : "Not requested";

export function eventProblem(e: {
  name: string;
  type: string;
  date: string;
  start: string;
  end: string;
  venue: string;
  organizer: string;
  audience: string;
  description: string;
}): string | null {
  return first(
    need(e.name, "event name", 120),
    (EVENT_TYPES as readonly string[]).includes(e.type) ? null : "Choose the event type",
    checkDate(e.date),
    TIME.test(e.start) ? null : "Enter the start time",
    TIME.test(e.end) ? null : "Enter the end time",
    e.end <= e.start ? "End time must be after start time" : null,
    need(e.venue, "venue", 100),
    e.organizer.length > 100 ? "Organizer is too long" : null,
    e.audience.length > 100 ? "Audience is too long" : null,
    e.description.length > 2000 ? "Description is too long" : null,
  );
}

/** Venue clash: same date and venue (case-insensitive), overlapping times. Same as front-store saveEvent. */
export function eventClashes(
  e: { date: string; venue: string; start: string; end: string },
  other: { date: string; venue: string; start: string; end: string },
): boolean {
  return (
    e.date === other.date &&
    e.venue.toLowerCase() === other.venue.toLowerCase() &&
    e.start < other.end &&
    other.start < e.end
  );
}
