// Academic Calendar rules, shared by the screens and the school server: the entry check, how a Front
// Office event or weekly meeting appears on the calendar, and what a guardian may see.
import type { SchoolEvent } from "./front-rules";

export const CAL_KINDS = ["Holiday", "Exam", "Event", "Tour", "Meeting"] as const;
export type CalKind = (typeof CAL_KINDS)[number];
export interface CalEntry {
  id: string;
  kind: CalKind;
  title: string;
  from: string;
  to: string;
  audience: string;
  note: string;
  createdBy: string;
}
export interface CalItem extends CalEntry {
  source: "Calendar" | "Front Office" | "Weekly Meeting";
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Refusal for a calendar entry, or null. */
export function validate(e: Omit<CalEntry, "id" | "createdBy">): string | null {
  if (!CAL_KINDS.includes(e.kind)) return "Choose the type";
  if (!e.title.trim()) return "Enter the title";
  if (e.title.length > 120) return "Title is too long (max 120)";
  if (!DATE.test(e.from)) return "Choose the start date";
  if (!DATE.test(e.to)) return "Choose the end date";
  if (e.to < e.from) return "End date cannot be before start date";
  const days = (Date.parse(e.to) - Date.parse(e.from)) / 864e5;
  if (days > 120) return "An entry can span at most 120 days";
  if (e.note.length > 500) return "Note is too long (max 500)";
  return null;
}
/** A Front Office event as a calendar item. */
export const eventItem = (ev: Omit<SchoolEvent, "organizer" | "description">): CalItem => ({
  id: `FO-${ev.id}`,
  kind: ev.type === "Holiday" ? "Holiday" : ev.type === "Meeting" ? "Meeting" : "Event",
  title: ev.name,
  from: ev.date,
  to: ev.date,
  audience: ev.audience,
  note: [ev.start && `${ev.start}–${ev.end}`, ev.venue].filter(Boolean).join(" · "),
  createdBy: ev.createdBy,
  source: "Front Office",
});

export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const onDay = (items: CalItem[], day: string) =>
  items.filter((i) => i.from <= day && i.to >= day);

// ---- Who may see an entry in the guardian app ----
const STAFF_ONLY = /\b(staff|teachers?|employees?|admin|hr|management|department|coordinators?)\b/i;
const CLASS = "pg|nursery|kg|grade \\d{1,2}";
const CLASS_RANGE = new RegExp(
  `\\b(${CLASS}|\\d{1,2})\\s*(?:to|-|–)\\s*(${CLASS}|\\d{1,2})\\b`,
  "g",
);
const ANY_CLASS = new RegExp(`\\b(?:${CLASS})\\b`, "g");
const FAMILIES = /\b(all|everyone|school|students?|guardians?|parents?)\b/i;

/** One spelling for every way staff write classes: "Playgroup" → "pg", "Classes 1, 2 and 3" → "grade 1, grade 2 and grade 3". */
function plainClasses(text: string): string {
  let plain = text
    .toLowerCase()
    .replace(/\bearly years\b/g, "pg to kg")
    .replace(/\bplay ?group\b|\bplay\b(?=\s*(?:$|[,/&–-]|to\b|and\b))/g, "pg")
    .replace(/\b(?:grades?|class(?:es)?)\s*(?=\d)/g, "grade ");
  for (let before = ""; before !== plain;) {
    before = plain;
    plain = plain.replace(
      /(grade \d{1,2}\s*(?:,|\/|&|and\b)(?:\s*and\b)?\s*)(?=\d{1,2}\b)/g,
      "$1grade ",
    );
  }
  return plain;
}
/** Position of a class in the school, lowest first. -1 when the text is not a class. */
function classLevel(name: string): number {
  const early = ["pg", "nursery", "kg"].indexOf(name);
  if (early >= 0) return early;
  const grade = /^(?:grade )?(\d{1,2})$/.exec(name);
  return grade ? Number(grade[1]) + 2 : -1;
}

/**
 * Meetings and staff-only entries are hidden. A class or a range such as "Play to Grade 5" limits the
 * entry to those classes. Text that names neither a class nor the families stays hidden.
 */
export function forGuardian(item: Pick<CalItem, "kind" | "audience">, className: string): boolean {
  if (item.kind === "Meeting") return false;
  const audience = item.audience.trim();
  if (!audience) return true;
  if (STAFF_ONLY.test(audience) && !/(student|guardian|parent)/i.test(audience)) return false;
  const plain = plainClasses(audience);
  const mine = classLevel(plainClasses(className.trim()));
  const ranges = [...plain.matchAll(CLASS_RANGE)];
  const single = plain.replace(CLASS_RANGE, " ").match(ANY_CLASS) ?? [];
  if (!ranges.length && !single.length) return FAMILIES.test(audience);
  return (
    ranges.some((r) => mine >= classLevel(r[1]!) && mine <= classLevel(r[2]!)) ||
    single.some((name) => classLevel(name) === mine)
  );
}
