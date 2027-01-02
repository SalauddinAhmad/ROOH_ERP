// Income and expense heads: shapes and rules shared by the server and the screens. Browser-safe.

export type HeadKind = "income" | "expense";

export interface IncomeHead {
  id: string;
  name: string;
  type: "Student" | "General";
  price: number;
  active: boolean;
}
export interface ExpenseHead {
  id: string;
  name: string;
  parent: string;
  type: "OPEX" | "CAPEX";
  active: boolean;
}
export interface FinanceHeads {
  income: IncomeHead[];
  expense: ExpenseHead[];
}

export interface NewHead {
  kind: HeadKind;
  name: string;
  parent: string;
  type: string;
  price: number;
}

/** Why a new head cannot be saved, or null. Duplicates and the parent head are checked on the server. */
export function newHeadProblem(h: NewHead): string | null {
  const name = h.name.trim();
  if (!name || name.length > 60) return "Write the head name (up to 60 letters)";
  const types = h.kind === "income" ? ["Student", "General"] : ["OPEX", "CAPEX"];
  if (!types.includes(h.type)) return "Choose the head type";
  if (h.kind === "income" && h.parent.trim()) return "Only an expense head can have a parent head";
  if (!Number.isFinite(h.price) || h.price < 0 || h.price > 10_000_000)
    return "Enter a valid default price";
  return null;
}

/** How a purchase bill writes its head: "Utility Bills / Electricity" for a sub-head. */
export const billHeadName = (h: { name: string; parent: string }): string =>
  h.parent ? `${h.parent} / ${h.name}` : h.name;
