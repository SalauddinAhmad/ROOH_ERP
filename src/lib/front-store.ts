// Front Office demo store (localStorage): complaints, postal dispatch/receive, visitors, event news, school events.
// The real server must apply the same validate() rules, store attachments privately and send SMS server-side only.
import { useSyncExternalStore } from "react";

export interface FileInfo {
  name: string;
  size: number;
  type: string;
  dataUrl?: string | undefined;
}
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

export interface Complaint {
  id: string;
  date: string;
  type: (typeof COMPLAINT_TYPES)[number];
  by: string;
  mobile: string;
  details: string;
  file?: FileInfo | undefined;
  status: (typeof COMPLAINT_STATUS)[number];
  resolution: string;
  createdBy: string;
}
export interface Post {
  id: string;
  kind: "dispatch" | "receive";
  date: string;
  from: string;
  to: string;
  ref: string;
  address: string;
  note: string;
  file?: FileInfo | undefined;
  createdBy: string;
}
export interface Visitor {
  id: string;
  date: string;
  name: string;
  purpose: string;
  mobile: string;
  meet: string;
  inTime: string;
  outTime: string;
  createdBy: string;
}
export interface Notice {
  id: string;
  for: (typeof NOTICE_FOR)[number];
  name: string;
  description: string;
  from: string;
  to: string;
  sms: boolean;
  smsStatus: "Not requested" | "Waiting for SMS service";
  file?: FileInfo | undefined;
  createdBy: string;
}
export interface SchoolEvent {
  id: string;
  name: string;
  type: (typeof EVENT_TYPES)[number];
  date: string;
  start: string;
  end: string;
  venue: string;
  organizer: string;
  audience: string;
  description: string;
  createdBy: string;
}

interface State {
  complaints: Complaint[];
  posts: Post[];
  visitors: Visitor[];
  notices: Notice[];
  events: SchoolEvent[];
}
const KEY = "rooh-front-store-v1";
const today = () => new Date().toISOString().slice(0, 10);
const seed = (): State => ({
  complaints: [
    {
      id: "CP-1",
      date: "2026-10-01",
      type: "Infrastructure Issues",
      by: "Guardian of RIS-2026-001",
      mobile: "01711000001",
      details: "Classroom fan in Grade 4-A is not working.",
      status: "Open",
      resolution: "",
      createdBy: "EMP-000",
    },
  ],
  posts: [
    {
      id: "PS-1",
      kind: "receive",
      date: "2026-10-02",
      from: "Board of Education",
      to: "Principal",
      ref: "BOE/2026/118",
      address: "Dhaka",
      note: "Circular on annual exams",
      createdBy: "EMP-000",
    },
  ],
  visitors: [
    {
      id: "VS-1",
      date: "2026-10-05",
      name: "Rahim Uddin",
      purpose: "Admission enquiry",
      mobile: "01811000002",
      meet: "Admission office",
      inTime: "10:00",
      outTime: "10:40",
      createdBy: "EMP-000",
    },
  ],
  notices: [
    {
      id: "NT-1",
      for: "Student",
      name: "Annual Sports Day",
      description: "All students assemble at 8 AM.",
      from: "2026-11-10",
      to: "2026-11-10",
      sms: false,
      smsStatus: "Not requested",
      createdBy: "EMP-000",
    },
  ],
  events: [
    {
      id: "EV-1",
      name: "Parent–Teacher Meeting",
      type: "Meeting",
      date: "2026-10-20",
      start: "09:00",
      end: "12:00",
      venue: "Main Hall",
      organizer: "Academic office",
      audience: "Guardians",
      description: "Term 1 progress discussion.",
      createdBy: "EMP-000",
    },
  ],
});

let state: State | null = null;
const listeners = new Set<() => void>();
function load(): State {
  if (state) return state;
  if (typeof window === "undefined") return seed();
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
  localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}
const SERVER = seed();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export function useFront<T>(sel: (s: State) => T): T {
  return sel(useSyncExternalStore(subscribe, load, () => SERVER));
}
export const getFront = () => load();
export function __resetFront() {
  state = null;
  if (typeof localStorage !== "undefined") localStorage.removeItem(KEY);
}
const uid = (p: string) =>
  `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

// ---------- validation ----------
type R = string | null;
const DATE = /^\d{4}-\d{2}-\d{2}$/,
  TIME = /^\d{2}:\d{2}$/;
export const MOBILE = /^(?:\+?880|0)1[3-9]\d{8}$/;
export const FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
export const MAX_FILE = 5 * 1024 * 1024;
const need = (v: string, label: string, max = 120): R =>
  !v.trim() ? `Enter ${label}` : v.length > max ? `${label} is too long (max ${max})` : null;
export const checkFile = (f?: FileInfo): R =>
  !f
    ? null
    : !FILE_TYPES.includes(f.type)
      ? "Attachment must be JPG, PNG, WebP or PDF"
      : f.size > MAX_FILE
        ? "Attachment must be 5 MB or less"
        : null;
const checkDate = (d: string, label = "date"): R => (DATE.test(d) ? null : `Choose the ${label}`);
const checkMobile = (m: string): R =>
  MOBILE.test(m.replace(/[\s-]/g, "")) ? null : "Enter a valid Bangladesh mobile number";
const first = (...rs: R[]): R => rs.find((r) => r) ?? null;
const clean = <T extends Record<string, unknown>>(o: T): T =>
  Object.fromEntries(
    Object.entries(o).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]),
  ) as T;

type Coll = keyof State;
function upsert<K extends Coll>(k: K, rec: State[K][number]) {
  set((s) => {
    const list = s[k] as State[K][number][];
    const exists = list.some((o) => o.id === rec.id);
    return { ...s, [k]: exists ? list.map((o) => (o.id === rec.id ? rec : o)) : [rec, ...list] };
  });
}
function remove(k: Coll, id: string) {
  set((s) => ({ ...s, [k]: (s[k] as { id: string }[]).filter((o) => o.id !== id) }));
}
const keep = <T extends { id?: string | undefined; createdBy?: string }>(
  k: Coll,
  x: T,
  by: string,
) => ({
  ...x,
  id: x.id || uid(k.slice(0, 2).toUpperCase()),
  createdBy:
    (x.id &&
      (load()[k] as { id: string; createdBy: string }[]).find((o) => o.id === x.id)?.createdBy) ||
    by,
});

export type Draft<T> = Omit<T, "id" | "createdBy"> & { id?: string | undefined };

export const front = {
  saveComplaint(x: Draft<Complaint>, by: string): R {
    const c = clean(x);
    const err = first(
      checkDate(c.date),
      COMPLAINT_TYPES.includes(c.type) ? null : "Choose the complaint type",
      need(c.by, "who complained", 80),
      checkMobile(c.mobile),
      need(c.details, "complaint details", 2000),
      checkFile(c.file),
      c.status === "Resolved" && !c.resolution ? "Write how it was resolved" : null,
      c.resolution.length > 1000 ? "Resolution is too long" : null,
    );
    if (err) return err;
    if (x.id && !load().complaints.some((o) => o.id === x.id)) return "Complaint not found";
    upsert(
      "complaints",
      keep("complaints", { ...c, mobile: c.mobile.replace(/[\s-]/g, "") }, by) as Complaint,
    );
    return null;
  },
  savePost(x: Draft<Post>, by: string): R {
    const p = clean(x);
    const err = first(
      checkDate(p.date),
      need(p.from, "post from", 100),
      need(p.to, "post to", 100),
      need(p.ref, "reference no", 60),
      p.address.length > 300 ? "Address is too long" : null,
      p.note.length > 1000 ? "Note is too long" : null,
      checkFile(p.file),
    );
    if (err) return err;
    if (
      load().posts.some(
        (o) => o.kind === p.kind && o.ref.toLowerCase() === p.ref.toLowerCase() && o.id !== x.id,
      )
    )
      return "This reference no is already recorded";
    upsert("posts", keep("posts", p, by) as Post);
    return null;
  },
  saveVisitor(x: Draft<Visitor>, by: string): R {
    const v = clean(x);
    const err = first(
      checkDate(v.date),
      need(v.name, "visitor name", 80),
      need(v.purpose, "purpose", 160),
      checkMobile(v.mobile),
      v.meet.length > 80 ? "Meeting with is too long" : null,
      TIME.test(v.inTime) ? null : "Enter the in time",
      v.outTime && !TIME.test(v.outTime) ? "Enter a valid out time" : null,
      v.outTime && v.outTime <= v.inTime ? "Out time must be after in time" : null,
      v.date > today() ? "Visit date cannot be in the future" : null,
    );
    if (err) return err;
    upsert(
      "visitors",
      keep("visitors", { ...v, mobile: v.mobile.replace(/[\s-]/g, "") }, by) as Visitor,
    );
    return null;
  },
  checkOut(id: string, time: string): R {
    const v = load().visitors.find((o) => o.id === id);
    if (!v) return "Visitor not found";
    if (v.outTime) return "Already checked out";
    if (!TIME.test(time) || time <= v.inTime) return "Out time must be after in time";
    upsert("visitors", { ...v, outTime: time });
    return null;
  },
  saveNotice(x: Draft<Omit<Notice, "smsStatus">>, by: string): R {
    const n = clean(x);
    const err = first(
      NOTICE_FOR.includes(n.for) ? null : "Choose who the event is for",
      need(n.name, "event name", 120),
      need(n.description, "description", 2000),
      checkDate(n.from, "start date"),
      checkDate(n.to, "end date"),
      n.to < n.from ? "End date cannot be before start date" : null,
      checkFile(n.file),
    );
    if (err) return err;
    // SMS is never sent from the browser; the school server sends it once a gateway is connected.
    upsert(
      "notices",
      keep(
        "notices",
        { ...n, smsStatus: n.sms ? "Waiting for SMS service" : "Not requested" },
        by,
      ) as Notice,
    );
    return null;
  },
  saveEvent(x: Draft<SchoolEvent>, by: string): R {
    const e = clean(x);
    const err = first(
      need(e.name, "event name", 120),
      EVENT_TYPES.includes(e.type) ? null : "Choose the event type",
      checkDate(e.date),
      TIME.test(e.start) ? null : "Enter the start time",
      TIME.test(e.end) ? null : "Enter the end time",
      e.end <= e.start ? "End time must be after start time" : null,
      need(e.venue, "venue", 100),
      e.organizer.length > 100 ? "Organizer is too long" : null,
      e.audience.length > 100 ? "Audience is too long" : null,
      e.description.length > 2000 ? "Description is too long" : null,
    );
    if (err) return err;
    const clash = load().events.find(
      (o) =>
        o.id !== x.id &&
        o.date === e.date &&
        o.venue.toLowerCase() === e.venue.toLowerCase() &&
        e.start < o.end &&
        o.start < e.end,
    );
    if (clash) return `${e.venue} is already booked for "${clash.name}" at that time`;
    upsert("events", keep("events", e, by) as SchoolEvent);
    return null;
  },
  remove(k: "complaints" | "posts" | "visitors" | "notices" | "events", id: string) {
    remove(k, id);
  },
};
