// Finance & Accounts pages (income, expenses, accounts, budget, Karz-e-Hassana). Same blocks as every section.
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useBranches } from "@/lib/branches-client";
import { toast } from "sonner";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Landmark,
  Plus,
  Trash2,
  Wallet,
} from "lucide-react";
import { ModulePage } from "./ModulePage";
import { Card, PageHeader, Pill, StatCard } from "./ui";
import { RequirePerm } from "./RequirePerm";
import { useEmployeeCtx } from "./context";
import { DataTable, FilterSelect, GhostBtn, PrintBtn, inputCls } from "./forms";
import { DateField } from "./DateField";
import { EmpCell } from "./hr-ui";
import { StudentIdLink } from "./StudentId";
import { useEmployee } from "@/lib/session";
import { approvalCheck, can as can_, permsOf, useEmployeeName, useHR } from "@/lib/hr-store";
import { listStaffDirectoryFn } from "@/lib/staff-directory.functions";
import { karzHrQueueFn, signKarzFn } from "@/lib/finance-karz.functions";
import type { KarzHrRow } from "@/lib/finance-karz.server";
import { CURRENT_SESSION, fullName, useStudents } from "@/lib/student-store";
import { refreshPayees, usePayees } from "@/lib/ops-client";
import { fmtDate, taka } from "@/lib/portal-data";
import { amountInWords, printPad } from "@/lib/print-pad";
import {
  ACCOUNTS,
  KARZ_STEPS,
  budgetTotal,
  canSignKarz,
  isFinalApprover,
  karzPaid,
  karzStatus,
  pettySpent,
  useFinance,
  type Account,
  type BudgetLine,
  type Karz,
  type Expense,
  type Income,
  type LedgerRow,
} from "@/lib/finance-store";
import { useEntriesLoad } from "@/lib/finance-entries-client";
import { checkBill, type BillCheckResult } from "@/lib/bill-check";
import {
  assignPetty,
  addBill,
  addPettyLine,
  decideBudget,
  decideServerEntry,
  disburseKarz,
  financeRead,
  ledgerWrites,
  addFinanceHead,
  setFinanceHeadActive,
  loadServerFinance,
  payBill,
  repayKarz,
  setOpeningBalance,
  requestKarz,
  saveBudget,
  settlePetty,
  signKarz,
  submitBudget,
  submitServerExpense,
  submitServerIncome,
  submitServerTransfer,
} from "@/lib/finance-store";
import { today } from "@/lib/dates";
import { loadCashBookFn, loadFeeLinesFn, loadLedgerRangeFn } from "@/lib/finance-ledger.functions";
import { cashSourceLabel, summaryByHead, type CashBookRow } from "@/lib/finance-ledger-rules";

export function FinancePage(props: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <ModulePage
      perm="module.finance"
      section="finance"
      sectionLabel="Finance & Accounts"
      {...props}
    />
  );
}
export const lbl = "block space-y-1.5 text-xs font-semibold text-muted-foreground";
export const btn =
  "h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground transition hover:opacity-90 disabled:opacity-50";
export const tone = (s: string) =>
  (["Approved", "Paid", "Closed", "Settled"].includes(s)
    ? "success"
    : ["Rejected"].includes(s)
      ? "danger"
      : ["Running", "Submitted"].includes(s)
        ? "info"
        : "brand") as "success" | "danger" | "info" | "brand";
export const FINANCE_FAILED =
  "Petty cash, bills, budgets and Karz could not be loaded from the server. Nothing is shown until they load. Try again.";

/** Reads petty cash, bills, budgets and Karz each time a page opens. The browser copy is not shown first. */
function useServerFinance() {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const laterReadFailed = useSyncExternalStore(
    financeRead.subscribe,
    financeRead.failed,
    () => false,
  );
  const load = useCallback(async () => {
    setState("loading");
    const r = await loadServerFinance();
    setState(r.ok ? "ready" : "failed");
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { state: state === "ready" && laterReadFailed ? "failed" : state, load };
}

/** Shows its children only with figures the server has just sent. */
function ServerFinance({ children }: { children: ReactNode }) {
  const { state, load } = useServerFinance();
  if (state === "failed")
    return <ServerDataNotice message={FINANCE_FAILED} onRetry={() => void load()} />;
  if (state === "loading")
    return (
      <Card>
        <p className="text-sm text-muted-foreground">Loading from the school server…</p>
      </Card>
    );
  return <>{children}</>;
}

const ENTRIES_FAILED =
  "Income, expenses, transfers and heads could not be loaded from the server. Nothing is shown until they load. Try again.";

/** Shows its children only with entries and heads the server has just sent. */
function ServerEntries({ children }: { children: ReactNode }) {
  const { state, load } = useEntriesLoad();
  if (state === "failed")
    return <ServerDataNotice message={ENTRIES_FAILED} onRetry={() => void load()} />;
  if (state === "loading")
    return (
      <Card>
        <p className="text-sm text-muted-foreground">Loading from the school server…</p>
      </Card>
    );
  return <>{children}</>;
}

const STAFF_FAILED = "The staff list could not be loaded from the server. Try again.";

/**
 * People who can receive petty cash. A role that may read the server's staff directory gets it from
 * there; the Accounts roles may not, so they still see the staff list this browser holds.
 */
function usePettyStaff() {
  const me = useEmployeeCtx(),
    rolePerms = useHR((s) => s.rolePerms),
    local = useHR((s) => s.employees);
  const fromServer = permsOf(me, { rolePerms }).includes("staff.view");
  const [server, setServer] = useState<{ id: string; name: string }[] | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    if (!fromServer) return;
    setFailed(false);
    try {
      const rows = await listStaffDirectoryFn();
      setServer(rows.map((r) => ({ id: r.record.id, name: r.record.name })));
    } catch {
      setServer(null);
      setFailed(true);
    }
  }, [fromServer]);
  useEffect(() => {
    void load();
  }, [load]);
  return {
    staff: fromServer ? (server ?? []) : local.map((e) => ({ id: e.id, name: e.name })),
    loading: fromServer && server === null && !failed,
    failed,
    load,
  };
}

export const ok = (r: { ok: boolean; error?: string }, msg: string) => {
  if (!r.ok) {
    toast.error(r.error ?? "Could not save");
    return false;
  }
  toast.success(msg);
  return true;
};
const okAsync = async (p: Promise<{ ok: boolean; error?: string }>, msg: string) =>
  ok(await p, msg);
const firstOfMonth = () => today().slice(0, 8) + "01";

export function Sel({
  label,
  value,
  onChange,
  options,
  placeholder = "Select",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly (string | { value: string; label: string })[];
  placeholder?: string;
}) {
  return (
    <label className={lbl}>
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputCls}
        aria-label={label}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) =>
          typeof o === "string" ? (
            <option key={o}>{o}</option>
          ) : (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ),
        )}
      </select>
    </label>
  );
}
export function Txt({
  label,
  value,
  onChange,
  max = 120,
  type = "text",
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max?: number;
  type?: string;
  placeholder?: string;
}) {
  return (
    <label className={lbl}>
      {label}
      <input
        type={type}
        inputMode={type === "number" ? "decimal" : undefined}
        min={type === "number" ? 0 : undefined}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.slice(0, max))}
        className={inputCls}
      />
    </label>
  );
}
export function Sure({ v, set }: { v: boolean; set: (b: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm">
      <input
        type="checkbox"
        checked={v}
        onChange={(e) => set(e.target.checked)}
        className="size-5 accent-[var(--color-brand)]"
      />
      Are you sure to submit?
    </label>
  );
}
function Range({
  from,
  to,
  setFrom,
  setTo,
  children,
}: {
  from: string;
  to: string;
  setFrom: (v: string) => void;
  setTo: (v: string) => void;
  children?: ReactNode;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-4 print:hidden">
      <DateField label="From" value={from} onChange={setFrom} />
      <DateField label="To" value={to} onChange={setTo} />
      {children}
    </div>
  );
}
export function useCampuses() {
  const { branches } = useBranches();
  return branches.flatMap((x) =>
    x.buildings.length > 1 ? x.buildings.map((bl) => `${x.name} · ${bl.name}`) : [x.name],
  );
}
/** The chosen campus: the first one until another is picked (the list arrives from the server). */
export function useCampusChoice() {
  const campuses = useCampuses();
  const [picked, setCampus] = useState("");
  return { campuses, campus: picked || (campuses[0] ?? ""), setCampus };
}

/** Balance cards for Cash / Bank / Other. */
/** Cash book rows in the shape the ledger table and balances use. Built only from server rows. */
export function cashBookRows(book: CashBookRow[]): LedgerRow[] {
  return book.map((r) => ({
    date: r.day,
    ref: r.sourceId,
    particular: r.head,
    account: r.account as Account,
    inAmt: r.direction === "in" ? r.amount : 0,
    outAmt: r.direction === "out" ? r.amount : 0,
    source: cashSourceLabel(r.sourceType, r.direction),
  }));
}

/** Account balances from the server's ledger. Shows "—" until the server answers; never an old figure. */
export function BalanceCards() {
  const { rows: book, error, load } = useCashBook();
  const all = useMemo(() => cashBookRows(book ?? []), [book]);
  if (error) return <ServerDataNotice message={error} onRetry={load} />;
  const bal = (a: Account) =>
    book === null
      ? "—"
      : taka(all.filter((r) => r.account === a).reduce((b, r) => b + r.inAmt - r.outAmt, 0));
  const icons = { Cash: Wallet, Bank: Landmark, Other: Banknote } as const;
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {ACCOUNTS.map((a) => (
        <StatCard
          key={a}
          icon={icons[a]}
          label={`${a} balance`}
          value={bal(a)}
          tone={a === "Cash" ? "brand" : "default"}
        />
      ))}
    </div>
  );
}

// ===================== Heads =====================
export function IncomeHeadsPage() {
  const heads = useFinance((s) => s.incomeHeads);
  const [name, setName] = useState(""),
    [type, setType] = useState(""),
    [price, setPrice] = useState(""),
    [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const add = async () => {
    if (busy) return;
    if (!name.trim() || !type) return void toast.error("Write the head name and choose its type");
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    setBusy(true);
    const r = await addFinanceHead({
      kind: "income",
      name: name.trim(),
      parent: "",
      type,
      price: Math.max(0, Number(price) || 0),
    });
    setBusy(false);
    if (ok(r, "Income head added")) {
      setName("");
      setPrice("");
      setSure(false);
    }
  };
  return (
    <FinancePage
      title="Income Head"
      subtitle="Categories for money the school receives. Student heads can carry a default price."
    >
      <ServerEntries>
        <Card title="Add income head">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Txt label="Income head *" value={name} onChange={setName} max={60} />
              <Sel
                label="Income type *"
                value={type}
                onChange={setType}
                options={["Student", "General"]}
              />
              <Txt
                label="Default price (৳)"
                type="number"
                value={price}
                onChange={setPrice}
                max={8}
              />
            </div>
            <Sure v={sure} set={setSure} />
            <button type="button" onClick={add} className={btn}>
              Add
            </button>
          </div>
        </Card>
        <Card title={`Income heads (${heads.length})`}>
          <DataTable
            rowKey={(h) => h.id}
            rows={heads}
            cols={[
              {
                label: "Head",
                cell: (h) => <b className="text-primary">{h.name}</b>,
                primary: true,
              },
              { label: "Type", cell: (h) => h.type },
              { label: "Default price", cell: (h) => (h.price ? taka(h.price) : "—") },
              {
                label: "Status",
                cell: (h) => (
                  <Pill tone={h.active ? "success" : "neutral"}>
                    {h.active ? "Active" : "Inactive"}
                  </Pill>
                ),
              },
              {
                label: "Action",
                cell: (h) => (
                  <GhostBtn
                    onClick={() =>
                      void okAsync(setFinanceHeadActive(h.id, !h.active), "Income head updated")
                    }
                  >
                    {h.active ? "Deactivate" : "Activate"}
                  </GhostBtn>
                ),
              },
            ]}
          />
        </Card>
      </ServerEntries>
    </FinancePage>
  );
}

export function ExpenseHeadsPage() {
  const heads = useFinance((s) => s.expenseHeads);
  const parents = heads.filter((h) => !h.parent).map((h) => h.name);
  const [name, setName] = useState(""),
    [isSub, setSub] = useState(false),
    [parent, setParent] = useState(""),
    [type, setType] = useState(""),
    [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const add = async () => {
    if (busy) return;
    if (!name.trim() || !type || (isSub && !parent))
      return void toast.error("Fill head name, type and parent head");
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    setBusy(true);
    const r = await addFinanceHead({
      kind: "expense",
      name: name.trim(),
      parent: isSub ? parent : "",
      type,
      price: 0,
    });
    setBusy(false);
    if (ok(r, "Expense head added")) {
      setName("");
      setSure(false);
    }
  };
  return (
    <FinancePage
      title="Expense Head"
      subtitle="OPEX = running costs, CAPEX = assets. Sub-heads sit under a parent head."
    >
      <ServerEntries>
        <Card title="Add expense head">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Txt label="Expense head *" value={name} onChange={setName} max={60} />
              <Sel
                label="Expense type *"
                value={type}
                onChange={setType}
                options={["OPEX", "CAPEX"]}
              />
              {isSub && (
                <Sel label="Parent head *" value={parent} onChange={setParent} options={parents} />
              )}
            </div>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={isSub}
                onChange={(e) => setSub(e.target.checked)}
                className="size-5 accent-[var(--color-brand)]"
              />
              Add as sub expense head
            </label>
            <Sure v={sure} set={setSure} />
            <button type="button" onClick={add} className={btn}>
              Add
            </button>
          </div>
        </Card>
        <Card title={`Expense heads (${heads.length})`}>
          <DataTable
            rowKey={(h) => h.id}
            rows={[...heads].sort(
              (a, b) =>
                (a.parent || a.name).localeCompare(b.parent || b.name) ||
                a.parent.length - b.parent.length,
            )}
            cols={[
              {
                label: "Head",
                cell: (h) => (
                  <b className={h.parent ? "pl-4 text-muted-foreground" : "text-primary"}>
                    {h.parent ? `↳ ${h.name}` : h.name}
                  </b>
                ),
                primary: true,
              },
              { label: "Parent", cell: (h) => h.parent || "—" },
              {
                label: "Type",
                cell: (h) => <Pill tone={h.type === "CAPEX" ? "info" : "neutral"}>{h.type}</Pill>,
              },
              {
                label: "Status",
                cell: (h) => (
                  <Pill tone={h.active ? "success" : "neutral"}>
                    {h.active ? "Active" : "Inactive"}
                  </Pill>
                ),
              },
              {
                label: "Action",
                cell: (h) => (
                  <GhostBtn
                    onClick={() =>
                      void okAsync(setFinanceHeadActive(h.id, !h.active), "Expense head updated")
                    }
                  >
                    {h.active ? "Deactivate" : "Activate"}
                  </GhostBtn>
                ),
              },
            ]}
          />
        </Card>
      </ServerEntries>
    </FinancePage>
  );
}

// ===================== Income =====================
export function IncomeEntryPage({ kind }: { kind: "Student" | "General" }) {
  const me = useEmployee(),
    campuses = useCampuses();
  const heads = useFinance((s) => s.incomeHeads).filter((h) => h.type === kind && h.active);
  const list = useFinance((s) => s.incomes).filter((i) => i.kind === kind);
  const students = useStudents((s) => s.students);
  const [date, setDate] = useState(today()),
    [head, setHead] = useState(""),
    [sid, setSid] = useState(""),
    [qty, setQty] = useState("1"),
    [amount, setAmount] = useState("");
  const [account, setAccount] = useState<string>("Cash"),
    { campus, setCampus } = useCampusChoice(),
    [note, setNote] = useState(""),
    [by, setBy] = useState(""),
    [sure, setSure] = useState(false),
    [q, setQ] = useState("");
  const stu = students.find((s) => s.id === sid.trim().toUpperCase());
  const pickHead = (h: string) => {
    setHead(h);
    const p = heads.find((x) => x.name === h)?.price;
    if (p) setAmount(String(p * (Number(qty) || 1)));
  };
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!me || busy) return;
    if (!head || !account) return void toast.error("Choose income head and payment mode");
    if (kind === "Student" && !stu) return void toast.error("Enter a valid Student ID");
    const n = Number(qty);
    if (!Number.isInteger(n) || n < 1) return void toast.error("Quantity must be 1 or more");
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    setBusy(true);
    const r = await submitServerIncome({
      kind,
      date,
      head,
      studentId: stu?.id ?? "",
      qty: n,
      amount: Number(amount),
      account: account as Account,
      campus,
      note: note.trim(),
      receivedBy: by.trim() || me.name,
    });
    setBusy(false);
    if (ok(r, "Income added — waiting for approval")) {
      setSid("");
      setAmount("");
      setNote("");
      setSure(false);
    }
  };
  const rows = list.filter((i) =>
    `${i.id} ${i.head} ${i.studentId} ${i.note}`.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <FinancePage
      title={kind === "Student" ? "Student Income" : "General Income"}
      subtitle={
        kind === "Student"
          ? "Diary, ID card, cap and other items sold to a student — saved on the Student ID."
          : "Donations, rent and other income not tied to a student."
      }
    >
      <ServerEntries>
        <Card title="Add income">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
              <DateField label="Date" value={date} onChange={setDate} />
              <Sel
                label="Income head *"
                value={head}
                onChange={pickHead}
                options={heads.map((h) => h.name)}
              />
              {kind === "Student" && (
                <label className={lbl}>
                  Student ID *
                  <input
                    value={sid}
                    onChange={(e) => setSid(e.target.value.slice(0, 20))}
                    placeholder="RIS-2026-001"
                    className={`${inputCls} font-mono uppercase`}
                  />
                  {sid && (
                    <span className={stu ? "text-success" : "text-destructive"}>
                      {stu
                        ? `${fullName(stu)} · ${stu.className} ${stu.section}`
                        : "No student with this ID"}
                    </span>
                  )}
                </label>
              )}
              {kind === "Student" && (
                <Txt label="Qty" type="number" value={qty} onChange={setQty} max={4} />
              )}
              {kind === "General" && <Txt label="Received by" value={by} onChange={setBy} />}
              <Sel
                label="Payment mode *"
                value={account}
                onChange={setAccount}
                options={ACCOUNTS}
                placeholder=""
              />
              <Sel
                label="Campus"
                value={campus}
                onChange={setCampus}
                options={campuses}
                placeholder=""
              />
              <Txt
                label="Amount (৳) *"
                type="number"
                value={amount}
                onChange={setAmount}
                max={10}
              />
              <Txt label="Note" value={note} onChange={setNote} />
            </div>
            <Sure v={sure} set={setSure} />
            <button type="button" onClick={submit} className={btn}>
              Add
            </button>
          </div>
        </Card>
        <Card
          title={`Entries (${rows.length})`}
          action={
            <input
              value={q}
              onChange={(e) => setQ(e.target.value.slice(0, 40))}
              placeholder="Search…"
              aria-label="Search income"
              className={`${inputCls} w-48`}
            />
          }
        >
          <DataTable
            rowKey={(i) => i.id}
            rows={rows}
            cols={[
              {
                label: "Head",
                cell: (i) => (
                  <span>
                    <b className="text-primary">{i.head}</b>
                    <span className="block font-mono text-xs text-muted-foreground">{i.id}</span>
                  </span>
                ),
                primary: true,
              },
              ...(kind === "Student"
                ? [
                    {
                      label: "Student ID",
                      cell: (i: Income) => <StudentIdLink id={i.studentId} />,
                    },
                    { label: "Qty", cell: (i: Income) => i.qty },
                  ]
                : [{ label: "Received by", cell: (i: Income) => i.receivedBy }]),
              { label: "Date", cell: (i) => fmtDate(i.date) },
              { label: "Campus", cell: (i) => i.campus },
              { label: "Mode", cell: (i) => i.account },
              { label: "Amount", cell: (i) => <b>{taka(i.amount)}</b> },
              { label: "Status", cell: (i) => <Pill tone={tone(i.status)}>{i.status}</Pill> },
            ]}
          />
        </Card>
      </ServerEntries>
    </FinancePage>
  );
}

/** Official 4-signature voucher on the school pad (Prepared / Checked / Verified / Approved). */
function printVoucher(
  kind: "incomes" | "expenses",
  r: Income | Expense,
  nm: (id: string) => string,
) {
  const ex = kind === "expenses" ? (r as Expense) : null,
    inc = kind === "incomes" ? (r as Income) : null;
  printPad({
    title: ex ? "Expense / Payment Voucher" : "Income / Receipt Voucher",
    subtitle: `Voucher No: ${r.id} · Date: ${fmtDate(r.date)}`,
    tables: [
      [
        ["Field", "Details"],
        ["Head", ex ? `${ex.head}${ex.subHead ? ` / ${ex.subHead}` : ""}` : inc!.head],
        [ex ? "Paid to" : "Received from", ex ? ex.to : inc!.studentId || inc!.receivedBy || "—"],
        ["Description", (ex ? ex.description : inc!.note) || "—"],
        ["Campus", r.campus],
        ["Payment mode", r.account],
        ["Amount", taka(r.amount)],
        ["In words", amountInWords(r.amount)],
        ["Status", r.status],
        ["Entered by", nm(r.byId)],
      ],
    ],
    signatures: ["Prepared By", "Checked By", "Verified By (Principal)", "Approved By (MD)"],
  });
}

function ApproveTable<T extends Income | Expense>({
  kind,
  rows,
}: {
  kind: "incomes" | "expenses";
  rows: T[];
}) {
  const me = useEmployee();
  const nm = useEmployeeName();
  useHR((s) => s.financeLimit);
  const can = !!me && can_(me, "finance.approve");
  const decide = async (r: T, s: "Approved" | "Rejected") => {
    if (!me) return;
    const block = s === "Approved" ? approvalCheck(me, r.amount) : null;
    if (block) {
      toast.error(block);
      return;
    }
    // The server checks maker ≠ checker, the approval limit and the overdraw rule.
    ok(await decideServerEntry(r.id, s), s);
  };
  return (
    <DataTable
      rowKey={(r) => r.id}
      rows={rows}
      empty="Nothing waiting"
      cols={[
        {
          label: "Entry",
          cell: (r) => (
            <span>
              <b className="text-primary">{"head" in r ? (r as Expense).subHead || r.head : ""}</b>
              <span className="block text-xs text-muted-foreground">
                {"kind" in r
                  ? `${(r as Income).kind}${(r as Income).studentId ? ` · ${(r as Income).studentId}` : ""}`
                  : `To ${(r as Expense).to}`}{" "}
                · {r.id}
              </span>
            </span>
          ),
          primary: true,
        },
        {
          label: "Description",
          cell: (r) =>
            ("description" in r ? (r as Expense).description : (r as Income).note) || "—",
        },
        { label: "Date", cell: (r) => fmtDate(r.date) },
        { label: "Campus", cell: (r) => r.campus },
        { label: "Mode", cell: (r) => r.account },
        { label: "Amount", cell: (r) => <b>{taka(r.amount)}</b> },
        { label: "Entered by", cell: (r) => nm(r.byId) },
        {
          label: "Approve",
          cell: (r) =>
            r.status !== "Pending" ? (
              <span>
                <Pill tone={tone(r.status)}>{r.status}</Pill>
                <span className="block text-xs text-muted-foreground">{nm(r.checkedBy)}</span>
              </span>
            ) : !can ? (
              <Pill>Pending</Pill>
            ) : r.byId === me?.id ? (
              <span className="text-xs text-muted-foreground">Needs another approver</span>
            ) : (
              <span className="flex gap-1">
                <GhostBtn tone="success" onClick={() => decide(r, "Approved")}>
                  Approve
                </GhostBtn>
                <GhostBtn tone="danger" onClick={() => decide(r, "Rejected")}>
                  Reject
                </GhostBtn>
              </span>
            ),
        },
        {
          label: "Voucher",
          cell: (r) => <GhostBtn onClick={() => printVoucher(kind, r, nm)}>Print</GhostBtn>,
        },
      ]}
    />
  );
}
export function ApprovePage({ kind }: { kind: "incomes" | "expenses" }) {
  const all = useFinance((s) => s[kind]) as (Income | Expense)[];
  const [status, setStatus] = useState("Pending");
  const rows = all.filter((r) => !status || r.status === status);
  const pending = all.filter((r) => r.status === "Pending");
  return (
    <FinancePage
      title={kind === "incomes" ? "Approve Income" : "Approve Expense"}
      subtitle="Maker–checker: money enters the books only after someone other than the entry person approves it."
    >
      <ServerEntries>
        <div className="grid gap-3 sm:grid-cols-2">
          <StatCard
            icon={kind === "incomes" ? ArrowDownLeft : ArrowUpRight}
            label="Waiting for approval"
            value={String(pending.length)}
            tone="brand"
          />
          <StatCard
            icon={Wallet}
            label="Waiting amount"
            value={taka(pending.reduce((a, r) => a + r.amount, 0))}
          />
        </div>
        <Card
          title="Entries"
          action={
            <FilterSelect
              value={status}
              onChange={setStatus}
              options={["Pending", "Approved", "Rejected"]}
              placeholder="All status"
            />
          }
        >
          <ApproveTable kind={kind} rows={rows} />
        </Card>
      </ServerEntries>
    </FinancePage>
  );
}

// ===================== Expenses =====================
export function AddExpensePage() {
  const me = useEmployee(),
    campuses = useCampuses();
  const heads = useFinance((s) => s.expenseHeads).filter((h) => h.active);
  const list = useFinance((s) => s.expenses);
  const [date, setDate] = useState(today()),
    [head, setHead] = useState(""),
    [sub, setSub] = useState(""),
    [type, setType] = useState(""),
    [to, setTo] = useState("");
  const { campus, setCampus } = useCampusChoice(),
    [account, setAccount] = useState(""),
    [desc, setDesc] = useState(""),
    [amount, setAmount] = useState(""),
    [sure, setSure] = useState(false);
  const [fHead, setFHead] = useState(""),
    [from, setFrom] = useState(firstOfMonth()),
    [toD, setToD] = useState(today());
  const subs = heads.filter((h) => h.parent === head).map((h) => h.name);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!me || busy) return;
    if (!head || !to.trim() || !account)
      return void toast.error("Choose expense head, payment mode and who it was paid to");
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    setBusy(true);
    const r = await submitServerExpense({
      date,
      head,
      subHead: sub,
      type: type.trim(),
      to: to.trim(),
      campus,
      account: account as Account,
      description: desc.trim(),
      amount: Number(amount),
    });
    setBusy(false);
    if (ok(r, "Expense added — waiting for approval")) {
      setAmount("");
      setDesc("");
      setTo("");
      setSure(false);
    }
  };
  const rows = list.filter((e) => (!fHead || e.head === fHead) && e.date >= from && e.date <= toD);
  return (
    <FinancePage
      title="Add Expense"
      subtitle="Every payment the school makes. It is deducted from the account after approval."
    >
      <ServerEntries>
        <Card title="New expense">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
              <DateField label="Date" value={date} onChange={setDate} />
              <Sel
                label="Expense head *"
                value={head}
                onChange={(v) => {
                  setHead(v);
                  setSub("");
                }}
                options={heads.filter((h) => !h.parent).map((h) => h.name)}
              />
              <Sel
                label="Sub expense head"
                value={sub}
                onChange={setSub}
                options={subs}
                placeholder={subs.length ? "Select" : "No sub head"}
              />
              <Txt
                label="Expense type"
                value={type}
                onChange={setType}
                placeholder="e.g. Monthly bill"
              />
              <Txt label="Expense to *" value={to} onChange={setTo} placeholder="Paid to" />
              <Sel
                label="Campus"
                value={campus}
                onChange={setCampus}
                options={campuses}
                placeholder=""
              />
              <Sel
                label="Payment mode *"
                value={account}
                onChange={setAccount}
                options={ACCOUNTS}
              />
              <Txt
                label="Amount (৳) *"
                type="number"
                value={amount}
                onChange={setAmount}
                max={10}
              />
            </div>
            <Txt label="Description" value={desc} onChange={setDesc} max={200} />
            <Sure v={sure} set={setSure} />
            <button type="button" onClick={submit} className={btn}>
              Add
            </button>
          </div>
        </Card>
        <Card title={`Expenses (${rows.length}) · ${taka(rows.reduce((a, e) => a + e.amount, 0))}`}>
          <div className="mb-3">
            <Range from={from} to={toD} setFrom={setFrom} setTo={setToD}>
              <label className={lbl}>
                Head
                <FilterSelect
                  value={fHead}
                  onChange={setFHead}
                  options={heads.filter((h) => !h.parent).map((h) => h.name)}
                  placeholder="All expense heads"
                />
              </label>
            </Range>
          </div>
          <DataTable
            rowKey={(e) => e.id}
            rows={rows}
            cols={[
              {
                label: "Head",
                cell: (e) => (
                  <span>
                    <b className="text-primary">{e.head}</b>
                    <span className="block text-xs text-muted-foreground">{e.subHead || "—"}</span>
                  </span>
                ),
                primary: true,
              },
              { label: "Expense to", cell: (e) => e.to },
              { label: "Type", cell: (e) => e.type || "—" },
              { label: "Description", cell: (e) => e.description || "—" },
              { label: "Date", cell: (e) => fmtDate(e.date) },
              { label: "Campus", cell: (e) => e.campus },
              { label: "Amount", cell: (e) => <b>{taka(e.amount)}</b> },
              { label: "Mode", cell: (e) => e.account },
              { label: "Status", cell: (e) => <Pill tone={tone(e.status)}>{e.status}</Pill> },
            ]}
          />
        </Card>
      </ServerEntries>
    </FinancePage>
  );
}

// ===================== Accounts =====================
export function TransferPage() {
  const me = useEmployee(),
    list = useFinance((s) => s.transfers);
  const [date, setDate] = useState(today()),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [amount, setAmount] = useState(""),
    [note, setNote] = useState(""),
    [sure, setSure] = useState(false);
  const [f1, setF1] = useState(firstOfMonth()),
    [f2, setF2] = useState(today());
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!me || busy) return;
    if (!from || !to) return void toast.error("Choose both accounts");
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    setBusy(true);
    const r = await submitServerTransfer({
      date,
      from: from as Account,
      to: to as Account,
      amount: Number(amount),
      note: note.trim(),
    });
    setBusy(false);
    if (ok(r, "Amount transferred")) {
      setAmount("");
      setNote("");
      setSure(false);
    }
  };
  const rows = list.filter((t) => t.date >= f1 && t.date <= f2);
  return (
    <FinancePage
      title="Amount Transfer"
      subtitle="Move money between Cash, Bank and Other. A transfer cannot exceed the balance."
    >
      <ServerEntries>
        <BalanceCards />
        <Card title="New transfer">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <DateField label="Transfer date *" value={date} onChange={setDate} />
              <Sel label="Transfer from *" value={from} onChange={setFrom} options={ACCOUNTS} />
              <Sel
                label="Transfer to *"
                value={to}
                onChange={setTo}
                options={ACCOUNTS.filter((a) => a !== from)}
              />
              <Txt
                label="Amount (৳) *"
                type="number"
                value={amount}
                onChange={setAmount}
                max={10}
              />
            </div>
            <Txt label="Note" value={note} onChange={setNote} />
            <Sure v={sure} set={setSure} />
            <button type="button" onClick={submit} className={btn}>
              Submit
            </button>
          </div>
        </Card>
        <Card title="Transfers">
          <div className="mb-3">
            <Range from={f1} to={f2} setFrom={setF1} setTo={setF2} />
          </div>
          <DataTable
            rowKey={(t) => t.id}
            rows={rows}
            cols={[
              { label: "Date", cell: (t) => fmtDate(t.date), primary: true },
              { label: "Transfer from", cell: (t) => t.from },
              { label: "Transfer to", cell: (t) => t.to },
              { label: "Amount", cell: (t) => <b>{taka(t.amount)}</b> },
              { label: "Note", cell: (t) => t.note || "—" },
            ]}
          />
        </Card>
      </ServerEntries>
    </FinancePage>
  );
}

function LedgerTable({ rows, opening }: { rows: LedgerRow[]; opening: number }) {
  let bal = opening;
  const withBal = rows.map((r) => ({ ...r, bal: (bal += r.inAmt - r.outAmt) }));
  const cin = rows.reduce((a, r) => a + r.inAmt, 0),
    cout = rows.reduce((a, r) => a + r.outAmt, 0);
  return (
    <>
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(
          [
            ["Opening balance", opening, "text-primary"],
            ["Cash in (+)", cin, "text-success"],
            ["Cash out (−)", cout, "text-destructive"],
            ["Closing balance (=)", bal, "text-brand"],
          ] as const
        ).map(([k, v, c]) => (
          <div key={k} className="rounded-2xl border bg-secondary/30 p-3">
            <p className="text-xs text-muted-foreground">{k}</p>
            <p className={`mt-1 text-lg font-bold ${c}`}>{taka(v)}</p>
          </div>
        ))}
      </div>
      <DataTable
        rowKey={(r) => `${r.ref}-${r.account}-${r.inAmt}-${r.outAmt}`}
        rows={withBal}
        empty="No transaction in this period"
        cols={[
          { label: "Date", cell: (r) => fmtDate(r.date) },
          { label: "Payment ID", cell: (r) => <span className="font-mono text-xs">{r.ref}</span> },
          {
            label: "Particular",
            cell: (r) => (
              <span>
                <b className="text-primary">{r.particular}</b>
                <span className="block text-xs text-muted-foreground">
                  {r.source} · {r.account}
                </span>
              </span>
            ),
            primary: true,
          },
          {
            label: "Debit (in)",
            cell: (r) => (r.inAmt ? <span className="text-success">{taka(r.inAmt)}</span> : "—"),
          },
          {
            label: "Credit (out)",
            cell: (r) =>
              r.outAmt ? <span className="text-destructive">{taka(r.outAmt)}</span> : "—",
          },
          { label: "Balance", cell: (r) => <b>{taka(r.bal)}</b> },
        ]}
      />
      <p className="mt-2 text-right text-sm">
        Closing balance <b className="text-lg text-brand">{taka(bal)}</b>
      </p>
    </>
  );
}

/** Chairman-only: set each account's one-time opening balance. Shown only to super_admin; the server re-checks. */
function OpeningBalanceCard({
  opening,
  onSaved,
}: {
  opening: Record<Account, number>;
  onSaved?: () => void;
}) {
  const me = useEmployee();
  const unset = ACCOUNTS.filter((a) => !(opening[a] > 0));
  const [acc, setAcc] = useState<Account | "">(""),
    [amount, setAmount] = useState(""),
    [asOf, setAsOf] = useState(firstOfMonth()),
    [sure, setSure] = useState(false);
  if (me?.role !== "super_admin") return null;
  const save = async () => {
    if (!acc) return void toast.error("Choose an account");
    if (
      await okAsync(
        setOpeningBalance({ account: acc, amount: Number(amount), asOf }),
        `${acc} opening balance saved`,
      )
    ) {
      setAmount("");
      setAcc("");
      setSure(false);
      onSaved?.();
    }
  };
  return (
    <Card title="Opening balance (Chairman only)">
      <p className="mb-3 text-sm text-muted-foreground">
        Set once per account, dated before its first entry. It cannot be changed after it is saved.
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        {ACCOUNTS.map((a) => (
          <Pill key={a} tone={opening[a] > 0 ? "success" : "brand"}>
            {a}: {opening[a] > 0 ? `set (${taka(opening[a])})` : "not set"}
          </Pill>
        ))}
      </div>
      {unset.length === 0 ? (
        <p className="text-sm">All accounts have an opening balance.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-4">
          <Sel
            label="Account *"
            value={acc}
            onChange={(v) => setAcc(v as Account)}
            options={unset}
          />
          <DateField label="Opening as of" value={asOf} onChange={setAsOf} />
          <Txt label="Amount (৳) *" type="number" value={amount} onChange={setAmount} max={12} />
          <div className="flex items-end">
            <button type="button" onClick={save} disabled={!sure} className={btn}>
              Save opening
            </button>
          </div>
          <div className="sm:col-span-4">
            <p className="mb-2 text-sm font-semibold text-destructive">
              This cannot be changed after saving.
            </p>
            <Sure v={sure} set={setSure} />
          </div>
        </div>
      )}
    </Card>
  );
}

/** Shown in place of balances and rows when the server read failed. Nothing old is shown under it. */
export function ServerDataNotice({
  message,
  onRetry,
  retryLabel = "Try again",
}: {
  message: string;
  onRetry: () => void;
  retryLabel?: string;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive print:hidden"
    >
      <span>{message}</span>
      <button type="button" onClick={onRetry} className="font-semibold underline">
        {retryLabel}
      </button>
    </div>
  );
}

export const CASH_BOOK_FAILED =
  "The cash book could not be loaded from the server. No balances are shown until it loads. Try again.";

/** Every approved ledger row, read from the server each time the cash book opens. */
export function useCashBook() {
  const [rows, setRows] = useState<CashBookRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const writes = useSyncExternalStore(ledgerWrites.subscribe, ledgerWrites.count, () => 0);
  const newest = useRef(0);
  const load = useCallback(async () => {
    const request = ++newest.current;
    try {
      const r = await loadCashBookFn();
      if (request !== newest.current) return;
      setRows(r.rows);
      setError(null);
    } catch {
      if (request !== newest.current) return;
      setRows(null);
      setError(CASH_BOOK_FAILED);
    }
  }, []);
  // After a write the old figures are taken down until the new ones arrive.
  useEffect(() => {
    setRows(null);
    void load();
  }, [load, writes]);
  return { rows, error, load };
}

export function AccountsPage({ daily }: { daily?: boolean }) {
  const { rows: book, error, load } = useCashBook();
  const [acc, setAcc] = useState<Account>("Cash"),
    [from, setFrom] = useState(daily ? today() : firstOfMonth()),
    [to, setTo] = useState(today());
  const all: LedgerRow[] = useMemo(() => cashBookRows(book ?? []), [book]);
  const balanceOf = (a: Account) =>
    all.filter((r) => r.account === a).reduce((b, r) => b + r.inAmt - r.outAmt, 0);
  const openedOf = (a: Account) =>
    all
      .filter((r) => r.account === a && r.source === "Opening balance")
      .reduce((b, r) => b + r.inAmt, 0);
  const mine = all.filter((r) => r.account === acc);
  const opening = mine.filter((r) => r.date < from).reduce((b, r) => b + r.inAmt - r.outAmt, 0);
  const icons = { Cash: Wallet, Bank: Landmark, Other: Banknote } as const;
  return (
    <FinancePage
      title={daily ? "Daily Transaction Report" : "Transaction Accounts"}
      subtitle={
        daily
          ? "Day book: every approved movement for the chosen day(s), per account."
          : "Cash book per account with running balance. Includes approved fees, income, expenses, transfers, bills, petty cash and Karz."
      }
      action={<PrintBtn />}
    >
      {error ? (
        <ServerDataNotice message={error} onRetry={load} />
      ) : book === null ? (
        <Card>
          <p className="text-sm text-muted-foreground">Loading the cash book…</p>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {ACCOUNTS.map((a) => (
              <StatCard
                key={a}
                icon={icons[a]}
                label={`${a} balance`}
                value={taka(balanceOf(a))}
                tone={a === "Cash" ? "brand" : "default"}
              />
            ))}
          </div>
          <div className="print:hidden">
            <OpeningBalanceCard
              opening={
                Object.fromEntries(ACCOUNTS.map((a) => [a, openedOf(a)])) as Record<Account, number>
              }
              onSaved={load}
            />
          </div>
          <Card>
            <div className="mb-4 flex flex-wrap gap-2 print:hidden" role="tablist">
              {ACCOUNTS.map((a) => (
                <button
                  key={a}
                  type="button"
                  role="tab"
                  aria-selected={acc === a}
                  onClick={() => setAcc(a)}
                  className={`h-11 rounded-xl px-5 text-sm font-semibold ${acc === a ? "bg-primary text-primary-foreground" : "border text-primary hover:bg-muted"}`}
                >
                  {daily ? `${a} Transactions` : a}
                </button>
              ))}
            </div>
            <div className="mb-4">
              <Range from={from} to={to} setFrom={setFrom} setTo={setTo} />
            </div>
            <LedgerTable
              rows={mine.filter((r) => r.date >= from && r.date <= to)}
              opening={opening}
            />
          </Card>
        </>
      )}
    </FinancePage>
  );
}

const REPORT_FAILED =
  "The report could not be loaded from the server. No totals are shown until it loads. Try again.";

/** One server read for a date range. Changing the range clears the old figures before the new ones arrive. */
function useRangeReport<T>(
  from: string,
  to: string,
  read: (range: { from: string; to: string }) => Promise<T>,
) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async () => {
    setData(null);
    try {
      setData(await read({ from, to }));
      setError(null);
    } catch {
      setData(null);
      setError(REPORT_FAILED);
    }
  }, [from, to, read]);
  useEffect(() => {
    void run();
  }, [run]);
  return { data, error, reload: run };
}

const readLedgerRange = (r: { from: string; to: string }) => loadLedgerRangeFn({ data: r });
const readFeeLines = (r: { from: string; to: string }) => loadFeeLinesFn({ data: r });

export function FeeTransactionsPage() {
  const [from, setFrom] = useState(firstOfMonth()),
    [to, setTo] = useState(today()),
    [type, setType] = useState("");
  const read = useRangeReport(from, to, readFeeLines);
  const all = read.data?.rows ?? null;
  const types = useMemo(
    () => [...new Set((all ?? []).map((r) => r.typeName ?? "Student fees"))].sort(),
    [all],
  );
  const rows = (all ?? []).filter((r) => !type || (r.typeName ?? "Student fees") === type);
  const total = rows.reduce((a, r) => a + r.amount, 0);
  return (
    <FinancePage
      title="Transaction Reports"
      subtitle="Approved fee collections by date and fee type."
      action={<PrintBtn />}
    >
      <Card>
        <div className="mb-4">
          <Range from={from} to={to} setFrom={setFrom} setTo={setTo}>
            <label className={lbl}>
              Fee type
              <FilterSelect
                value={type}
                onChange={setType}
                options={types}
                placeholder="All fee types"
              />
            </label>
          </Range>
        </div>
        {read.error ? (
          <ServerDataNotice message={read.error} onRetry={read.reload} />
        ) : all === null ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Loading collections…</p>
        ) : (
          <>
            <DataTable
              rowKey={(r) => `${r.receiptNo}-${r.typeName ?? ""}-${r.amount}-${r.studentId}`}
              rows={rows}
              empty="No collection in this period"
              cols={[
                { label: "Payment date", cell: (r) => fmtDate(r.day) },
                {
                  label: "Payment ID",
                  cell: (r) => <span className="font-mono text-xs">{r.receiptNo}</span>,
                },
                {
                  label: "Student ID",
                  cell: (r) => <StudentIdLink id={r.studentId} />,
                  primary: true,
                },
                { label: "Fee type", cell: (r) => r.typeName ?? "—" },
                { label: "Mode", cell: (r) => r.mode },
                { label: "Paid amount", cell: (r) => <b>{taka(r.amount)}</b> },
              ]}
            />
            <p className="mt-3 text-right text-sm">
              Total <b className="text-lg text-brand">{taka(total)}</b>
            </p>
          </>
        )}
      </Card>
    </FinancePage>
  );
}

export function SummaryReportPage() {
  const [from, setFrom] = useState(firstOfMonth()),
    [to, setTo] = useState(today());
  const ledgerRead = useRangeReport(from, to, readLedgerRange);
  const feeRead = useRangeReport(from, to, readFeeLines);
  const error = ledgerRead.error ?? feeRead.error;
  const totals =
    ledgerRead.data && feeRead.data ? summaryByHead(feeRead.data.rows, ledgerRead.data.rows) : null;
  const reload = () => {
    void ledgerRead.reload();
    void feeRead.reload();
  };
  const List = ({ title, m, total }: { title: string; m: Map<string, number>; total: number }) => (
    <Card title={title}>
      <ul className="divide-y text-sm">
        {[...m]
          .sort((a, b) => b[1] - a[1])
          .map(([k, v]) => (
            <li key={k} className="flex justify-between py-2">
              <span>{k}</span>
              <b>{taka(v)}</b>
            </li>
          ))}
        {!m.size && <li className="py-6 text-center text-muted-foreground">Nothing</li>}
      </ul>
      <p className="mt-2 flex justify-between border-t pt-2 font-bold text-primary">
        <span>Total</span>
        <span>{taka(total)}</span>
      </p>
    </Card>
  );
  return (
    <FinancePage
      title="Transaction Summary Report"
      subtitle="Receipts & payments by head for the period (approved entries only; transfers excluded)."
      action={<PrintBtn />}
    >
      <Card>
        <Range from={from} to={to} setFrom={setFrom} setTo={setTo} />
      </Card>
      {error ? (
        <ServerDataNotice message={error} onRetry={reload} />
      ) : !totals ? (
        <Card>
          <p className="text-sm text-muted-foreground">Loading the summary…</p>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <List title="Receipts" m={totals.receipts} total={totals.totalReceipts} />
            <List title="Payments" m={totals.payments} total={totals.totalPayments} />
          </div>
          <Card>
            <p className="flex justify-between text-lg font-bold">
              <span>{totals.totalReceipts >= totals.totalPayments ? "Surplus" : "Deficit"}</span>
              <span
                className={
                  totals.totalReceipts >= totals.totalPayments ? "text-success" : "text-destructive"
                }
              >
                {taka(Math.abs(totals.totalReceipts - totals.totalPayments))}
              </span>
            </p>
          </Card>
        </>
      )}
    </FinancePage>
  );
}

export function PettyCashPage() {
  const me = useEmployee(),
    people = usePettyStaff(),
    list = useFinance((s) => s.petty);
  const [emp, setEmp] = useState(""),
    [amount, setAmount] = useState(""),
    [date, setDate] = useState(today());
  const [open, setOpen] = useState<string | null>(null),
    [ld, setLd] = useState(""),
    [la, setLa] = useState("");
  const nm = (id: string) => people.staff.find((e) => e.id === id) ?? { id, name: id };
  const assign = async () => {
    if (!me) return;
    if (!emp) return void toast.error("Choose an employee");
    if (
      await okAsync(assignPetty({ empId: emp, date, assigned: Number(amount) }), "Petty cash given")
    )
      setAmount("");
  };
  const cur = list.find((p) => p.id === open);
  return (
    <FinancePage
      title="Petty Cash Settlement"
      subtitle="Give small cash to a staff member, record what they spend, then settle — the rest comes back to Cash."
    >
      <ServerFinance>
        {people.failed && (
          <ServerDataNotice message={STAFF_FAILED} onRetry={() => void people.load()} />
        )}
        <Card title="Give petty cash">
          <div className="grid gap-3 sm:grid-cols-4">
            <Sel
              label="Employee *"
              value={emp}
              onChange={setEmp}
              options={people.staff.map((e) => ({ value: e.id, label: `${e.name} (${e.id})` }))}
              placeholder={people.loading ? "Loading staff…" : "Select"}
            />
            <DateField label="Date" value={date} onChange={setDate} />
            <Txt label="Amount (৳) *" type="number" value={amount} onChange={setAmount} max={8} />
            <div className="flex items-end">
              <button type="button" onClick={assign} className={btn}>
                Assign
              </button>
            </div>
          </div>
        </Card>
        {cur && (
          <Card
            title={`${cur.id} · ${nm(cur.empId).name}`}
            action={<GhostBtn onClick={() => setOpen(null)}>Close</GhostBtn>}
          >
            <div className="mb-3 grid gap-3 sm:grid-cols-3">
              <StatCard icon={Wallet} label="Given" value={taka(cur.assigned)} />
              <StatCard icon={ArrowUpRight} label="Spent" value={taka(pettySpent(cur))} />
              <StatCard
                icon={ArrowDownLeft}
                label={cur.assigned - pettySpent(cur) >= 0 ? "To return" : "To reimburse"}
                value={taka(Math.abs(cur.assigned - pettySpent(cur)))}
                tone="brand"
              />
            </div>
            <DataTable
              rowKey={(l) => `${l.date}-${l.description}-${l.amount}`}
              rows={cur.lines}
              empty="No spending recorded"
              cols={[
                { label: "Date", cell: (l) => fmtDate(l.date) },
                { label: "Description", cell: (l) => l.description, primary: true },
                { label: "Amount", cell: (l) => taka(l.amount) },
              ]}
            />
            {!cur.settled && (
              <div className="mt-4 grid gap-3 sm:grid-cols-4">
                <Txt label="Spent on" value={ld} onChange={setLd} />
                <Txt label="Amount (৳)" type="number" value={la} onChange={setLa} max={8} />
                <div className="flex items-end">
                  <GhostBtn
                    onClick={async () => {
                      if (!ld.trim()) return void toast.error("Write what it was spent on");
                      if (
                        await okAsync(
                          addPettyLine(cur.id, {
                            date: today(),
                            description: ld.trim(),
                            amount: Number(la),
                          }),
                          "Added",
                        )
                      ) {
                        setLd("");
                        setLa("");
                      }
                    }}
                  >
                    Add line
                  </GhostBtn>
                </div>
                <div className="flex items-end">
                  <GhostBtn
                    tone="success"
                    onClick={() => {
                      okAsync(settlePetty(cur.id), "Settled");
                    }}
                  >
                    Settle
                  </GhostBtn>
                </div>
              </div>
            )}
          </Card>
        )}
        <Card title="Petty cash">
          <DataTable
            rowKey={(p) => p.id}
            rows={list}
            empty="No petty cash given"
            cols={[
              { label: "Employee", cell: (p) => <EmpCell e={nm(p.empId)} />, primary: true },
              { label: "Date", cell: (p) => fmtDate(p.date) },
              { label: "Given", cell: (p) => taka(p.assigned) },
              { label: "Spent", cell: (p) => taka(pettySpent(p)) },
              {
                label: "Status",
                cell: (p) => (
                  <Pill tone={p.settled ? "success" : "brand"}>
                    {p.settled ? "Settled" : "Open"}
                  </Pill>
                ),
              },
              {
                label: "Action",
                cell: (p) => (
                  <span className="flex gap-1">
                    <GhostBtn onClick={() => setOpen(p.id)}>View</GhostBtn>
                    <GhostBtn
                      onClick={() => {
                        const spent = pettySpent(p),
                          bal = p.assigned - spent;
                        printPad({
                          title: "Petty Cash Voucher",
                          subtitle: `Voucher No: ${p.id} · Date: ${fmtDate(p.date)} · ${nm(p.empId).name}`,
                          tables: [
                            [
                              ["Date", "Description", "Amount"],
                              ...p.lines.map((l) => [
                                fmtDate(l.date),
                                l.description,
                                taka(l.amount),
                              ]),
                              ["", "Given", taka(p.assigned)],
                              ["", "Spent", taka(spent)],
                              ["", bal >= 0 ? "To return" : "To reimburse", taka(Math.abs(bal))],
                              ["", "Spent in words", amountInWords(spent)],
                            ],
                          ],
                          signatures: [
                            "Received By",
                            "Prepared By",
                            "Checked By",
                            "Approved By (MD)",
                          ],
                        });
                      }}
                    >
                      Print
                    </GhostBtn>
                  </span>
                ),
              },
            ]}
          />
        </Card>
      </ServerFinance>
    </FinancePage>
  );
}

export function PurchaseBillPage() {
  const me = useEmployee(),
    list = useFinance((s) => s.bills),
    heads = useFinance((s) => s.expenseHeads);
  const [po, setPo] = useState(""),
    [sup, setSup] = useState(""),
    [contact, setContact] = useState(""),
    [billNo, setBillNo] = useState(""),
    [date, setDate] = useState(today()),
    [amount, setAmount] = useState("");
  const [notes, setNotes] = useState(""),
    [ai, setAi] = useState<BillCheckResult | null>(null),
    [head, setHead] = useState(""),
    [file, setFile] = useState<File | undefined>(undefined);
  const [payFrom, setPayFrom] = useState<Record<string, Account>>({});
  // Saved suppliers and vendors from the school server; one entry per name, suppliers first.
  const payees = usePayees();
  const vendors = useMemo(() => {
    const seen = new Set<string>();
    const rows = payees.data ?? [];
    return rows.filter((x) => !seen.has(x.name) && seen.add(x.name));
  }, [payees.data]);
  const headNames = heads
    .filter((h) => h.active)
    .map((h) => (h.parent ? `${h.parent} / ${h.name}` : h.name));
  const askCheck = async () => {
    if (!sup.trim() && !notes.trim())
      return void toast.error("Write the supplier or bill details first");
    const r = checkBill(
      {
        supplier: sup,
        billNo,
        poNo: po,
        date,
        amount: Number(amount) || 0,
        contact,
        notes,
        hasFile: !!file,
      },
      headNames,
    );
    setAi(r);
    if (r.head) setHead(r.head);
  };
  const submit = async (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    // Taken now: after an await the event no longer points at the form.
    const form = ev.currentTarget;
    if (!me) return;
    if (!sup.trim() || !billNo.trim())
      return void toast.error("Supplier and bill number are required");
    if (contact && !/^01\d{9}$/.test(contact))
      return void toast.error("Contact must be an 11-digit mobile number");
    if (
      file &&
      (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size > 5 * 1024 * 1024)
    )
      return void toast.error("Bill image must be PDF/JPG/PNG under 5 MB");
    if (
      await okAsync(
        addBill({
          poNo: po.trim(),
          supplier: sup.trim(),
          contact,
          billNo: billNo.trim(),
          date,
          amount: Number(amount),
          notes: notes.trim().slice(0, 2000),
          head,
          summary: ai?.summary ?? "",
          file: file
            ? { name: file.name.slice(0, 120), size: file.size, type: file.type }
            : undefined,
        }),
        "Bill uploaded",
      )
    ) {
      form.reset();
      setBillNo("");
      setAmount("");
      setNotes("");
      setAi(null);
      setHead("");
      setFile(undefined);
    }
  };
  return (
    <FinancePage
      title="Purchase Bill"
      subtitle="Supplier bills against purchase orders. Paying a bill deducts it from the chosen account."
    >
      <ServerEntries>
        <Card title="Upload bill">
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
              <Txt label="PO number" value={po} onChange={setPo} max={30} />
              <label className={lbl}>
                Supplier name *
                <input
                  list="bill-suppliers"
                  value={sup}
                  placeholder="Type to pick a saved vendor"
                  onChange={(e) => {
                    const v = e.target.value.slice(0, 120);
                    setSup(v);
                    const m = vendors.find((x) => x.name === v);
                    if (m && !contact) setContact(m.phone);
                  }}
                  className={inputCls}
                />
                <datalist id="bill-suppliers">
                  {vendors.map((x) => (
                    <option key={x.id} value={x.name} />
                  ))}
                </datalist>
                {payees.failed && (
                  <span role="alert" className="block text-destructive">
                    Saved vendors could not be loaded.{" "}
                    <button
                      type="button"
                      onClick={() => void refreshPayees()}
                      className="underline"
                    >
                      Try again
                    </button>
                  </span>
                )}
              </label>
              <Txt
                label="Contact"
                value={contact}
                onChange={setContact}
                max={11}
                placeholder="01XXXXXXXXX"
              />
              <Txt label="Bill number *" value={billNo} onChange={setBillNo} max={30} />
              <DateField label="Bill date" value={date} onChange={setDate} />
              <Txt
                label="Amount (৳) *"
                type="number"
                value={amount}
                onChange={setAmount}
                max={10}
              />
              <label className={lbl}>
                Bill image
                <input
                  name="bill"
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => setFile(e.target.files?.[0] ?? undefined)}
                  className={`${inputCls} py-2`}
                />
              </label>
              <label className={lbl}>
                Expense head
                <select value={head} onChange={(e) => setHead(e.target.value)} className={inputCls}>
                  <option value="">— Choose —</option>
                  {headNames.map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className={lbl}>
              Bill details & notes
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={2000}
                rows={3}
                placeholder="Items, quantity, unit price, VAT, who ordered it…"
                className={`${inputCls} h-auto py-2`}
              />
            </label>
            {ai && (
              <div className="space-y-2 rounded-2xl border border-accent/40 bg-accent/10 p-4 text-sm">
                <p>
                  <b className="text-primary">Suggested head:</b> {ai.head || "No match"}{" "}
                  {ai.reason && <span className="text-muted-foreground">— {ai.reason}</span>}
                </p>
                <p>
                  <b className="text-primary">Summary:</b> {ai.summary}
                </p>
                {ai.missing.length ? (
                  <div>
                    <b className="text-destructive">Missing details:</b>
                    <ul className="ml-5 list-disc">
                      {ai.missing.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-success">No missing details found.</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Checked against the bill rules of the school — please verify before saving.
                </p>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <GhostBtn onClick={askCheck}>✦ Check bill</GhostBtn>
              <button type="submit" className={btn}>
                Upload
              </button>
            </div>
          </form>
        </Card>
      </ServerEntries>
      <ServerFinance>
        <Card title={`Bills (${list.length})`}>
          <DataTable
            rowKey={(b) => b.id}
            rows={list}
            cols={[
              {
                label: "Supplier",
                cell: (b) => (
                  <span>
                    <b className="text-primary">{b.supplier}</b>
                    <span className="block text-xs text-muted-foreground">{b.contact || "—"}</span>
                  </span>
                ),
                primary: true,
              },
              { label: "PO", cell: (b) => b.poNo || "—" },
              { label: "Bill no.", cell: (b) => b.billNo },
              { label: "Date", cell: (b) => fmtDate(b.date) },
              { label: "Amount", cell: (b) => <b>{taka(b.amount)}</b> },
              {
                label: "Bill image",
                cell: (b) => (b.file ? <span className="text-xs">{b.file.name}</span> : "—"),
              },
              {
                label: "Payment",
                cell: (b) =>
                  b.status === "Paid" ? (
                    <span>
                      <Pill tone="success">Paid</Pill>
                      <span className="block text-xs text-muted-foreground">
                        {b.paidFrom} · {fmtDate(b.paidOn ?? "")}
                      </span>
                    </span>
                  ) : isFinalApprover(me?.role) ? (
                    <span className="flex gap-1">
                      <select
                        aria-label="Pay from"
                        value={payFrom[b.id] ?? "Bank"}
                        onChange={(e) =>
                          setPayFrom((x) => ({ ...x, [b.id]: e.target.value as Account }))
                        }
                        className={`${inputCls} w-24`}
                      >
                        {ACCOUNTS.map((a) => (
                          <option key={a}>{a}</option>
                        ))}
                      </select>
                      <GhostBtn
                        tone="success"
                        onClick={() => okAsync(payBill(b.id, payFrom[b.id] ?? "Bank"), "Bill paid")}
                      >
                        Pay
                      </GhostBtn>
                    </span>
                  ) : (
                    <Pill tone="brand">Unpaid</Pill>
                  ),
              },
              {
                label: "Voucher",
                cell: (b) => (
                  <GhostBtn
                    onClick={() =>
                      printPad({
                        title: "Purchase Voucher",
                        subtitle: `Bill No: ${b.billNo} · Date: ${fmtDate(b.date)}`,
                        tables: [
                          [
                            ["Field", "Details"],
                            ["Supplier", b.supplier],
                            ["Contact", b.contact || "—"],
                            ["PO number", b.poNo || "—"],
                            ["Expense head", b.head || "—"],
                            ["Details", b.summary || b.notes || "—"],
                            ["Amount", taka(b.amount)],
                            ["In words", amountInWords(b.amount)],
                            ["Status", b.status],
                            [
                              "Paid from",
                              b.paidFrom ? `${b.paidFrom} · ${fmtDate(b.paidOn ?? "")}` : "—",
                            ],
                          ],
                        ],
                        signatures: [
                          "Received By",
                          "Prepared By",
                          "Checked By",
                          "Approved By (MD)",
                        ],
                      })
                    }
                  >
                    Print
                  </GhostBtn>
                ),
              },
            ]}
          />
        </Card>
      </ServerFinance>
    </FinancePage>
  );
}

// ===================== Budget =====================
const blank = (): BudgetLine => ({ purpose: "", unit: 0, qty: 1, details: "", remark: "" });
export function MakeBudgetPage() {
  const me = useEmployee(),
    campuses = useCampuses(),
    server = useServerFinance();
  const [program, setProgram] = useState(""),
    [guests, setGuests] = useState(""),
    { campus, setCampus } = useCampusChoice(),
    [date, setDate] = useState(today());
  const [lines, setLines] = useState<BudgetLine[]>([blank()]),
    [sure, setSure] = useState(false),
    [busy, setBusy] = useState(false);
  // A ref, because a second click can arrive before the buttons are drawn as disabled.
  const saving = useRef(false);
  const upd = (i: number, p: Partial<BudgetLine>) =>
    setLines((x) => x.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const save = async (status: "Draft" | "Submitted") => {
    if (!me || saving.current) return;
    if (!program.trim()) return void toast.error("Write the program name");
    if (status === "Submitted" && !sure)
      return void toast.error("Please tick “Are you sure to submit?”");
    saving.current = true;
    setBusy(true);
    if (
      await okAsync(
        saveBudget({
          program: program.trim(),
          guests: Math.max(0, Number(guests) || 0),
          campus,
          date,
          lines,
          submit: status === "Submitted",
        }),
        status === "Draft" ? "Budget saved as draft" : "Budget submitted for approval",
      )
    ) {
      setProgram("");
      setGuests("");
      setLines([blank()]);
      setSure(false);
    }
    saving.current = false;
    setBusy(false);
  };
  return (
    <FinancePage
      title="Make Budget"
      subtitle="Plan an event or project line by line; the MD approves it from Budget List."
    >
      {server.state === "failed" && (
        <ServerDataNotice message={FINANCE_FAILED} onRetry={() => void server.load()} />
      )}
      <Card title="Budget details">
        <div className="grid gap-3 sm:grid-cols-4">
          <Txt label="Program name *" value={program} onChange={setProgram} />
          <Txt label="Number of guests" type="number" value={guests} onChange={setGuests} max={5} />
          <Sel
            label="Campus"
            value={campus}
            onChange={setCampus}
            options={campuses}
            placeholder=""
          />
          <DateField label="Generate date" value={date} onChange={setDate} />
        </div>
      </Card>
      <Card
        title="Budget lines"
        action={<b className="text-lg text-brand">{taka(budgetTotal({ lines }))}</b>}
      >
        <div className="space-y-3">
          {lines.map((l, i) => (
            <div
              key={i}
              className="grid gap-2 rounded-2xl border p-3 sm:grid-cols-[2rem_2fr_1fr_1fr_1fr_1.5fr_1.5fr_2.5rem] sm:items-end"
            >
              <span className="text-sm font-bold text-muted-foreground">{i + 1}</span>
              <Txt label="Purpose" value={l.purpose} onChange={(v) => upd(i, { purpose: v })} />
              <Txt
                label="Unit cost"
                type="number"
                value={String(l.unit || "")}
                onChange={(v) => upd(i, { unit: Math.max(0, Number(v) || 0) })}
                max={9}
              />
              <Txt
                label="Qty"
                type="number"
                value={String(l.qty || "")}
                onChange={(v) => upd(i, { qty: Math.max(0, Number(v) || 0) })}
                max={5}
              />
              <label className={lbl}>
                Amount
                <input readOnly value={taka(l.unit * l.qty)} className={`${inputCls} bg-muted`} />
              </label>
              <Txt label="Details" value={l.details} onChange={(v) => upd(i, { details: v })} />
              <Txt label="Remark" value={l.remark} onChange={(v) => upd(i, { remark: v })} />
              <button
                type="button"
                aria-label="Remove line"
                disabled={lines.length === 1}
                onClick={() => setLines((x) => x.filter((_, j) => j !== i))}
                className="grid size-11 place-items-center rounded-xl text-destructive hover:bg-destructive/10 disabled:opacity-30"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setLines((x) => (x.length >= 50 ? x : [...x, blank()]))}
          className="mt-3 inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold text-primary hover:bg-muted"
        >
          <Plus className="size-4" />
          Add line
        </button>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Sure v={sure} set={setSure} />
          <GhostBtn disabled={busy} onClick={() => save("Draft")}>
            Save draft
          </GhostBtn>
          <button type="button" disabled={busy} onClick={() => save("Submitted")} className={btn}>
            Save & Submit
          </button>
        </div>
      </Card>
    </FinancePage>
  );
}
export function BudgetListPage() {
  const me = useEmployee(),
    list = useFinance((s) => s.budgets);
  const [open, setOpen] = useState<string | null>(null);
  const cur = list.find((b) => b.id === open);
  return (
    <FinancePage
      title="Budget List"
      subtitle="All budgets with total and status. Super Admin approves submitted budgets."
    >
      <ServerFinance>
        {cur && (
          <Card
            title={`${cur.id} · ${cur.program}`}
            action={
              <span className="flex gap-2">
                <PrintBtn />
                <GhostBtn onClick={() => setOpen(null)}>Close</GhostBtn>
              </span>
            }
          >
            <p className="mb-3 text-sm text-muted-foreground">
              {cur.campus} · {fmtDate(cur.date)} · {cur.guests} guests
            </p>
            <DataTable
              rowKey={(l) => l.purpose + l.details}
              rows={cur.lines}
              cols={[
                { label: "Purpose", cell: (l) => l.purpose, primary: true },
                { label: "Unit cost", cell: (l) => taka(l.unit) },
                { label: "Qty", cell: (l) => l.qty },
                { label: "Amount", cell: (l) => <b>{taka(l.unit * l.qty)}</b> },
                { label: "Details", cell: (l) => l.details || "—" },
                { label: "Remark", cell: (l) => l.remark || "—" },
              ]}
            />
            <p className="mt-3 text-right text-lg font-bold text-brand">
              Total {taka(budgetTotal(cur))}
            </p>
          </Card>
        )}
        <Card>
          <DataTable
            rowKey={(b) => b.id}
            rows={list}
            empty="No budget yet — create one in Make Budget"
            cols={[
              {
                label: "Budget ID",
                cell: (b) => <span className="font-mono text-xs">{b.id}</span>,
              },
              {
                label: "Program",
                cell: (b) => <b className="text-primary">{b.program}</b>,
                primary: true,
              },
              { label: "Campus", cell: (b) => b.campus },
              { label: "Generate date", cell: (b) => fmtDate(b.date) },
              { label: "Total", cell: (b) => <b>{taka(budgetTotal(b))}</b> },
              { label: "Status", cell: (b) => <Pill tone={tone(b.status)}>{b.status}</Pill> },
              {
                label: "Action",
                cell: (b) => (
                  <span className="flex gap-1">
                    <GhostBtn onClick={() => setOpen(b.id)}>View</GhostBtn>
                    {b.status === "Draft" && me && b.byId === me.id && (
                      <GhostBtn onClick={() => okAsync(submitBudget(b.id), "Budget submitted")}>
                        Submit
                      </GhostBtn>
                    )}
                    {b.status === "Submitted" &&
                      me &&
                      isFinalApprover(me.role) &&
                      b.byId !== me.id && (
                        <>
                          <GhostBtn
                            tone="success"
                            onClick={() =>
                              okAsync(decideBudget(b.id, "Approved"), "Budget approved")
                            }
                          >
                            Approve
                          </GhostBtn>
                          <GhostBtn
                            tone="danger"
                            onClick={() =>
                              okAsync(decideBudget(b.id, "Rejected"), "Budget rejected")
                            }
                          >
                            Reject
                          </GhostBtn>
                        </>
                      )}
                  </span>
                ),
              },
            ]}
          />
        </Card>
      </ServerFinance>
    </FinancePage>
  );
}

// ===================== Karz-e-Hassana =====================
export function KarzRequestPage() {
  const me = useEmployee(),
    list = useFinance((s) => s.karz);
  const [date, setDate] = useState(today()),
    [reason, setReason] = useState(""),
    [amount, setAmount] = useState(""),
    [months, setMonths] = useState("6"),
    [sure, setSure] = useState(false);
  const monthly =
    Number(amount) > 0 && Number(months) > 0 ? Math.ceil(Number(amount) / Number(months)) : 0;
  const mine = me ? list.filter((k) => k.empId === me.id) : [];
  const submit = async () => {
    if (!me) return;
    if (reason.trim().length < 10)
      return void toast.error("Please explain the reason (at least 10 letters)");
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    if (
      await okAsync(
        requestKarz({
          empId: me.id,
          designation: me.designation,
          date,
          reason: reason.trim().slice(0, 500),
          amount: Number(amount),
          months: Number(months),
          session: CURRENT_SESSION,
        }),
        "Request sent to HR",
      )
    ) {
      setReason("");
      setAmount("");
      setSure(false);
    }
  };
  return (
    <FinancePage
      title="Karz Request"
      subtitle="Interest-free loan (Karz-e-Hassana) for staff. Approval order: HR → Manager → Super Admin, each signed by a different person."
    >
      <Card title="New request">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className={lbl}>
              Name
              <input readOnly value={me?.name ?? ""} className={`${inputCls} bg-muted`} />
            </label>
            <label className={lbl}>
              ID no.
              <input readOnly value={me?.id ?? ""} className={`${inputCls} bg-muted font-mono`} />
            </label>
            <label className={lbl}>
              Designation
              <input readOnly value={me?.designation ?? ""} className={`${inputCls} bg-muted`} />
            </label>
            <DateField label="Request date" value={date} onChange={setDate} />
            <Txt label="Amount (৳) *" type="number" value={amount} onChange={setAmount} max={7} />
            <Txt
              label="Return period (months) *"
              type="number"
              value={months}
              onChange={setMonths}
              max={2}
            />
          </div>
          <label className={lbl}>
            Reason *
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value.slice(0, 500))}
              rows={3}
              className={`${inputCls} h-auto py-2`}
            />
          </label>
          <p className="rounded-xl bg-brand-soft p-3 text-sm">
            Monthly return: <b>{taka(monthly)}</b> — deducted from salary after the loan is paid
            out.
          </p>
          <Sure v={sure} set={setSure} />
          <button type="button" onClick={submit} className={btn}>
            Submit
          </button>
        </div>
      </Card>
      <ServerFinance>
        <Card title="My requests">
          <KarzTable rows={mine} />
        </Card>
      </ServerFinance>
    </FinancePage>
  );
}
function KarzTable({ rows, sign, manage }: { rows: Karz[]; sign?: boolean; manage?: boolean }) {
  const me = useEmployee(),
    emps = useHR((s) => s.employees);
  const nm = (id: string) => emps.find((e) => e.id === id) ?? { id, name: id };
  const [acc, setAcc] = useState<Account>("Cash"),
    [pay, setPay] = useState<Record<string, string>>({});
  const stepCell = (k: Karz, s: (typeof KARZ_STEPS)[number]) => {
    const a = k.approvals[s];
    const mineToSign =
      sign && me && a === "Pending" && canSignKarz(me.role, s) && k.empId !== me.id;
    // One person never signs two steps of a loan; the server refuses it too.
    if (mineToSign && Object.values(k.signedBy ?? {}).includes(me.id))
      return (
        <span className="flex flex-col items-start gap-1">
          <Pill tone={tone(a)}>{a}</Pill>
          <span className="text-xs text-muted-foreground">Needs another signer</span>
        </span>
      );
    return mineToSign ? (
      <span className="flex gap-1">
        <GhostBtn
          tone="success"
          onClick={() => okAsync(signKarz(k.id, s, "Approved"), `${s} approved`)}
        >
          ✓
        </GhostBtn>
        <GhostBtn
          tone="danger"
          onClick={() => okAsync(signKarz(k.id, s, "Rejected"), `${s} rejected`)}
        >
          ✕
        </GhostBtn>
      </span>
    ) : (
      <Pill tone={tone(a)}>{a}</Pill>
    );
  };
  return (
    <DataTable
      rowKey={(k) => k.id}
      rows={rows}
      empty="No Karz request"
      cols={[
        { label: "Employee", cell: (k) => <EmpCell e={nm(k.empId)} />, primary: true },
        { label: "Date", cell: (k) => fmtDate(k.date) },
        {
          label: "Reason",
          cell: (k) => <span className="line-clamp-2 max-w-56 text-xs">{k.reason}</span>,
        },
        {
          label: "Amount",
          cell: (k) => (
            <span>
              <b>{taka(k.amount)}</b>
              <span className="block text-xs text-muted-foreground">
                {k.months} mo · {taka(k.monthly)}/mo
              </span>
            </span>
          ),
        },
        ...(manage
          ? [
              {
                label: "Remaining payment",
                cell: (k: Karz) => <b>{taka(k.amount - karzPaid(k))}</b>,
              },
              {
                label: "Remaining period",
                cell: (k: Karz) =>
                  `${Math.max(0, Math.ceil((k.amount - karzPaid(k)) / k.monthly))} mo`,
              },
              { label: "Session", cell: (k: Karz) => k.session },
              {
                label: "Action",
                cell: (k: Karz) => {
                  const st = karzStatus(k);
                  if (!isFinalApprover(me?.role)) return <Pill tone={tone(st)}>{st}</Pill>;
                  if (st === "Approved")
                    return (
                      <span className="flex gap-1">
                        <select
                          aria-label="Pay from"
                          value={acc}
                          onChange={(e) => setAcc(e.target.value as Account)}
                          className={`${inputCls} w-24`}
                        >
                          {ACCOUNTS.map((a) => (
                            <option key={a}>{a}</option>
                          ))}
                        </select>
                        <GhostBtn
                          tone="success"
                          onClick={() => okAsync(disburseKarz(k.id, acc), "Loan paid out")}
                        >
                          Pay out
                        </GhostBtn>
                      </span>
                    );
                  if (st === "Running")
                    return (
                      <span className="flex gap-1">
                        <input
                          aria-label="Return amount"
                          type="number"
                          min={0}
                          value={pay[k.id] ?? String(Math.min(k.monthly, k.amount - karzPaid(k)))}
                          onChange={(e) =>
                            setPay((x) => ({ ...x, [k.id]: e.target.value.slice(0, 7) }))
                          }
                          className={`${inputCls} w-24`}
                        />
                        <GhostBtn
                          onClick={() =>
                            okAsync(
                              repayKarz(
                                k.id,
                                Number(pay[k.id] ?? Math.min(k.monthly, k.amount - karzPaid(k))),
                              ),
                              "Return recorded",
                            )
                          }
                        >
                          Receive
                        </GhostBtn>
                      </span>
                    );
                  return <Pill tone={tone(st)}>{st}</Pill>;
                },
              },
            ]
          : KARZ_STEPS.map((s) => ({ label: s, cell: (k: Karz) => stepCell(k, s) }))),
        ...(!manage
          ? [
              {
                label: "Status",
                cell: (k: Karz) => <Pill tone={tone(karzStatus(k))}>{karzStatus(k)}</Pill>,
              },
            ]
          : []),
      ]}
    />
  );
}
/** Finance users see every loan; HR gets only the requests waiting for its own step. */
export function KarzApprovalPage() {
  const me = useEmployeeCtx(),
    rolePerms = useHR((s) => s.rolePerms);
  const perms = permsOf(me, { rolePerms });
  return !perms.includes("module.finance") && perms.includes("finance.karz_hr") ? (
    <HrKarzApproval />
  ) : (
    <FinanceKarzApproval />
  );
}
const HR_KARZ_FAILED =
  "Karz requests could not be loaded from the server. Nothing is shown until they load. Try again.";
function HrKarzApproval() {
  const [rows, setRows] = useState<KarzHrRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    setRows(null);
    try {
      setRows(await karzHrQueueFn());
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const sign = async (id: string, decision: "Approved" | "Rejected") => {
    setBusy(true);
    try {
      const r = await signKarzFn({ data: { loanId: id, step: "HR", decision } });
      if (r.ok) toast.success(`HR ${decision.toLowerCase()}`);
      else toast.error(r.message);
    } catch {
      toast.error("Could not save. Check the connection and try again.");
    }
    await load();
    setBusy(false);
  };
  return (
    <RequirePerm perm="finance.karz_hr">
      <div className="space-y-5">
        <PageHeader
          title="Karz Approval"
          subtitle="Requests waiting for the HR step. Nobody can approve their own request."
        />
        {failed ? (
          <ServerDataNotice message={HR_KARZ_FAILED} onRetry={() => void load()} />
        ) : rows === null ? (
          <Card>
            <p className="text-sm text-muted-foreground">Loading Karz requests…</p>
          </Card>
        ) : (
          <Card>
            <DataTable
              rowKey={(k) => k.id}
              rows={rows}
              empty="No Karz request is waiting for HR"
              cols={[
                {
                  label: "Employee",
                  cell: (k) => <EmpCell e={{ id: k.empId, name: k.name }} />,
                  primary: true,
                },
                { label: "Designation", cell: (k) => k.designation || "—" },
                { label: "Date", cell: (k) => fmtDate(k.date) },
                { label: "Reason", cell: (k) => <span className="text-xs">{k.reason}</span> },
                {
                  label: "Amount",
                  cell: (k) => (
                    <span>
                      <b>{taka(k.amount)}</b>
                      <span className="block text-xs text-muted-foreground">
                        {k.months} mo · {taka(k.monthly)}/mo
                      </span>
                    </span>
                  ),
                },
                {
                  label: "HR",
                  cell: (k) =>
                    k.canSign ? (
                      <span className="flex gap-1">
                        <GhostBtn tone="success" onClick={() => !busy && sign(k.id, "Approved")}>
                          ✓
                        </GhostBtn>
                        <GhostBtn tone="danger" onClick={() => !busy && sign(k.id, "Rejected")}>
                          ✕
                        </GhostBtn>
                      </span>
                    ) : (
                      <Pill tone="brand">Pending</Pill>
                    ),
                },
              ]}
            />
          </Card>
        )}
      </div>
    </RequirePerm>
  );
}
function FinanceKarzApproval() {
  const list = useFinance((s) => s.karz);
  const [status, setStatus] = useState("Pending");
  return (
    <FinancePage
      title="Karz Approval"
      subtitle="Each step signs in order: HR, then Manager, then Super Admin. Nobody can approve their own request."
    >
      <ServerFinance>
        <Card
          action={
            <FilterSelect
              value={status}
              onChange={setStatus}
              options={["Pending", "Approved", "Running", "Closed", "Rejected"]}
              placeholder="All status"
            />
          }
        >
          <KarzTable rows={list.filter((k) => !status || karzStatus(k) === status)} sign />
        </Card>
      </ServerFinance>
    </FinancePage>
  );
}
export function KarzManagementPage() {
  const list = useFinance((s) => s.karz).filter((k) =>
    ["Approved", "Running", "Closed"].includes(karzStatus(k)),
  );
  const out = list.filter((k) => k.disbursed).reduce((a, k) => a + k.amount - karzPaid(k), 0);
  return (
    <FinancePage
      title="Karz Management"
      subtitle="Pay out approved loans and record monthly returns."
    >
      <ServerFinance>
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard icon={Wallet} label="Outstanding" value={taka(out)} tone="brand" />
          <StatCard
            icon={Landmark}
            label="Running loans"
            value={String(list.filter((k) => karzStatus(k) === "Running").length)}
          />
          <StatCard
            icon={ArrowDownLeft}
            label="Awaiting pay-out"
            value={String(list.filter((k) => karzStatus(k) === "Approved").length)}
          />
        </div>
        <Card>
          <KarzTable rows={list} manage />
        </Card>
      </ServerFinance>
    </FinancePage>
  );
}
