// Maps the school server's money rows to the shapes the Finance screens use. Pure functions, no I/O,
// so the mapping can be tested on its own. The server is the source of truth; the browser copy is a cache.
import type { Expense, Income, Transfer } from "./finance-store";

/** Same fields as MoneyEntryRow in finance-entries.server.ts (kept in step by hand; see the test). */
export interface ServerMoneyRow {
  id: string;
  kind: "income" | "expense";
  date: string;
  account: "Cash" | "Bank" | "Other";
  head: string;
  studentId: string;
  description: string;
  campus: string;
  qty: number;
  note: string;
  receivedBy: string;
  subHead: string;
  expenseType: string;
  payee: string;
  amount: number;
  status: "Pending" | "Approved" | "Rejected";
  byId: string;
  checkedBy: string;
}

export interface ServerTransferRow {
  id: string;
  date: string;
  from: "Cash" | "Bank" | "Other";
  to: "Cash" | "Bank" | "Other";
  amount: number;
  note: string;
  byId: string;
}

/**
 * The server does not store the Student / General split on its own. It is derived here: an income
 * with a student ID is a Student fee-type entry, anything else is General.
 */
export function incomeFromRow(r: ServerMoneyRow): Income {
  return {
    id: r.id,
    kind: r.studentId ? "Student" : "General",
    date: r.date,
    head: r.head,
    studentId: r.studentId,
    qty: r.qty,
    amount: r.amount,
    account: r.account,
    campus: r.campus,
    note: r.note || r.description,
    receivedBy: r.receivedBy,
    byId: r.byId,
    status: r.status,
    checkedBy: r.checkedBy,
  };
}

export function expenseFromRow(r: ServerMoneyRow): Expense {
  return {
    id: r.id,
    date: r.date,
    head: r.head,
    subHead: r.subHead,
    type: r.expenseType,
    to: r.payee,
    campus: r.campus,
    account: r.account,
    description: r.description,
    amount: r.amount,
    byId: r.byId,
    status: r.status,
    checkedBy: r.checkedBy,
  };
}

export function transferFromRow(r: ServerTransferRow): Transfer {
  return {
    id: r.id,
    date: r.date,
    from: r.from,
    to: r.to,
    amount: r.amount,
    note: r.note,
    byId: r.byId,
  };
}
