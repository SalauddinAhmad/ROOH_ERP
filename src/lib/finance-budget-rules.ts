// Budget rules shared by the browser (to show the message early) and the server (which decides).
// Pure functions only: no database, no browser storage, so both sides can import this file.

export const BUDGET_STATUSES = ["Draft", "Submitted", "Approved", "Rejected"] as const;
export type BudgetStatus = (typeof BUDGET_STATUSES)[number];

export interface BudgetLineInput {
  purpose: string;
  unit: number;
  qty: number;
  details: string;
  remark: string;
}

/** Why a budget's lines are not acceptable, or null when they are. */
export function budgetLinesProblem(lines: BudgetLineInput[]): string | null {
  if (!lines.length || lines.some((l) => !l.purpose.trim() || !(l.unit > 0) || !(l.qty > 0)))
    return "Each line needs a purpose, unit cost and quantity";
  return null;
}

/** Only a draft can be changed, and only by the person who made it. */
export function budgetEditProblem(
  status: BudgetStatus | null,
  makerId: string | null,
  byId: string,
) {
  if (status === null) return null;
  if (status !== "Draft") return "Only a draft budget can be changed";
  if (makerId !== byId) return "Only the person who made this budget can change it";
  return null;
}

/** Only the maker submits a draft. */
export function budgetSubmitProblem(status: BudgetStatus | null, makerId: string, byId: string) {
  if (status !== "Draft") return "Only a draft budget can be submitted";
  if (makerId !== byId) return "Only the person who made this budget can submit it";
  return null;
}

/** Maker ≠ checker, and only the Chairman (super_admin) decides a submitted budget. */
export function budgetDecideProblem(
  status: BudgetStatus | null,
  makerId: string,
  byId: string,
  role: string | undefined,
) {
  if (status !== "Submitted") return "Already decided";
  if (makerId === byId) return "You made this budget — another person must approve it";
  if (role !== "super_admin") return "You cannot approve budgets";
  return null;
}
