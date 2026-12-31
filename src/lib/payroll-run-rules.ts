// Pure rules for the salary sheet workflow (F30–F31). No database here, so the same checks run in
// tests and in payroll-run.server.ts, where they are enforced before anything is written.
// The salary maths itself (payslipOf, salarySheet) is NOT repeated here; this only checks that a
// submitted sheet is well formed and matches its own totals.

export type RunStatus = "Draft" | "Waiting" | "Approved";

export interface RunActor {
  employeeId: string;
  /** Role from the database, never from the browser. */
  role: string;
  loginActive: boolean;
}

/** The Managing Director is the Super Admin role, as in payroll-store.ts `isManagingDirector`. */
export const isMd = (a: RunActor) => a.role === "super_admin" && a.loginActive;

/** Only the fields the server checks. Everything else on a row is kept as the sheet sent it. */
export interface SubmittedRow {
  empId: string;
  totalEarning: number;
  totalDeduction: number;
  net: number;
  payableDays: number;
}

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

const money = (n: number) => Number.isFinite(n) && Math.abs(n) < 1e12;

/** Well-formed rows: unique employees, finite amounts, and net = earning − deduction (to the paisa). */
export function rowsProblem(rows: readonly SubmittedRow[]): string | null {
  if (rows.length === 0) return "The salary sheet has no rows";
  const seen = new Set<string>();
  for (const r of rows) {
    if (!r.empId) return "A row has no Employee ID";
    if (seen.has(r.empId)) return `${r.empId} appears twice on the sheet`;
    seen.add(r.empId);
    if (![r.totalEarning, r.totalDeduction, r.net].every(money))
      return `${r.empId}: amounts must be numbers`;
    if (!Number.isFinite(r.payableDays) || r.payableDays < 0)
      return `${r.empId}: payable days cannot be negative`;
    if (Math.abs(r.totalEarning - r.totalDeduction - r.net) > 0.005)
      return `${r.empId}: net pay does not equal earning minus deduction`;
  }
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
