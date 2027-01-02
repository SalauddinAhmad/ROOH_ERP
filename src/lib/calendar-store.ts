// Academic Calendar demo store (localStorage). Own entries (holidays, exams, events, tours, meetings)
// plus read-only entries pulled from Front Office events and Academics weekly meetings.
// The real server must apply the same validate() rules and serve one calendar to staff and guardians.
import { useMemo } from "react";
import { createBrowserStore } from "./browser-store";
import { archiveRow, type WithArchive } from "./archive";
import { useFront } from "./front-store";
import { useAcademics } from "./academic-setup-client";

export const CAL_KINDS = ["Holiday", "Exam", "Event", "Tour", "Meeting"] as const;
export type CalKind = (typeof CAL_KINDS)[number];
export const KIND_STYLE: Record<CalKind, { dot: string; soft: string }> = {
  Holiday: { dot: "bg-cal-holiday", soft: "bg-cal-holiday/12 text-cal-holiday" },
  Exam: { dot: "bg-cal-exam", soft: "bg-cal-exam/12 text-cal-exam" },
  Event: { dot: "bg-cal-event", soft: "bg-cal-event/12 text-cal-event" },
  Tour: { dot: "bg-cal-tour", soft: "bg-cal-tour/12 text-cal-tour" },
  Meeting: { dot: "bg-cal-meeting", soft: "bg-cal-meeting/12 text-cal-meeting" },
};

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

interface State extends WithArchive {
  entries: CalEntry[];
}
// Official ROOH Event Calendar 2026-2027 (school-supplied document), not demo data.
const seed = (): State => ({
  entries: [
    {
      id: "AC-01",
      kind: "Event",
      title: "Orientation",
      from: "2026-07-20",
      to: "2026-07-20",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-02",
      kind: "Event",
      title: "New Session Begins",
      from: "2026-07-21",
      to: "2026-07-21",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-03",
      kind: "Event",
      title: "Fruit Sharing",
      from: "2026-07-30",
      to: "2026-07-30",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-04",
      kind: "Holiday",
      title: "July Mass Uprising Day",
      from: "2026-08-05",
      to: "2026-08-05",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-05",
      kind: "Event",
      title: "Reading Day Celebration",
      from: "2026-08-25",
      to: "2026-08-25",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-06",
      kind: "Holiday",
      title: "Eid-E-Miladunnabi",
      from: "2026-08-26",
      to: "2026-08-26",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-07",
      kind: "Tour",
      title: "Field Trip (Play to Grade 5)",
      from: "2026-09-10",
      to: "2026-09-10",
      audience: "Play to Grade 5",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-08",
      kind: "Exam",
      title: "1st Quarter Assessment",
      from: "2026-09-19",
      to: "2026-09-24",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-09",
      kind: "Event",
      title: "Seminar on Prophet Mohammad (sm)",
      from: "2026-09-30",
      to: "2026-09-30",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-10",
      kind: "Exam",
      title: "1st Quarter Progress Report",
      from: "2026-10-10",
      to: "2026-10-10",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-11",
      kind: "Event",
      title: "Dental Camp",
      from: "2026-10-15",
      to: "2026-10-15",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-12",
      kind: "Holiday",
      title: "Durga Puja Holiday",
      from: "2026-10-20",
      to: "2026-10-21",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-13",
      kind: "Event",
      title: "English Olympiad",
      from: "2026-10-29",
      to: "2026-10-29",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-14",
      kind: "Event",
      title: "Speech Competition",
      from: "2026-11-12",
      to: "2026-11-12",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-15",
      kind: "Event",
      title: "Hifz Convocation with Sabak",
      from: "2026-11-28",
      to: "2026-11-28",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-16",
      kind: "Event",
      title: "Aazan & Quiz Competition",
      from: "2026-12-03",
      to: "2026-12-03",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-17",
      kind: "Exam",
      title: "Half Yearly Assessment",
      from: "2026-12-10",
      to: "2026-12-17",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-18",
      kind: "Holiday",
      title: "Victory Day",
      from: "2026-12-16",
      to: "2026-12-16",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-19",
      kind: "Holiday",
      title: "Winter Vacation",
      from: "2026-12-18",
      to: "2026-12-31",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-20",
      kind: "Event",
      title: "ROOH Office Reopen",
      from: "2027-01-02",
      to: "2027-01-02",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-21",
      kind: "Event",
      title: "Class Resume",
      from: "2027-01-03",
      to: "2027-01-03",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-22",
      kind: "Event",
      title: "Pitha Festival",
      from: "2027-01-14",
      to: "2027-01-14",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-23",
      kind: "Event",
      title: "Annual Sports",
      from: "2027-01-21",
      to: "2027-01-21",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-24",
      kind: "Tour",
      title: "Study Tour",
      from: "2027-02-04",
      to: "2027-02-04",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-25",
      kind: "Event",
      title: "Ramadan Seminar",
      from: "2027-02-18",
      to: "2027-02-18",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-26",
      kind: "Holiday",
      title: "International Mother Language Day",
      from: "2027-02-21",
      to: "2027-02-21",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-27",
      kind: "Event",
      title: "Bangla Olympiad",
      from: "2027-02-25",
      to: "2027-02-25",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-28",
      kind: "Holiday",
      title: "Eid-Ul-Fitr Vacation",
      from: "2027-03-06",
      to: "2027-03-18",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-29",
      kind: "Event",
      title: "ROOH Office Reopen",
      from: "2027-03-20",
      to: "2027-03-20",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-30",
      kind: "Event",
      title: "Classes Resume",
      from: "2027-03-21",
      to: "2027-03-21",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-31",
      kind: "Event",
      title: "Grandparents Day",
      from: "2027-03-31",
      to: "2027-03-31",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-32",
      kind: "Exam",
      title: "3rd Quarter Assessment",
      from: "2027-04-03",
      to: "2027-04-08",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-33",
      kind: "Holiday",
      title: "Bangla New Year",
      from: "2027-04-14",
      to: "2027-04-14",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-34",
      kind: "Event",
      title: "Nasheed / Hamd / Naat Competition",
      from: "2027-04-22",
      to: "2027-04-22",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-35",
      kind: "Holiday",
      title: "May Day",
      from: "2027-05-01",
      to: "2027-05-01",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-36",
      kind: "Event",
      title: "Tilawat Competition",
      from: "2027-05-04",
      to: "2027-05-04",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-37",
      kind: "Event",
      title: "Spelling Bee Competition",
      from: "2027-05-13",
      to: "2027-05-13",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-38",
      kind: "Holiday",
      title: "Eid-Ul-Adha Vacation",
      from: "2027-05-15",
      to: "2027-05-25",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-39",
      kind: "Event",
      title: "Classes Resume",
      from: "2027-05-26",
      to: "2027-05-26",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-40",
      kind: "Event",
      title: "STEM Exhibition",
      from: "2027-06-03",
      to: "2027-06-03",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-41",
      kind: "Exam",
      title: "Final Term Assessment",
      from: "2027-06-12",
      to: "2027-06-17",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
    {
      id: "AC-42",
      kind: "Exam",
      title: "Final Term Report Card",
      from: "2027-06-30",
      to: "2027-06-30",
      audience: "All",
      note: "Event Calendar 2026-2027",
      createdBy: "EMP-000",
    },
  ],
});

const store = createBrowserStore<State>({ key: "rooh-calendar-store-v2", seed });
export const useCalendarStore = () => store.use((s) => s);
export const __resetCalendar = store.reset;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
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
export const calendar = {
  save(
    e: Omit<CalEntry, "id" | "createdBy"> & { id?: string | undefined },
    by: string,
  ): string | null {
    const clean = { ...e, title: e.title.trim(), audience: e.audience.trim(), note: e.note.trim() };
    const err = validate(clean);
    if (err) return err;
    store.set((s) => {
      const id = e.id ?? `CL-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      const rec: CalEntry = { ...clean, id, createdBy: by };
      return {
        ...s,
        entries: e.id ? s.entries.map((x) => (x.id === e.id ? rec : x)) : [...s.entries, rec],
      };
    });
    return null;
  },
  remove(id: string) {
    store.set((s) => archiveRow(s, "entries", id));
  },
};

/** Every calendar item: own entries + Front Office events + weekly meetings. */
export function useCalendarItems(): CalItem[] {
  const own = useCalendarStore().entries;
  const events = useFront((s) => s.events);
  const meetings = useAcademics((s) => s.meetings);
  return useMemo(
    () =>
      [
        ...own.map((e) => ({ ...e, source: "Calendar" as const })),
        ...events.map((ev) => ({
          id: `FO-${ev.id}`,
          kind: (ev.type === "Holiday"
            ? "Holiday"
            : ev.type === "Meeting"
              ? "Meeting"
              : "Event") as CalKind,
          title: ev.name,
          from: ev.date,
          to: ev.date,
          audience: ev.audience,
          note: [ev.start && `${ev.start}–${ev.end}`, ev.venue].filter(Boolean).join(" · "),
          createdBy: ev.createdBy,
          source: "Front Office" as const,
        })),
        ...meetings.map((m) => ({
          id: `MT-${m.id}`,
          kind: "Meeting" as CalKind,
          title: m.title,
          from: m.date,
          to: m.date,
          audience: m.department,
          note: "",
          createdBy: "",
          source: "Weekly Meeting" as const,
        })),
      ].sort((a, b) => a.from.localeCompare(b.from)),
    [own, events, meetings],
  );
}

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
