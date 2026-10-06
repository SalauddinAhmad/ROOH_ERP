// Demo Settings store (localStorage): schools, sessions, user logins, ID prefixes, attendance periods.
// The real server must enforce: one active session, unique usernames, hashed passwords, non-overlapping periods.
import { useSyncExternalStore } from "react";

export interface School { id: string; name: string; type: string; phone: string; email: string; address: string }
export interface Session { id: string; name: string; start: string; end: string }
export interface UserLogin { empId: string; username: string; role: string; active: boolean; createdOn: string }
export interface IdPrefix { id: string; type: "Employee" | "Student"; prefix: string; session: string }
export interface AttPeriod { id: string; name: string; start: string; end: string; session: string }

interface State {
  schools: School[]; sessions: Session[]; activeSession: string;
  users: UserLogin[]; prefixes: IdPrefix[]; periods: AttPeriod[];
}
const KEY = "rooh-settings-store-v1";
const ADDR = "House 35, Road 05, Sector 13, Uttara, Dhaka";
const seed = (): State => {
  const sessions = Array.from({ length: 6 }, (_, i) => {
    const y = 2025 + i;
    return { id: `S-${y}`, name: `${y}-${y + 1}`, start: `${y}-01-01`, end: `${y}-12-31` };
  });
  return {
    schools: [
      { id: "SC-1", name: "Rooh International School", type: "Primary School", phone: "", email: "", address: ADDR },
      { id: "SC-2", name: "Rooh Early Years", type: "Early Years", phone: "", email: "", address: ADDR },
    ],
    sessions, activeSession: "S-2026",
    users: [
      { empId: "EMP-000", username: "md.rooh", role: "Super Admin", active: true, createdOn: "2026-01-01" },
      { empId: "EMP-001", username: "hr.admin", role: "HR / Admin", active: true, createdOn: "2026-01-01" },
    ],
    prefixes: [
      { id: "P1", type: "Student", prefix: "RIS-2026-", session: "2026-2027" },
      { id: "P2", type: "Employee", prefix: "EMP-", session: "2026-2027" },
    ],
    periods: [
      { id: "AP1", name: "Morning shift", start: "07:30", end: "14:30", session: "2026-2027" },
      { id: "AP2", name: "Day shift", start: "08:00", end: "16:00", session: "2026-2027" },
    ],
  };
};

let state: State | null = null;
const listeners = new Set<() => void>();
function load(): State {
  if (state) return state;
  if (typeof window === "undefined") return seed();
  try { const raw = localStorage.getItem(KEY); state = raw ? { ...seed(), ...JSON.parse(raw) } : seed(); }
  catch { state = seed(); }
  return state!;
}
function set(fn: (s: State) => State) {
  state = fn(load());
  localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}
const SERVER = seed();
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export function useSettings<T>(sel: (s: State) => T): T { return sel(useSyncExternalStore(subscribe, load, () => SERVER)); }
const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };
export const activeSessionName = (s: State = load()) => s.sessions.find((x) => x.id === s.activeSession)?.name ?? "";

type R = string | null; // error message or null on success
export const settings = {
  saveSchool(x: Omit<School, "id"> & { id?: string }): R {
    const name = x.name.trim();
    if (!name) return "Enter the school name";
    const s = load();
    if (s.schools.some((o) => o.name.toLowerCase() === name.toLowerCase() && o.id !== x.id)) return "This school already exists";
    const rec = { ...x, name, id: x.id ?? uid("SC") } as School;
    set((st) => ({ ...st, schools: x.id ? st.schools.map((o) => (o.id === x.id ? rec : o)) : [...st.schools, rec] }));
    return null;
  },
  removeSchool(id: string): R {
    if (load().schools.length <= 1) return "At least one school is required";
    set((s) => ({ ...s, schools: s.schools.filter((o) => o.id !== id) })); return null;
  },
  addSession(start: string, end: string): R {
    if (!start || !end || end <= start) return "End date must be after start date";
    const name = `${start.slice(0, 4)}-${end.slice(0, 4) === start.slice(0, 4) ? Number(start.slice(0, 4)) + 1 : end.slice(0, 4)}`;
    if (load().sessions.some((o) => o.name === name)) return "This session already exists";
    set((s) => ({ ...s, sessions: [...s.sessions, { id: uid("S"), name, start, end }].sort((a, b) => a.start.localeCompare(b.start)) }));
    return null;
  },
  setActive(id: string) { set((s) => ({ ...s, activeSession: id })); },
  saveUser(u: Omit<UserLogin, "createdOn">, password: string, isNew: boolean): R {
    const username = u.username.trim().toLowerCase();
    if (!/^[a-z0-9._-]{4,30}$/.test(username)) return "Username: 4–30 letters, numbers, . _ -";
    const s = load();
    if (s.users.some((o) => o.username === username && o.empId !== u.empId)) return "Username already taken";
    if (isNew && s.users.some((o) => o.empId === u.empId)) return "This employee already has a login";
    if (isNew && password.length < 8) return "Password must be at least 8 characters";
    // Demo only: the password is never stored in the browser; the real server must hash it.
    const rec: UserLogin = { ...u, username, createdOn: isNew ? new Date().toISOString().slice(0, 10) : s.users.find((o) => o.empId === u.empId)!.createdOn };
    set((st) => ({ ...st, users: isNew ? [...st.users, rec] : st.users.map((o) => (o.empId === u.empId ? rec : o)) }));
    return null;
  },
  toggleUser(empId: string) { set((s) => ({ ...s, users: s.users.map((o) => (o.empId === empId ? { ...o, active: !o.active } : o)) })); },
  removeUser(empId: string) { set((s) => ({ ...s, users: s.users.filter((o) => o.empId !== empId) })); },
  savePrefix(type: IdPrefix["type"], prefix: string): R {
    const p = prefix.trim().toUpperCase();
    if (!/^[A-Z0-9-]{2,15}$/.test(p)) return "Prefix: 2–15 letters, numbers or -";
    const session = activeSessionName();
    if (load().prefixes.some((o) => o.type === type && o.session === session)) return `${type} prefix already set for ${session}`;
    set((s) => ({ ...s, prefixes: [...s.prefixes, { id: uid("P"), type, prefix: p, session }] }));
    return null;
  },
  removePrefix(id: string) { set((s) => ({ ...s, prefixes: s.prefixes.filter((o) => o.id !== id) })); },
  savePeriod(name: string, start: string, end: string): R {
    const n = name.trim();
    if (!n) return "Enter the period name";
    if (!start || !end || toMin(end) <= toMin(start)) return "End time must be after start time";
    const session = activeSessionName();
    const clash = load().periods.find((o) => o.session === session && toMin(start) < toMin(o.end) && toMin(o.start) < toMin(end) && o.name.toLowerCase() === n.toLowerCase());
    if (clash) return "A period with this name already exists";
    set((s) => ({ ...s, periods: [...s.periods, { id: uid("AP"), name: n, start, end, session }] }));
    return null;
  },
  removePeriod(id: string) { set((s) => ({ ...s, periods: s.periods.filter((o) => o.id !== id) })); },
};
