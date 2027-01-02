// Pure rules for the salary sheet workflow (F30–F31). No database here, so the same checks run in
// tests and in payroll-run.server.ts, where they are enforced before anything is written.
// The salary maths itself is payroll-store.ts, which the server runs on its own records.

export type RunStatus = "Draft" | "Waiting" | "Approved";

export interface RunActor {
  employeeId: string;
  /** Role from the database, never from the browser. */
  role: string;
  loginActive: boolean;
}

/** The Managing Director is the Super Admin role, as in payroll-store.ts `isManagingDirector`. */
export const isMd = (a: RunActor) => a.role === "super_admin" && a.loginActive;

/** Month must be YYYY-MM and not later than the current month (F30: a salary cannot be paid before its month starts). */
export function monthProblem(month: string, currentMonth: string): string | null {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return "Choose a valid month";
  if (month > currentMonth) return `${month} has not started yet`;
  return null;
}

export function submitProblem(
  actor: RunActor,
  canManageSalary: boolean,
  month: string,
  currentMonth: string,
  status: RunStatus | null,
): string | null {
  if (!canManageSalary) return "You do not have permission to submit salaries";
  if (isMd(actor)) return "HR prepares the salary sheet. The Managing Director only approves it";
  const m = monthProblem(month, currentMonth);
  if (m) return m;
  if (status === "Approved") return "This month's salary is already approved";
  if (status === "Waiting") return "This month's salary is already sent for approval";
  return null;
}

export function decideProblem(
  actor: RunActor,
  status: RunStatus | null,
  submittedBy: string | null,
  decision: "Approve" | "Return",
  reason: string,
): string | null {
  if (!isMd(actor)) return "Only the Managing Director can decide a salary sheet";
  if (status !== "Waiting") return "This salary sheet is not waiting for approval";
  if (submittedBy === actor.employeeId)
    return "Another person must decide the salary sheet you sent";
  if (decision === "Return" && !reason.trim()) return "Write what HR has to correct";
  return null;
}
