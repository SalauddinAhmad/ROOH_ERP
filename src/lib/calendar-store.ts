// Academic Calendar demo store (localStorage). Own entries (holidays, exams, events, tours, meetings)
// plus read-only entries pulled from Front Office events and Academics weekly meetings.
// The real server must apply the same validate() rules and serve one calendar to staff and guardians.
import { useMemo, useSyncExternalStore } from "react";
import { useFront } from "./front-store";
import { useAcademics } from "./academic-store";

export const CAL_KINDS = ["Holiday", "Exam", "Event", "Tour", "Meeting"] as const;
export type CalKind = (typeof CAL_KINDS)[number];
export const KIND_STYLE: Record<CalKind, { dot: string; soft: string }> = {
  Holiday: { dot: "bg-cal-holiday", soft: "bg-cal-holiday/12 text-cal-holiday" },
  Exam: { dot: "bg-cal-exam", soft: "bg-cal-exam/12 text-cal-exam" },
  Event: { dot: "bg-cal-event", soft: "bg-cal-event/12 text-cal-event" },
  Tour: { dot: "bg-cal-tour", soft: "bg-cal-tour/12 text-cal-tour" },
  Meeting: { dot: "bg-cal-meeting", soft: "bg-cal-meeting/12 text-cal-meeting" },
};

export interface CalEntry { id: string; kind: CalKind; title: string; from: string; to: string; audience: string; note: string; createdBy: string }
export interface CalItem extends CalEntry { source: "Calendar" | "Front Office" | "Weekly Meeting" }

interface State { entries: CalEntry[] }
const KEY = "rooh-calendar-store-v1";
const y = new Date().getFullYear();
const seed = (): State => ({
  entries: [
    { id: "CL-1", kind: "Holiday", title: "Victory Day", from: `${y}-12-16`, to: `${y}-12-16`, audience: "All", note: "School closed", createdBy: "EMP-000" },
    { id: "CL-2", kind: "Exam", title: "Mid Term Examination", from: `${y}-10-12`, to: `${y}-10-22`, audience: "Grade 1–5", note: "", createdBy: "EMP-000" },
    { id: "CL-3", kind: "Event", title: "Annual Sports Day", from: `${y}-11-10`, to: `${y}-11-10`, audience: "All students", note: "Assemble at 8 AM", createdBy: "EMP-000" },
    { id: "CL-4", kind: "Tour", title: "Study Tour — National Museum", from: `${y}-11-24`, to: `${y}-11-24`, audience: "Grade 4–5", note: "", createdBy: "EMP-000" },
    { id: "CL-5", kind: "Holiday", title: "Winter Vacation", from: `${y}-12-20`, to: `${y}-12-31`, audience: "All", note: "", createdBy: "EMP-000" },
    { id: "CL-6", kind: "Exam", title: "Final Term Examination", from: `${y}-12-01`, to: `${y}-12-12`, audience: "All classes", note: "", createdBy: "EMP-000" },
  ],
});

let state: State | null = null;
const listeners = new Set<() => void>();
function load(): State {
  if (state) return state;
  if (typeof window === "undefined") return SERVER;
  try { const raw = localStorage.getItem(KEY); state = raw ? { ...seed(), ...JSON.parse(raw) } : seed(); } catch { state = seed(); }
  return state!;
}
const SERVER = seed();
function set(fn: (s: State) => State) { state = fn(load()); localStorage.setItem(KEY, JSON.stringify(state)); listeners.forEach((l) => l()); }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useCalendarStore = () => useSyncExternalStore(subscribe, load, () => SERVER);
export function __resetCalendar() { state = null; if (typeof localStorage !== "undefined") localStorage.removeItem(KEY); }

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
  save(e: Omit<CalEntry, "id" | "createdBy"> & { id?: string | undefined }, by: string): string | null {
    const clean = { ...e, title: e.title.trim(), audience: e.audience.trim(), note: e.note.trim() };
    const err = validate(clean); if (err) return err;
    set((s) => {
      const id = e.id ?? `CL-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      const rec: CalEntry = { ...clean, id, createdBy: by };
      return { entries: e.id ? s.entries.map((x) => (x.id === e.id ? rec : x)) : [...s.entries, rec] };
    });
    return null;
  },
  remove(id: string) { set((s) => ({ entries: s.entries.filter((x) => x.id !== id) })); },
};

/** Every calendar item: own entries + Front Office events + weekly meetings. */
export function useCalendarItems(): CalItem[] {
  const own = useCalendarStore().entries;
  const events = useFront((s) => s.events);
  const meetings = useAcademics((s) => s.meetings);
  return useMemo(() => [
    ...own.map((e) => ({ ...e, source: "Calendar" as const })),
    ...events.map((ev) => ({ id: `FO-${ev.id}`, kind: (ev.type === "Holiday" ? "Holiday" : ev.type === "Meeting" ? "Meeting" : "Event") as CalKind, title: ev.name, from: ev.date, to: ev.date, audience: ev.audience, note: [ev.start && `${ev.start}–${ev.end}`, ev.venue].filter(Boolean).join(" · "), createdBy: ev.createdBy, source: "Front Office" as const })),
    ...meetings.map((m) => ({ id: `MT-${m.id}`, kind: "Meeting" as CalKind, title: m.title, from: m.date, to: m.date, audience: m.department, note: "", createdBy: "", source: "Weekly Meeting" as const })),
  ].sort((a, b) => a.from.localeCompare(b.from)), [own, events, meetings]);
}

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const onDay = (items: CalItem[], day: string) => items.filter((i) => i.from <= day && i.to >= day);
