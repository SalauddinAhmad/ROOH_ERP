// Pure rules for HR and payroll on the server (Batch 1). Each returns a message to show, or null.
// The database checks in schema.ts repeat the important ones, so a bad write fails even if this
// file is bypassed. Maker and checker must always be different people.

export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A salary cannot go below 0 and the increment is a plain taka amount (can be negative for a cut). */
export function nextSalaryProblem(previous: number, increment: number): string | null {
  if (!Number.isFinite(previous) || !Number.isFinite(increment)) return "Enter a valid amount.";
  if (previous < 0) return "The current salary is invalid.";
  if (previous + increment < 0) return "The new salary cannot be below 0.";
  if (Math.abs(increment) > 10_000_000) return "The change is too large.";
  return null;
}

/** Who may decide an item that someone else made. Only a Pending item can be decided. */
export function decisionProblem(actorId: string, makerId: string, status: string): string | null {
  if (status !== "Pending") return "This is already decided.";
  if (actorId === makerId) return "You cannot approve your own request.";
  return null;
}

/** Inclusive number of days between two YYYY-MM-DD dates, or a problem. */
export function leaveDaysOf(from: string, to: string): { days: number } | { problem: string } {
  if (!DAY_RE.test(from) || !DAY_RE.test(to)) return { problem: "Pick valid dates." };
  const a = Date.parse(from);
  const b = Date.parse(to);
  if (Number.isNaN(a) || Number.isNaN(b)) return { problem: "Pick valid dates." };
  if (b < a) return { problem: "The last day is before the first day." };
  return { days: Math.round((b - a) / 86_400_000) + 1 };
}

export function timeProblem(inTime: string | null, outTime: string | null): string | null {
  if (inTime !== null && !TIME_RE.test(inTime)) return "Use the time as HH:MM.";
  if (outTime !== null && !TIME_RE.test(outTime)) return "Use the time as HH:MM.";
  if (inTime && outTime && outTime < inTime) return "Check-out is before check-in.";
  return null;
}

export function overtimeProblem(hours: number): string | null {
  if (!Number.isFinite(hours) || hours < 0 || hours > 300) return "Overtime is 0 to 300 hours.";
  return null;
}

export function ratingProblem(rating: number): string | null {
  return Number.isInteger(rating) && rating >= 1 && rating <= 5 ? null : "Rating is 1 to 5.";
}
