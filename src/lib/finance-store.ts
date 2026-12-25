// Finance & Accounts from the old ERP: income, expenses, accounts (cash book), budget, Karz-e-Hassana.
// Demo store in localStorage. Money only counts in the books after approval by someone other than
// the person who entered it. The school's server must apply the same `ledger()` and approval rules.
import { useSyncExternalStore } from "react";
import { getFees, type Payment } from "./fee-store";
import { can, getEmployee, approvalCheck } from "./hr-store";

export const ACCOUNTS = ["Cash", "Bank", "Other"] as const;
export type Account = (typeof ACCOUNTS)[number];
export type Approval = "Pending" | "Approved" | "Rejected";
export const accountOfMode = (mode: string): Account =>
  mode === "Cash" ? "Cash" : mode === "Bank" ? "Bank" : "Other";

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
export interface Income {
  id: string;
  kind: "Student" | "General";
  date: string;
  head: string;
  studentId: string;
  qty: number;
  amount: number;
  account: Account;
  campus: string;
  note: string;
  receivedBy: string;
  byId: string;
  status: Approval;
  checkedBy: string;
}
export interface Expense {
  id: string;
  date: string;
  head: string;
  subHead: string;
  type: string;
  to: string;
  campus: string;
  account: Account;
  description: string;
  amount: number;
  byId: string;
  status: Approval;
  checkedBy: string;
}
export interface Transfer {
  id: string;
  date: string;
  from: Account;
  to: Account;
  amount: number;
  note: string;
  byId: string;
}
export interface PettyLine {
  date: string;
  description: string;
  amount: number;
}
export interface Petty {
  id: string;
  empId: string;
  date: string;
  assigned: number;
  lines: PettyLine[];
  settled: boolean;
  settledOn?: string | undefined;
  byId: string;
}
export interface Bill {
  id: string;
  poNo: string;
  supplier: string;
  contact: string;
  billNo: string;
  date: string;
  amount: number;
  notes?: string | undefined;
  head?: string | undefined;
  summary?: string | undefined;
  file?: { name: string; size: number; type: string } | undefined;
  status: "Unpaid" | "Paid";
  paidFrom?: Account | undefined;
  paidOn?: string | undefined;
  byId: string;
}
export interface BudgetLine {
  purpose: string;
  unit: number;
  qty: number;
  details: string;
  remark: string;
}
export interface Budget {
  id: string;
  program: string;
  guests: number;
  campus: string;
  date: string;
  lines: BudgetLine[];
  status: "Draft" | "Submitted" | "Approved" | "Rejected";
  byId: string;
}
export const KARZ_STEPS = ["HR", "Manager", "Super Admin"] as const;
export type KarzStep = (typeof KARZ_STEPS)[number];
export interface Repay {
  date: string;
  amount: number;
}
export interface Karz {
  id: string;
  empId: string;
  designation: string;
  date: string;
  reason: string;
  amount: number;
  months: number;
  monthly: number;
  approvals: Record<KarzStep, Approval>;
  disbursed?: { date: string; account: Account } | undefined;
  repayments: Repay[];
  session: string;
}

export interface Reconciliation {
  id: string;
  account: Account;
  date: string;
  statement: number;
  adjustment: number;
  note: string;
  book: number;
  difference: number;
  byId: string;
  savedAt: string;
}
export interface MonthClose {
  month: string;
  byId: string;
  closedAt: string;
  accounts: { account: Account; opening: number; inAmt: number; outAmt: number; closing: number }[];
}

interface State {
  incomeHeads: IncomeHead[];
  expenseHeads: ExpenseHead[];
  incomes: Income[];
  expenses: Expense[];
  transfers: Transfer[];
  reconciliations: Reconciliation[];
  closes: MonthClose[];
  petty: Petty[];
  bills: Bill[];
  budgets: Budget[];
  karz: Karz[];
  opening: Record<Account, number>;
  seq: number;
}

const KEY = "rooh-finance-store-v1";
export const today = () => new Date().toISOString().slice(0, 10);
const ago = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};

function seed(): State {
  const ih = (name: string, type: IncomeHead["type"], price = 0): IncomeHead => ({
    id: name,
    name,
    type,
    price,
    active: true,
  });
  const eh = (name: string, type: ExpenseHead["type"] = "OPEX", parent = ""): ExpenseHead => ({
    id: parent ? `${parent}/${name}` : name,
    name,
    parent,
    type,
    active: true,
  });
  return {
    seq: 100,
    reconciliations: [],
    closes: [],
    opening: { Cash: 50000, Bank: 250000, Other: 0 },
    incomeHeads: [
      ih("Diary", "Student", 150),
      ih("Copies", "Student", 40),
      ih("School Cap", "Student", 250),
      ih("ID Card", "Student", 200),
      ih("Parent Card", "Student", 100),
      ih("Donation", "General"),
      ih("Hall Rent", "General"),
      ih("Scrap Sale", "General"),
    ],
    expenseHeads: [
      eh("Advertising & Marketing"),
      eh("Asset Purchase", "CAPEX"),
      eh("Books & Notebooks"),
      eh("Cleaning & Hygiene"),
      eh("Daily Meal Expenses"),
      eh("Utility Bills"),
      eh("Electricity", "OPEX", "Utility Bills"),
      eh("Internet", "OPEX", "Utility Bills"),
    ],
    incomes: [
      {
        id: "IN-0001",
        kind: "Student",
        date: ago(2),
        head: "Diary",
        studentId: "RIS-2026-001",
        qty: 1,
        amount: 150,
        account: "Cash",
        campus: "Main Campus",
        note: "",
        receivedBy: "Front desk",
        byId: "EMP-002",
        status: "Approved",
        checkedBy: "EMP-000",
      },
      {
        id: "IN-0002",
        kind: "General",
        date: ago(1),
        head: "Donation",
        studentId: "",
        qty: 1,
        amount: 10000,
        account: "Bank",
        campus: "Main Campus",
        note: "Annual event support",
        receivedBy: "Accounts",
        byId: "EMP-002",
        status: "Pending",
        checkedBy: "",
      },
    ],
    expenses: [
      {
        id: "EX-0001",
        date: ago(3),
        head: "Utility Bills",
        subHead: "Electricity",
        type: "Monthly bill",
        to: "DESCO",
        campus: "Main Campus",
        account: "Bank",
        description: "Electricity bill",
        amount: 18500,
        byId: "EMP-002",
        status: "Approved",
        checkedBy: "EMP-000",
      },
      {
        id: "EX-0002",
        date: ago(1),
        head: "Cleaning & Hygiene",
        subHead: "",
        type: "Supplies",
        to: "Local shop",
        campus: "Main Campus",
        account: "Cash",
        description: "Cleaning materials",
        amount: 2400,
        byId: "EMP-002",
        status: "Pending",
        checkedBy: "",
      },
    ],
    transfers: [],
    petty: [],
    bills: [
      {
        id: "BL-0001",
        poNo: "PO-1001",
        supplier: "Dhaka Stationers",
        contact: "01700000000",
        billNo: "DS-552",
        date: ago(4),
        amount: 12500,
        status: "Unpaid",
        byId: "EMP-002",
      },
    ],
    budgets: [],
    karz: [],
  };
}

let state: State | null = null;
let SERVER: State | null = null;
const listeners = new Set<() => void>();
function load(): State {
  if (state) return state;
  if (typeof window === "undefined") return (SERVER ??= seed());
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? { ...seed(), ...JSON.parse(raw) } : seed();
  } catch {
    state = seed();
  }
  return state ?? (state = seed());
}
function set(fn: (s: State) => State) {
  state = fn(load());
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* keep in memory */
  }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export function useFinance<T>(select: (s: State) => T): T {
  return select(useSyncExternalStore(subscribe, load, () => (SERVER ??= seed())));
}
export const getFinance = () => load();
const nextId = (p: string) => {
  const n = load().seq + 1;
  set((s) => ({ ...s, seq: n }));
  return `${p}-${String(n).padStart(4, "0")}`;
};
type R = { ok: true } | { ok: false; error: string };
const fail = (error: string): R => ({ ok: false, error });
const money = (n: number) => Number.isFinite(n) && n > 0 && n <= 100_000_000;

// ---------- Ledger (cash book) ----------
export interface LedgerRow {
  date: string;
  ref: string;
  particular: string;
  account: Account;
  inAmt: number;
  outAmt: number;
  source: string;
}
/** Every approved money movement. Fee payments come from the Fees section (approved only). */
export function ledger(
  s: State = load(),
  feePayments: Payment[] = getFees().payments,
): LedgerRow[] {
  const rows: LedgerRow[] = [];
  for (const p of feePayments)
    if (p.status === "Approved")
      rows.push({
        date: p.date,
        ref: p.receiptNo,
        particular: `Student fees · ${p.studentId}`,
        account: accountOfMode(p.mode),
        inAmt: p.total,
        outAmt: 0,
        source: "Fees",
      });
  for (const i of s.incomes)
    if (i.status === "Approved")
      rows.push({
        date: i.date,
        ref: i.id,
        particular: `${i.head}${i.studentId ? ` · ${i.studentId}` : ""}`,
        account: i.account,
        inAmt: i.amount,
        outAmt: 0,
        source: `${i.kind} income`,
      });
  for (const e of s.expenses)
    if (e.status === "Approved")
      rows.push({
        date: e.date,
        ref: e.id,
        particular: `${e.subHead || e.head} · ${e.to}`,
        account: e.account,
        inAmt: 0,
        outAmt: e.amount,
        source: "Expense",
      });
  for (const t of s.transfers) {
    rows.push({
      date: t.date,
      ref: t.id,
      particular: `Transfer to ${t.to}`,
      account: t.from,
      inAmt: 0,
      outAmt: t.amount,
      source: "Transfer",
    });
    rows.push({
      date: t.date,
      ref: t.id,
      particular: `Transfer from ${t.from}`,
      account: t.to,
      inAmt: t.amount,
      outAmt: 0,
      source: "Transfer",
    });
  }
  for (const p of s.petty) {
    rows.push({
      date: p.date,
      ref: p.id,
      particular: `Petty cash to ${p.empId}`,
      account: "Cash",
      inAmt: 0,
      outAmt: p.assigned,
      source: "Petty cash",
    });
    if (p.settled) {
      const back = p.assigned - pettySpent(p);
      if (back > 0)
        rows.push({
          date: p.settledOn ?? p.date,
          ref: p.id,
          particular: `Petty cash returned by ${p.empId}`,
          account: "Cash",
          inAmt: back,
          outAmt: 0,
          source: "Petty cash",
        });
      if (back < 0)
        rows.push({
          date: p.settledOn ?? p.date,
          ref: p.id,
          particular: `Petty cash reimbursed to ${p.empId}`,
          account: "Cash",
          inAmt: 0,
          outAmt: -back,
          source: "Petty cash",
        });
    }
  }
  for (const b of s.bills)
    if (b.status === "Paid" && b.paidFrom)
      rows.push({
        date: b.paidOn ?? b.date,
        ref: b.billNo,
        particular: `Purchase bill · ${b.supplier}`,
        account: b.paidFrom,
        inAmt: 0,
        outAmt: b.amount,
        source: "Purchase bill",
      });
  for (const k of s.karz) {
    if (k.disbursed)
      rows.push({
        date: k.disbursed.date,
        ref: k.id,
        particular: `Karz-e-Hassana to ${k.empId}`,
        account: k.disbursed.account,
        inAmt: 0,
        outAmt: k.amount,
        source: "Karz",
      });
    k.repayments.forEach((r, i) =>
      rows.push({
        date: r.date,
        ref: `${k.id}-${i + 1}`,
        particular: `Karz return · ${k.empId}`,
        account: "Cash",
        inAmt: r.amount,
        outAmt: 0,
        source: "Karz",
      }),
    );
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.ref.localeCompare(b.ref));
}
export function balanceOfAccount(acc: Account, upTo = "9999-12-31", s: State = load()) {
  return ledger(s)
    .filter((r) => r.account === acc && r.date <= upTo)
    .reduce((b, r) => b + r.inAmt - r.outAmt, s.opening[acc]);
}
export const pettySpent = (p: Petty) => p.lines.reduce((a, l) => a + l.amount, 0);
export const budgetTotal = (b: Pick<Budget, "lines">) =>
  b.lines.reduce((a, l) => a + l.unit * l.qty, 0);
export const karzPaid = (k: Karz) => k.repayments.reduce((a, r) => a + r.amount, 0);
export const karzStatus = (k: Karz) =>
  Object.values(k.approvals).includes("Rejected")
    ? "Rejected"
    : Object.values(k.approvals).every((a) => a === "Approved")
      ? k.disbursed
        ? karzPaid(k) >= k.amount
          ? "Closed"
          : "Running"
        : "Approved"
      : "Pending";
/** Which approval step a role may sign. */
export const karzStepOf = (role: string): KarzStep | null =>
  role === "super_admin" ? "Super Admin" : role === "hr_admin" ? "HR" : null;

export function monthBounds(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  const [year, number] = month.split("-").map(Number);
  if (year === undefined || number === undefined) return null;
  return {
    from: `${month}-01`,
    to: `${month}-${new Date(Date.UTC(year, number, 0)).getUTCDate()}`,
  };
}
export function monthSummary(
  month: string,
  s: State = load(),
  payments: Payment[] = getFees().payments,
) {
  const bounds = monthBounds(month);
  if (!bounds) return [];
  const rows = ledger(s, payments);
  return ACCOUNTS.map((account) => {
    const mine = rows.filter((r) => r.account === account);
    const opening = mine
      .filter((r) => r.date < bounds.from)
      .reduce((b, r) => b + r.inAmt - r.outAmt, s.opening[account]);
    const inMonth = mine.filter((r) => r.date >= bounds.from && r.date <= bounds.to);
    const inAmt = inMonth.reduce((b, r) => b + r.inAmt, 0),
      outAmt = inMonth.reduce((b, r) => b + r.outAmt, 0);
    return { account, opening, inAmt, outAmt, closing: opening + inAmt - outAmt };
  });
}
export function closedDate(date: string): boolean {
  return load().closes.some((c) => date.slice(0, 7) <= c.month);
}
const locked = (date: string): R | null =>
  closedDate(date) ? fail("This accounting period is closed") : null;

export const finance = {
  reconcile(input: Omit<Reconciliation, "id" | "book" | "difference" | "savedAt">): R {
    const employee = getEmployee(input.byId);
    if (!employee || !can(employee, "finance.close"))
      return fail("You do not have closing permission");
    if (locked(input.date)) return fail("This accounting period is closed");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || input.date > today())
      return fail("Choose a valid date, not in the future");
    if (![input.statement, input.adjustment].every(Number.isFinite) || input.statement < 0)
      return fail("Enter valid balances");
    if (!input.note.trim()) return fail("Statement reference or cash-count note is required");
    const book = balanceOfAccount(input.account, input.date),
      difference = Math.round((input.statement + input.adjustment - book) * 100) / 100;
    const id = nextId("RC");
    set((s) => ({
      ...s,
      reconciliations: [
        { ...input, id, book, difference, savedAt: new Date().toISOString() },
        ...s.reconciliations,
      ],
    }));
    return { ok: true };
  },
  closeMonth(month: string, byId: string): R {
    const employee = getEmployee(byId),
      bounds = monthBounds(month),
      s = load();
    if (!employee || !can(employee, "finance.close"))
      return fail("You do not have closing permission");
    if (!bounds || bounds.to >= today()) return fail("Only a completed month can be closed");
    if (s.closes.some((c) => c.month >= month)) return fail("This period is already closed");
    const pending = [...s.incomes, ...s.expenses, ...getFees().payments].some(
      (r) => r.date <= bounds.to && r.status === "Pending",
    );
    if (pending) return fail("Resolve pending income, expenses and fee payments first");
    for (const account of ACCOUNTS) {
      const rec = s.reconciliations.find((r) => r.account === account && r.date === bounds.to);
      if (!rec || rec.difference !== 0 || rec.book !== balanceOfAccount(account, bounds.to))
        return fail(`Reconcile ${account} at month-end with zero difference first`);
    }
    const accounts = monthSummary(month);
    set((x) => ({
      ...x,
      closes: [{ month, byId, closedAt: new Date().toISOString(), accounts }, ...x.closes],
    }));
    return { ok: true };
  },
  addIncomeHead(h: Omit<IncomeHead, "id" | "active">): R {
    if (load().incomeHeads.some((x) => x.name.toLowerCase() === h.name.toLowerCase()))
      return fail("This income head already exists");
    set((s) => ({ ...s, incomeHeads: [...s.incomeHeads, { ...h, id: h.name, active: true }] }));
    return { ok: true };
  },
  toggleIncomeHead: (id: string) =>
    set((s) => ({
      ...s,
      incomeHeads: s.incomeHeads.map((h) => (h.id === id ? { ...h, active: !h.active } : h)),
    })),
  addExpenseHead(h: Omit<ExpenseHead, "id" | "active">): R {
    const id = h.parent ? `${h.parent}/${h.name}` : h.name;
    if (load().expenseHeads.some((x) => x.id.toLowerCase() === id.toLowerCase()))
      return fail("This expense head already exists");
    set((s) => ({ ...s, expenseHeads: [...s.expenseHeads, { ...h, id, active: true }] }));
    return { ok: true };
  },
  toggleExpenseHead: (id: string) =>
    set((s) => ({
      ...s,
      expenseHeads: s.expenseHeads.map((h) => (h.id === id ? { ...h, active: !h.active } : h)),
    })),

  addIncome(i: Omit<Income, "id" | "status" | "checkedBy">): R {
    const lock = locked(i.date);
    if (lock) return lock;
    if (!money(i.amount)) return fail("Amount must be more than 0");
    set((s) => ({
      ...s,
      incomes: [{ ...i, id: nextId("IN"), status: "Pending", checkedBy: "" }, ...s.incomes],
    }));
    return { ok: true };
  },
  addExpense(e: Omit<Expense, "id" | "status" | "checkedBy">): R {
    const lock = locked(e.date);
    if (lock) return lock;
    if (!money(e.amount)) return fail("Amount must be more than 0");
    set((s) => ({
      ...s,
      expenses: [{ ...e, id: nextId("EX"), status: "Pending", checkedBy: "" }, ...s.expenses],
    }));
    return { ok: true };
  },
  /** Maker-checker: the person who entered it cannot approve it; expenses cannot overdraw the account. */
  decide(kind: "incomes" | "expenses", id: string, status: "Approved" | "Rejected", by: string): R {
    const s = load(),
      row = s[kind].find((x) => x.id === id);
    if (!row || row.status !== "Pending") return fail("Already decided");
    const employee = getEmployee(by);
    if (!employee) return fail("Unknown approver");
    const permission = approvalCheck(employee, row.amount);
    if (permission) return fail(permission);
    const lock = locked(row.date);
    if (lock) return lock;
    if (row.byId === by) return fail("You entered this — another person must approve it");
    if (kind === "expenses" && status === "Approved" && balanceOfAccount(row.account) < row.amount)
      return fail(`Not enough money in ${row.account}`);
    set((x) => ({
      ...x,
      [kind]: (x[kind] as (Income | Expense)[]).map((r) =>
        r.id === id ? { ...r, status, checkedBy: by } : r,
      ),
    }));
    return { ok: true };
  },
  addTransfer(t: Omit<Transfer, "id">): R {
    const lock = locked(t.date);
    if (lock) return lock;
    if (t.from === t.to) return fail("Choose two different accounts");
    if (!money(t.amount)) return fail("Amount must be more than 0");
    if (balanceOfAccount(t.from) < t.amount)
      return fail(`Only ৳${balanceOfAccount(t.from).toLocaleString("en-IN")} is in ${t.from}`);
    set((s) => ({ ...s, transfers: [{ ...t, id: nextId("TR") }, ...s.transfers] }));
    return { ok: true };
  },
  assignPetty(p: Omit<Petty, "id" | "lines" | "settled">): R {
    const lock = locked(p.date);
    if (lock) return lock;
    if (!money(p.assigned)) return fail("Amount must be more than 0");
    if (load().petty.some((x) => x.empId === p.empId && !x.settled))
      return fail("This person must settle the previous petty cash first");
    if (balanceOfAccount("Cash") < p.assigned) return fail("Not enough cash in hand");
    set((s) => ({
      ...s,
      petty: [{ ...p, id: nextId("PC"), lines: [], settled: false }, ...s.petty],
    }));
    return { ok: true };
  },
  addPettyLine(id: string, l: PettyLine): R {
    const lock = locked(l.date);
    if (lock) return lock;
    if (!money(l.amount)) return fail("Amount must be more than 0");
    set((s) => ({
      ...s,
      petty: s.petty.map((p) => (p.id === id && !p.settled ? { ...p, lines: [...p.lines, l] } : p)),
    }));
    return { ok: true };
  },
  settlePetty: (id: string) => {
    if (closedDate(today())) return;
    set((s) => ({
      ...s,
      petty: s.petty.map((p) => (p.id === id ? { ...p, settled: true, settledOn: today() } : p)),
    }));
  },
  addBill(b: Omit<Bill, "id" | "status">): R {
    const lock = locked(b.date);
    if (lock) return lock;
    if (!money(b.amount)) return fail("Amount must be more than 0");
    if (
      load().bills.some(
        (x) =>
          x.billNo.toLowerCase() === b.billNo.toLowerCase() &&
          x.supplier.toLowerCase() === b.supplier.toLowerCase(),
      )
    )
      return fail("This bill number is already entered for the supplier");
    set((s) => ({ ...s, bills: [{ ...b, id: nextId("BL"), status: "Unpaid" }, ...s.bills] }));
    return { ok: true };
  },
  payBill(id: string, from: Account): R {
    const lock = locked(today());
    if (lock) return lock;
    const b = load().bills.find((x) => x.id === id);
    if (!b || b.status === "Paid") return fail("Already paid");
    if (balanceOfAccount(from) < b.amount) return fail(`Not enough money in ${from}`);
    set((s) => ({
      ...s,
      bills: s.bills.map((x) =>
        x.id === id ? { ...x, status: "Paid", paidFrom: from, paidOn: today() } : x,
      ),
    }));
    return { ok: true };
  },
  saveBudget(b: Omit<Budget, "id"> & { id?: string }): R {
    const lock = locked(b.date);
    if (lock) return lock;
    if (!b.lines.length || b.lines.some((l) => !l.purpose.trim() || l.unit <= 0 || l.qty <= 0))
      return fail("Each line needs a purpose, unit cost and quantity");
    const id = b.id ?? nextId("BG");
    set((s) => ({
      ...s,
      budgets: s.budgets.some((x) => x.id === id)
        ? s.budgets.map((x) => (x.id === id ? { ...b, id } : x))
        : [{ ...b, id }, ...s.budgets],
    }));
    return { ok: true };
  },
  setBudget: (id: string, status: Budget["status"]) =>
    set((s) => ({ ...s, budgets: s.budgets.map((b) => (b.id === id ? { ...b, status } : b)) })),
  requestKarz(k: Omit<Karz, "id" | "approvals" | "repayments" | "monthly">): R {
    if (!money(k.amount) || k.amount > 500000)
      return fail("Amount must be between ৳1 and ৳5,00,000");
    if (!Number.isInteger(k.months) || k.months < 1 || k.months > 36)
      return fail("Return period must be 1–36 months");
    if (
      load().karz.some(
        (x) => x.empId === k.empId && ["Pending", "Approved", "Running"].includes(karzStatus(x)),
      )
    )
      return fail("You already have an open Karz request or loan");
    set((s) => ({
      ...s,
      karz: [
        {
          ...k,
          id: nextId("KZ"),
          monthly: Math.ceil(k.amount / k.months),
          approvals: { HR: "Pending", Manager: "Pending", "Super Admin": "Pending" },
          repayments: [],
        },
        ...s.karz,
      ],
    }));
    return { ok: true };
  },
  signKarz(id: string, step: KarzStep, a: Approval, byId: string): R {
    const k = load().karz.find((x) => x.id === id);
    if (!k) return fail("Not found");
    if (k.empId === byId) return fail("You cannot approve your own request");
    const i = KARZ_STEPS.indexOf(step);
    if (KARZ_STEPS.slice(0, i).some((p) => k.approvals[p] !== "Approved"))
      return fail("Earlier approvals are still pending");
    set((s) => ({
      ...s,
      karz: s.karz.map((x) =>
        x.id === id ? { ...x, approvals: { ...x.approvals, [step]: a } } : x,
      ),
    }));
    return { ok: true };
  },
  disburseKarz(id: string, account: Account): R {
    const lock = locked(today());
    if (lock) return lock;
    const k = load().karz.find((x) => x.id === id);
    if (!k || karzStatus(k) !== "Approved") return fail("All three approvals are needed first");
    if (balanceOfAccount(account) < k.amount) return fail(`Not enough money in ${account}`);
    set((s) => ({
      ...s,
      karz: s.karz.map((x) => (x.id === id ? { ...x, disbursed: { date: today(), account } } : x)),
    }));
    return { ok: true };
  },
  repayKarz(id: string, amount: number): R {
    const lock = locked(today());
    if (lock) return lock;
    const k = load().karz.find((x) => x.id === id);
    if (!k || !k.disbursed) return fail("Loan not paid out yet");
    if (!money(amount) || amount > k.amount - karzPaid(k))
      return fail("Amount is more than what remains");
    set((s) => ({
      ...s,
      karz: s.karz.map((x) =>
        x.id === id ? { ...x, repayments: [...x.repayments, { date: today(), amount }] } : x,
      ),
    }));
    return { ok: true };
  },
};
