// Finance & Accounts from the old ERP: income, expenses, accounts (cash book), budget, Karz-e-Hassana.
// The school server owns the records: what is held here is read from it and kept in memory only, never
// in browser storage. Money only counts in the books after approval by someone other than the person
// who entered it; the server applies that rule.
import { createBrowserStore } from "./browser-store";
import { createIdMaker } from "./record-ids";
import { getFees, type Payment } from "./fee-store";
import { can, getEmployee, approvalCheck } from "./hr-store";
import { today } from "./dates";
import {
  createMoneyEntryFn,
  createTransferFn,
  decideMoneyEntryFn,
  listMoneyEntriesFn,
  listTransfersFn,
} from "./finance-entries.functions";
import {
  addFinanceHeadFn,
  listFinanceHeadsFn,
  setFinanceHeadActiveFn,
} from "./finance-heads.functions";
import { listClosedMonthsFn } from "./finance-month-close.functions";
import type { ExpenseHead, IncomeHead, NewHead } from "./finance-heads-rules";
import { expenseFromRow, incomeFromRow, transferFromRow } from "./finance-entry-sync";
import {
  loadFinanceStateFn,
  saveBudgetFn,
  submitBudgetFn,
  decideBudgetFn,
} from "./finance-state.functions";
import {
  addBillFn,
  addPettyLineFn,
  assignPettyFn,
  payBillFn,
  settlePettyFn,
} from "./finance-petty-bills.functions";
import { requestKarzFn, signKarzFn, disburseKarzFn, repayKarzFn } from "./finance-karz.functions";
import { setOpeningBalanceFn } from "./finance-opening.functions";
import { budgetLinesProblem } from "./finance-budget-rules";

export const ACCOUNTS = ["Cash", "Bank", "Other"] as const;
export type Account = (typeof ACCOUNTS)[number];
export type Approval = "Pending" | "Approved" | "Rejected";
export const accountOfMode = (mode: string): Account =>
  mode === "Cash" ? "Cash" : mode === "Bank" ? "Bank" : "Other";

export type { ExpenseHead, IncomeHead };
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
  decidedBy?: string | undefined;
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
  /** Employee ID of the person who decided each step. */
  signedBy?: Partial<Record<KarzStep, string>> | undefined;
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

/** Empty until the server answers. */
function seed(): State {
  return {
    seq: 100,
    reconciliations: [],
    closes: [],
    opening: { Cash: 0, Bank: 0, Other: 0 },
    incomeHeads: [],
    expenseHeads: [],
    incomes: [],
    expenses: [],
    transfers: [],
    petty: [],
    bills: [],
    budgets: [],
    karz: [],
  };
}

const store = createBrowserStore<State>({ key: "rooh-finance-store-v1", seed, memoryOnly: true });
export const useFinance = store.use;
export const getFinance = store.get;
const nextId = createIdMaker(store);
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
  s: State = store.get(),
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
export function balanceOfAccount(acc: Account, upTo = "9999-12-31", s: State = store.get()) {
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
/** Budgets, loans and payouts are decided by the Chairman (Super Admin) only. */
export const isFinalApprover = (role?: string) => role === "super_admin";
/** HR signs the HR step; the Chairman signs the Manager and Super Admin steps. */
export const canSignKarz = (role: string | undefined, step: KarzStep) =>
  step === "HR" ? role === "hr_admin" : isFinalApprover(role);

export function monthBounds(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  const [year, number] = month.split("-").map(Number);
  if (year === undefined || number === undefined) return null;
  return {
    from: `${month}-01`,
    to: `${month}-${new Date(Date.UTC(year, number, 0)).getUTCDate()}`,
  };
}
/** @deprecated Screens read month-end figures from the server (monthEndView). Used only by the deprecated closeMonth. */
export function monthSummary(
  month: string,
  s: State = store.get(),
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
  return store.get().closes.some((c) => date.slice(0, 7) <= c.month);
}
const PERIOD_CLOSED = "This accounting period is closed";
const locked = (date: string): R | null => (closedDate(date) ? fail(PERIOD_CLOSED) : null);
/** Why money cannot be entered on this date (null when it can). Every module that posts money asks this. */
export function entryDateError(date: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today())
    return "Choose a valid date, not in the future";
  return closedDate(date) ? PERIOD_CLOSED : null;
}
/** Date and amount together; other stores call it before they change their own records. */
export const postingError = (date: string, amount: number): string | null =>
  entryDateError(date) ?? (money(amount) ? null : "Amount must be more than 0");

export const finance = {
  /**
   * @deprecated Not used by any screen. Reconciliations are saved through saveReconciliationFn on the
   * server. Kept only for the browser-store tests that set up a closed period.
   */
  reconcile(input: Omit<Reconciliation, "id" | "book" | "difference" | "savedAt">): R {
    const employee = getEmployee(input.byId);
    if (!employee || !can(employee, "finance.close"))
      return fail("You do not have closing permission");
    const wrongDate = entryDateError(input.date);
    if (wrongDate) return fail(wrongDate);
    if (![input.statement, input.adjustment].every(Number.isFinite) || input.statement < 0)
      return fail("Enter valid balances");
    if (!input.note.trim()) return fail("Statement reference or cash-count note is required");
    const book = balanceOfAccount(input.account, input.date),
      difference = Math.round((input.statement + input.adjustment - book) * 100) / 100;
    const id = nextId("RC");
    store.set((s) => ({
      ...s,
      reconciliations: [
        { ...input, id, book, difference, savedAt: new Date().toISOString() },
        ...s.reconciliations,
      ],
    }));
    return { ok: true };
  },
  /**
   * @deprecated Not used by any screen. Month close runs on the server (closeMonthFn). Kept only for
   * the browser-store tests and closeJanuary2020 in test-helpers.ts.
   */
  closeMonth(month: string, byId: string): R {
    const employee = getEmployee(byId),
      bounds = monthBounds(month),
      s = store.get();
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
    store.set((x) => ({
      ...x,
      closes: [{ month, byId, closedAt: new Date().toISOString(), accounts }, ...x.closes],
    }));
    return { ok: true };
  },
  addIncome(i: Omit<Income, "id" | "status" | "checkedBy">): R {
    const refused = postingError(i.date, i.amount);
    if (refused) return fail(refused);
    const id = nextId("IN");
    store.set((s) => ({
      ...s,
      incomes: [{ ...i, id, status: "Pending", checkedBy: "" }, ...s.incomes],
    }));
    return { ok: true };
  },
  addExpense(e: Omit<Expense, "id" | "status" | "checkedBy">): R {
    const refused = postingError(e.date, e.amount);
    if (refused) return fail(refused);
    const id = nextId("EX");
    store.set((s) => ({
      ...s,
      expenses: [{ ...e, id, status: "Pending", checkedBy: "" }, ...s.expenses],
    }));
    return { ok: true };
  },
  /** Maker-checker: the person who entered it cannot approve it; expenses cannot overdraw the account. */
  decide(kind: "incomes" | "expenses", id: string, status: "Approved" | "Rejected", by: string): R {
    const s = store.get(),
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
    store.set((x) => ({
      ...x,
      [kind]: (x[kind] as (Income | Expense)[]).map((r) =>
        r.id === id ? { ...r, status, checkedBy: by } : r,
      ),
    }));
    return { ok: true };
  },
  addTransfer(t: Omit<Transfer, "id">): R {
    const refused = postingError(t.date, t.amount);
    if (refused) return fail(refused);
    if (t.from === t.to) return fail("Choose two different accounts");
    if (balanceOfAccount(t.from) < t.amount)
      return fail(`Only ৳${balanceOfAccount(t.from).toLocaleString("en-IN")} is in ${t.from}`);
    const id = nextId("TR");
    store.set((s) => ({ ...s, transfers: [{ ...t, id }, ...s.transfers] }));
    return { ok: true };
  },
};

// Counts writes that may have moved money. Balances on screen are read again when it changes.
let ledgerVersion = 0;
const ledgerListeners = new Set<() => void>();
export const ledgerWrites = {
  count: () => ledgerVersion,
  subscribe(listener: () => void) {
    ledgerListeners.add(listener);
    return () => void ledgerListeners.delete(listener);
  },
};
/** Also after a dropped connection: the server may have written before it was lost. */
function ledgerChanged() {
  ledgerVersion += 1;
  ledgerListeners.forEach((listener) => listener());
}

// ---------- Server-backed petty cash, bills, budgets, karz and opening balances ----------
// The server owns these rules and their locks. The browser sends the request, and after the server
// accepts it reloads the whole finance state from the server, so no row appears that the server did not
// save. The checks below only give the user the message early; the server decides.

// Whether the newest read failed. Until one succeeds again, the copy here may be out of date.
let financeReadFailed = false;
const financeListeners = new Set<() => void>();
function setFinanceReadFailed(failed: boolean) {
  financeReadFailed = failed;
  financeListeners.forEach((listener) => listener());
}
export const financeRead = {
  failed: () => financeReadFailed,
  subscribe(listener: () => void) {
    financeListeners.add(listener);
    return () => void financeListeners.delete(listener);
  },
};
let financeRequest = 0;
let newestFinanceRead: Promise<R> = Promise.resolve({ ok: true });

/** Reload petty cash, bills, budgets, karz and opening balances from the server. */
export function loadServerFinance(): Promise<R> {
  newestFinanceRead = readServerFinance(++financeRequest);
  return newestFinanceRead;
}

/** An answer that a newer request has overtaken is dropped, and reports what the newer one gets. */
async function readServerFinance(request: number): Promise<R> {
  try {
    const s = await loadFinanceStateFn();
    if (request !== financeRequest) return newestFinanceRead;
    store.set((cur) => ({
      ...cur,
      opening: s.opening,
      petty: s.petty,
      bills: s.bills,
      budgets: s.budgets,
      karz: s.karz,
    }));
    setFinanceReadFailed(false);
    return { ok: true };
  } catch (e) {
    if (request !== financeRequest) return newestFinanceRead;
    setFinanceReadFailed(true);
    return fail(messageOf(e));
  }
}

type WriteResult = { ok: true } | { ok: false; message: string };

/**
 * Run one server write, then reload the state whatever the answer: a refusal often means the copy here
 * is behind, and a dropped connection may have written. A failed reload hides the old figures.
 */
async function writeThenReload(write: () => Promise<WriteResult>): Promise<R> {
  let result: WriteResult;
  try {
    result = await write();
  } catch (e) {
    await loadServerFinance();
    return fail(messageOf(e));
  } finally {
    ledgerChanged();
  }
  await loadServerFinance();
  return result.ok ? { ok: true } : fail(result.message);
}

// Idempotency keys: one key per identical pending request. A retry of the same request after a dropped
// connection sends the same key, so the server writes it once. The key is dropped once the server has
// answered (ok or refused): a refused request wrote nothing, so the next attempt may use a fresh key.
const pendingKeys = new Map<string, string>();
export function keyFor(fingerprint: string): string {
  const known = pendingKeys.get(fingerprint);
  if (known) return known;
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const key = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  pendingKeys.set(fingerprint, key);
  return key;
}
/** Forget a key once its request was answered (ok or refused). */
export function releaseKey(fingerprint: string): void {
  pendingKeys.delete(fingerprint);
}

export async function assignPetty(p: {
  empId: string;
  date: string;
  assigned: number;
}): Promise<R> {
  const refused = postingError(p.date, p.assigned);
  if (refused) return fail(refused);
  const data = { empId: p.empId, day: p.date, assigned: p.assigned };
  const fingerprint = "petty-assign|" + JSON.stringify(data);
  return writeThenReload(async () => {
    const r = await assignPettyFn({ data: { ...data, idempotencyKey: keyFor(fingerprint) } });
    pendingKeys.delete(fingerprint);
    return r;
  });
}

export async function addPettyLine(advanceId: string, l: PettyLine): Promise<R> {
  const refused = postingError(l.date, l.amount);
  if (refused) return fail(refused);
  const data = { advanceId, day: l.date, description: l.description, amount: l.amount };
  const fingerprint = "petty-line|" + JSON.stringify(data);
  return writeThenReload(async () => {
    const r = await addPettyLineFn({ data: { ...data, idempotencyKey: keyFor(fingerprint) } });
    pendingKeys.delete(fingerprint);
    return r;
  });
}

export async function settlePetty(advanceId: string): Promise<R> {
  return writeThenReload(() => settlePettyFn({ data: { advanceId } }));
}

export async function addBill(b: {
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
}): Promise<R> {
  const refused = postingError(b.date, b.amount);
  if (refused) return fail(refused);
  return writeThenReload(() =>
    addBillFn({
      data: {
        poNo: b.poNo,
        supplier: b.supplier,
        contact: b.contact,
        billNo: b.billNo,
        day: b.date,
        amount: b.amount,
        notes: b.notes ?? "",
        head: b.head ?? "",
        summary: b.summary ?? "",
        file: b.file ?? null,
      },
    }),
  );
}

export async function payBill(id: string, from: Account): Promise<R> {
  return writeThenReload(() => payBillFn({ data: { id, from } }));
}

export async function saveBudget(b: {
  id?: string | undefined;
  program: string;
  guests: number;
  campus: string;
  date: string;
  lines: BudgetLine[];
  /** true = save and send for approval in one step; false = keep as Draft. */
  submit: boolean;
}): Promise<R> {
  const refused = budgetLinesProblem(b.lines);
  if (refused) return fail(refused);
  const data = {
    id: b.id,
    program: b.program,
    guests: b.guests,
    campus: b.campus,
    day: b.date,
    lines: b.lines,
  };
  const fingerprint = "budget-save|" + JSON.stringify(data);
  return writeThenReload(async () => {
    const saved = await saveBudgetFn({
      data: b.id ? data : { ...data, idempotencyKey: keyFor(fingerprint) },
    });
    // The key is kept while a saved draft still has to be sent, so a retry finds that draft.
    if (!saved.ok || !b.submit) {
      pendingKeys.delete(fingerprint);
      return saved;
    }
    if (!saved.id) return { ok: false, message: "Budget saved but could not be submitted" };
    const alreadySent = saved.status !== undefined && saved.status !== "Draft";
    const sent = alreadySent ? saved : await submitBudgetFn({ data: { id: saved.id } });
    if (sent.ok) pendingKeys.delete(fingerprint);
    return sent;
  });
}

export async function submitBudget(id: string): Promise<R> {
  return writeThenReload(() => submitBudgetFn({ data: { id } }));
}

/** Maker-checker is enforced on the server; this is the Chairman's approve or reject. */
export async function decideBudget(id: string, decision: "Approved" | "Rejected"): Promise<R> {
  return writeThenReload(() => decideBudgetFn({ data: { id, decision } }));
}

export async function requestKarz(k: {
  empId: string;
  designation: string;
  date: string;
  reason: string;
  amount: number;
  months: number;
  session: string;
}): Promise<R> {
  if (!money(k.amount) || k.amount > 500000) return fail("Amount must be between ৳1 and ৳5,00,000");
  if (!Number.isInteger(k.months) || k.months < 1 || k.months > 36)
    return fail("Return period must be 1–36 months");
  return writeThenReload(() =>
    requestKarzFn({
      data: {
        empId: k.empId,
        designation: k.designation,
        day: k.date,
        reason: k.reason,
        amount: k.amount,
        months: k.months,
        session: k.session,
      },
    }),
  );
}

export async function signKarz(
  loanId: string,
  step: KarzStep,
  decision: "Approved" | "Rejected",
): Promise<R> {
  return writeThenReload(() => signKarzFn({ data: { loanId, step, decision } }));
}

export async function disburseKarz(loanId: string, account: Account): Promise<R> {
  return writeThenReload(() => disburseKarzFn({ data: { loanId, account } }));
}

/** Chairman sets an account's one-time opening balance. The server enforces the rule and the role. */
export async function setOpeningBalance(p: {
  account: Account;
  amount: number;
  asOf: string;
}): Promise<R> {
  return writeThenReload(() => setOpeningBalanceFn({ data: p }));
}

export async function repayKarz(loanId: string, amount: number): Promise<R> {
  const fingerprint = "karz-repay|" + JSON.stringify({ loanId, amount });
  return writeThenReload(async () => {
    const r = await repayKarzFn({
      data: { loanId, amount, idempotencyKey: keyFor(fingerprint) },
    });
    pendingKeys.delete(fingerprint);
    return r;
  });
}

// ---------- Server-backed income, expense and transfer entries ----------
// These replace the browser-only add/decide calls for the three lists above. The server checks the
// permission, the maker ≠ checker rule, the approval limit and the closed-month rule; the browser
// checks the same date and amount rules first so the user gets the message without a round trip.
// The browser copy is refreshed from the server after every change.

const messageOf = (e: unknown): string =>
  e instanceof Error ? e.message : "The school server could not be reached. Please try again.";

// Whether the newest read of the entries and heads failed.
let entriesReadFailed = false;
const entriesListeners = new Set<() => void>();
function setEntriesReadFailed(failed: boolean) {
  entriesReadFailed = failed;
  entriesListeners.forEach((listener) => listener());
}
export const entriesRead = {
  failed: () => entriesReadFailed,
  subscribe(listener: () => void) {
    entriesListeners.add(listener);
    return () => void entriesListeners.delete(listener);
  },
};
let entriesRequest = 0;
let newestEntriesRead: Promise<R> = Promise.resolve({ ok: true });

/**
 * Closed months from the server, for the early "period is closed" message. A failed read leaves the
 * list as it was: the server refuses a closed month on every write anyway.
 */
export async function loadServerCloses(): Promise<void> {
  try {
    const months = await listClosedMonthsFn();
    store.set((s) => ({
      ...s,
      closes: months.map((month) => ({ month, byId: "", closedAt: "", accounts: [] })),
    }));
  } catch {
    // Nothing to show: this is only an early warning.
  }
}

/** Reload incomes, expenses, transfers, heads and closed months from the server. */
export function loadServerEntries(): Promise<R> {
  newestEntriesRead = readServerEntries(++entriesRequest);
  void loadServerCloses();
  return newestEntriesRead;
}

/** An answer that a newer request has overtaken is dropped, and reports what the newer one gets. */
async function readServerEntries(request: number): Promise<R> {
  try {
    const [income, expense, transfers, heads] = await Promise.all([
      listMoneyEntriesFn({ data: { kind: "income" } }),
      listMoneyEntriesFn({ data: { kind: "expense" } }),
      listTransfersFn(),
      listFinanceHeadsFn(),
    ]);
    if (request !== entriesRequest) return newestEntriesRead;
    store.set((s) => ({
      ...s,
      incomes: income.map(incomeFromRow),
      expenses: expense.map(expenseFromRow),
      transfers: transfers.map(transferFromRow),
      incomeHeads: heads.income,
      expenseHeads: heads.expense,
    }));
    setEntriesReadFailed(false);
    return { ok: true };
  } catch (e) {
    if (request !== entriesRequest) return newestEntriesRead;
    setEntriesReadFailed(true);
    return fail(messageOf(e));
  }
}

/** One head write, then a reload whatever the answer. */
async function writeHead(write: () => Promise<WriteResult>): Promise<R> {
  try {
    const r = await write();
    await loadServerEntries();
    return r.ok ? { ok: true } : fail(r.message);
  } catch (e) {
    await loadServerEntries();
    return fail(messageOf(e));
  }
}

export const addFinanceHead = (h: NewHead): Promise<R> =>
  writeHead(() =>
    addFinanceHeadFn({
      data: { ...h, type: h.type as "Student" | "General" | "OPEX" | "CAPEX" },
    }),
  );

export const setFinanceHeadActive = (id: string, active: boolean): Promise<R> =>
  writeHead(() => setFinanceHeadActiveFn({ data: { id, active } }));

/** Pass a stable key when a retry must write the same row once (e.g. a posting made by another module). */
export async function submitServerIncome(
  i: Omit<Income, "id" | "status" | "checkedBy" | "byId">,
  idempotencyKey?: string,
): Promise<R> {
  const refused = postingError(i.date, i.amount);
  if (refused) return fail(refused);
  const data = {
    kind: "income" as const,
    day: i.date,
    account: i.account,
    head: i.head,
    studentId: i.studentId,
    description: i.note,
    amount: i.amount,
    qty: i.qty,
    campus: i.campus,
    note: i.note,
    receivedBy: i.receivedBy,
  };
  const fingerprint = "money-income|" + JSON.stringify(data);
  try {
    const r = await createMoneyEntryFn({
      data: { ...data, idempotencyKey: idempotencyKey ?? keyFor(fingerprint) },
    });
    pendingKeys.delete(fingerprint);
    if (!r.ok) return fail(r.message);
    await loadServerEntries();
    return { ok: true };
  } catch (e) {
    return fail(messageOf(e));
  } finally {
    ledgerChanged();
  }
}

export async function submitServerExpense(
  e: Omit<Expense, "id" | "status" | "checkedBy" | "byId">,
  idempotencyKey?: string,
): Promise<R> {
  const refused = postingError(e.date, e.amount);
  if (refused) return fail(refused);
  const data = {
    kind: "expense" as const,
    day: e.date,
    account: e.account,
    head: e.head,
    studentId: "",
    description: e.description,
    amount: e.amount,
    campus: e.campus,
    subHead: e.subHead,
    expenseType: e.type,
    payee: e.to,
  };
  const fingerprint = "money-expense|" + JSON.stringify(data);
  try {
    const r = await createMoneyEntryFn({
      data: { ...data, idempotencyKey: idempotencyKey ?? keyFor(fingerprint) },
    });
    pendingKeys.delete(fingerprint);
    if (!r.ok) return fail(r.message);
    await loadServerEntries();
    return { ok: true };
  } catch (err) {
    return fail(messageOf(err));
  } finally {
    ledgerChanged();
  }
}

/** Approve or reject a Pending income or expense. The server decides the maker ≠ checker rule. */
export async function decideServerEntry(id: string, status: "Approved" | "Rejected"): Promise<R> {
  try {
    const r = await decideMoneyEntryFn({ data: { id, decision: status } });
    if (!r.ok) return fail(r.message);
    await loadServerEntries();
    return { ok: true };
  } catch (e) {
    return fail(messageOf(e));
  } finally {
    ledgerChanged();
  }
}

export async function submitServerTransfer(t: Omit<Transfer, "id" | "byId">): Promise<R> {
  const refused = postingError(t.date, t.amount);
  if (refused) return fail(refused);
  if (t.from === t.to) return fail("Choose two different accounts");
  const data = { day: t.date, from: t.from, to: t.to, amount: t.amount, note: t.note };
  const fingerprint = "transfer|" + JSON.stringify(data);
  try {
    const r = await createTransferFn({ data: { ...data, idempotencyKey: keyFor(fingerprint) } });
    pendingKeys.delete(fingerprint);
    if (!r.ok) return fail(r.message);
    await loadServerEntries();
    return { ok: true };
  } catch (e) {
    return fail(messageOf(e));
  } finally {
    ledgerChanged();
  }
}
