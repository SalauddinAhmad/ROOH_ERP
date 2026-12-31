// Pure academic rules shared by the browser screens and the server. No store, no browser APIs.
// The school week is Sunday to Thursday: Friday and Saturday need a special class day.

export const TERMS = ["Mid Term", "Final Term"] as const;
export type Term = (typeof TERMS)[number];

/** P = present, L = late, A = absent. */
export type Mark = "P" | "A" | "L";

/** Coursework kinds. Shared by the browser screens and the server, so both use one list. */
export const TASK_KINDS = ["Home Work", "Class Work", "Class Test", "Term Project"] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

/** Lesson-plan weeks of the term. Shared by the browser screens and the server. */
export const WEEKS = ["Week - 1", "Week - 2", "Week - 3", "Week - 4", "Week - 5"] as const;

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"] as const;
export type Day = (typeof DAYS)[number];

/** The school day name for an ISO date (YYYY-MM-DD), or null on Friday and Saturday. */
export const dayOf = (date: string): Day | null => {
  const d = new Date(date + "T00:00:00").getDay();
  return d >= 0 && d <= 4 ? DAYS[d]! : null;
};
