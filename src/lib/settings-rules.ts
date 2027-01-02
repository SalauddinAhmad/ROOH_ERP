// Pure settings rules (Batch 4). Staff login is NOT stored here: username, role, active flag and
// password hash live only on the employees row, which auth.server.ts reads. Writing a login bumps
// employees.auth_version, so every old session stops working at once.

export const MANAGING_DIRECTOR_ID = "EMP-000";
export const USERNAME_RE = /^[a-z0-9._-]{4,30}$/;
export const PREFIX_RE = /^[A-Z0-9-]{2,15}$/;
export const TIME_RE = /^\d{2}:\d{2}$/;
export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/** Session name is derived from the dates, as in the browser store: "2026-2027". */
export function sessionNameOf(start: string, end: string): string {
  const y = Number(start.slice(0, 4));
  const ey = Number(end.slice(0, 4));
  return `${y}-${ey > y ? ey : y + 1}`;
}

export function sessionProblem(
  start: string,
  end: string,
  others: readonly { id: string; start: string; end: string }[],
  selfId?: string,
): string | null {
  if (!DAY_RE.test(start) || !DAY_RE.test(end) || end <= start)
    return "End date must be after start date";
  const overlap = others.some((o) => o.id !== selfId && start <= o.end && o.start <= end);
  return overlap ? "Dates overlap another session" : null;
}

export function periodProblem(name: string, start: string, end: string): string | null {
  if (!name.trim()) return "Enter the period name";
  if (!TIME_RE.test(start) || !TIME_RE.test(end) || toMin(end) <= toMin(start))
    return "End time must be after start time";
  return null;
}

export function prefixProblem(prefix: string): string | null {
  return PREFIX_RE.test(prefix.trim().toUpperCase()) ? null : "Prefix: 2–15 letters, numbers or -";
}

export function usernameProblem(username: string): string | null {
  return USERNAME_RE.test(username) ? null : "Username: 4–30 letters, numbers, . _ -";
}

export function passwordProblem(password: string, required: boolean): string | null {
  if (password.length > 64) return "Password must be at most 64 characters";
  if ((required || password) && password.length < 8)
    return "Password must be at least 8 characters";
  return null;
}

/** The Managing Director login must stay active and stay Super Admin. */
export function mdLoginProblem(empId: string, role: string, active: boolean): string | null {
  if (empId !== MANAGING_DIRECTOR_ID) return null;
  return !active || role !== "super_admin"
    ? "The Managing Director must remain an active Super Admin"
    : null;
}

export function emailProblem(email: string): string | null {
  const e = email.trim();
  return !e || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? null : "Enter a valid email";
}

// ---------- What the settings screens read from the server ----------

export interface School {
  id: string;
  name: string;
  type: string;
  phone: string;
  email: string;
  address: string;
  active: boolean;
}
export interface Session {
  id: string;
  name: string;
  start: string;
  end: string;
  active: boolean;
}
export interface IdPrefix {
  id: string;
  type: "Employee" | "Student";
  prefix: string;
  /** Session name, such as "2026-2027". */
  session: string;
}
export interface AttPeriod {
  id: string;
  name: string;
  start: string;
  end: string;
  session: string;
}
export interface SettingsData {
  schools: School[];
  sessions: Session[];
  prefixes: IdPrefix[];
  periods: AttPeriod[];
}
export const SETTINGS_LISTS = ["school", "session", "prefix", "period"] as const;
export type SettingsList = (typeof SETTINGS_LISTS)[number];

export interface BuildingRow {
  id: string;
  name: string;
  archived: boolean;
}
export interface BranchRow {
  id: string;
  name: string;
  address: string;
  archived: boolean;
  buildings: BuildingRow[];
}
