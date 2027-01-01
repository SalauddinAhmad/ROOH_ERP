import { useCallback, useEffect, useState } from "react";
import { ClipboardCheck, LockKeyhole, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ModulePage } from "./ModulePage";
import { Card, Pill, StatCard } from "./ui";
import { DataTable, inputCls } from "./forms";
import { DateField } from "./DateField";
import { Sel, Txt, ok } from "./finance-ui";
import {
  ACCOUNTS,
  balanceOfAccount,
  finance,
  monthBounds,
  useFinance,
  type Account,
} from "@/lib/finance-store";
import { closeMonthFn, loadMonthEndFn } from "@/lib/finance-month-close.functions";
import type { MonthEndView } from "@/lib/finance-month-close.server";
import { useFees } from "@/lib/fee-store";
import { useEmployeeName } from "@/lib/hr-store";
import { useEmployee } from "@/lib/session";
import { fmtDate, taka } from "@/lib/portal-data";
import { addMonths, dateTimeOf, thisMonth, today } from "@/lib/dates";

const previousMonth = () => addMonths(thisMonth(), -1);
const MONTH_END_FAILED =
  "The month-end position could not be loaded from the server. No balances or checks are shown until it loads. Try again.";
const actionClass = "h-11 rounded-xl bg-brand text-brand-foreground hover:bg-brand/90";

export function ReconciliationPage() {
  const me = useEmployee(),
    state = useFinance((s) => s);
  useFees((s) => s.payments);
  const [account, setAccount] = useState<Account>("Cash"),
    [date, setDate] = useState(today());
  const [statement, setStatement] = useState(""),
    [adjustment, setAdjustment] = useState("0"),
    [note, setNote] = useState("");
  const book = balanceOfAccount(account, date, state);
  const difference =
    statement === ""
      ? null
      : Math.round((Number(statement) + Number(adjustment) - book) * 100) / 100;
  const save = () => {
    if (!me || !statement.trim() || !adjustment.trim())
      return void toast.error("Enter the statement balance and adjustment");
    if (
      ok(
        finance.reconcile({
          account,
          date,
          statement: Number(statement),
          adjustment: Number(adjustment),
          note: note.trim(),
          byId: me.id,
        }),
        "Reconciliation saved",
      )
    )
      setNote("");
  };
  return (
    <ModulePage
      perm="finance.close"
      section="finance"
      sectionLabel="Finance & Accounts"
      title="Cash & Bank Reconciliation"
    >
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard icon={Wallet} label="Book balance" value={taka(book)} />
        <StatCard
          icon={ClipboardCheck}
          label="Adjusted statement"
          value={statement === "" ? "—" : taka(Number(statement) + Number(adjustment))}
        />
        <StatCard
          icon={ClipboardCheck}
          label="Difference"
          value={difference === null ? "—" : taka(difference)}
          tone="brand"
        />
      </section>
      <Card title="Reconcile account">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Sel
            label="Account"
            value={account}
            onChange={(v) => setAccount(v as Account)}
            options={ACCOUNTS}
            placeholder=""
          />
          <DateField label="As of date" value={date} onChange={setDate} />
          <Txt
            label="Statement / counted cash (৳)"
            type="number"
            value={statement}
            onChange={setStatement}
          />
          <label className="space-y-1.5 text-xs font-semibold text-muted-foreground">
            Reconciling adjustment (+ / − ৳)
            <input
              type="number"
              value={adjustment}
              onChange={(e) => setAdjustment(e.target.value)}
              className={inputCls}
            />
          </label>
        </div>
        <div className="mt-4">
          <Txt
            label="Statement reference / cash-count note"
            value={note}
            onChange={setNote}
            max={200}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={save} className={actionClass}>
            <ClipboardCheck />
            Save reconciliation
          </Button>
          {difference !== null && (
            <Pill tone={difference === 0 ? "success" : "danger"}>
              {difference === 0 ? "Matched" : "Difference unresolved"}
            </Pill>
          )}
        </div>
      </Card>
      <Card title="Reconciliation history">
        <DataTable
          rowKey={(r) => r.id}
          rows={state.reconciliations}
          cols={[
            { label: "Reference", cell: (r) => r.id, primary: true },
            { label: "Account", cell: (r) => r.account },
            { label: "As of", cell: (r) => fmtDate(r.date) },
            { label: "Book", cell: (r) => taka(r.book) },
            { label: "Statement", cell: (r) => taka(r.statement) },
            { label: "Adjustment", cell: (r) => taka(r.adjustment) },
            {
              label: "Difference",
              cell: (r) => (
                <Pill tone={r.difference === 0 ? "success" : "danger"}>{taka(r.difference)}</Pill>
              ),
            },
            { label: "Note", cell: (r) => r.note },
            { label: "Prepared by", cell: (r) => r.byId },
          ]}
        />
      </Card>
    </ModulePage>
  );
}

export function MonthEndPage({ report = false }: { report?: boolean }) {
  const me = useEmployee();
  const nameOf = useEmployeeName();
  const [month, setMonth] = useState(previousMonth()),
    [confirmed, setConfirmed] = useState(false);
  const [view, setView] = useState<MonthEndView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async (m: string) => {
    try {
      const v = await loadMonthEndFn({ data: { month: m } });
      setView(v);
      setError(null);
    } catch {
      setView(null);
      setError(MONTH_END_FAILED);
    }
  }, []);
  useEffect(() => {
    void load(month);
  }, [month, load]);
  const bounds = monthBounds(month);
  const saved = view?.closed ?? false;
  // The server decides what can be closed; nothing here is worked out from the browser copy.
  const ready = !!view && !saved && view.closeProblem === null;
  const close = async () => {
    if (!me || !confirmed) return;
    try {
      const r = await closeMonthFn({ data: { month } });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      toast.success("Accounting month closed");
      setConfirmed(false);
      void load(month);
    } catch {
      toast.error("Could not close the month. Nothing was changed.");
    }
  };
  return (
    <ModulePage
      perm={report ? "finance.reports" : "finance.close"}
      section="finance"
      sectionLabel="Finance & Accounts"
      title={report ? "Accounts Reports" : "Month-end Closing"}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="space-y-1.5 text-xs font-semibold text-muted-foreground">
          Accounting month
          <input
            aria-label="Accounting month"
            type="month"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              setConfirmed(false);
            }}
            className={inputCls}
          />
        </label>
        <Pill tone={saved ? "success" : "brand"}>
          {saved ? "Closed · saved report" : "Open · live report"}
        </Pill>
      </div>
      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive print:hidden"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void load(month)}
            className="font-semibold underline"
          >
            Try again
          </button>
        </div>
      ) : !view ? (
        <Card>
          <p className="text-sm text-muted-foreground">Loading the month-end position…</p>
        </Card>
      ) : (
        <>
          <Card title="Account balances">
            <DataTable
              rowKey={(r) => r.account}
              rows={view.accounts}
              cols={[
                { label: "Account", cell: (r) => r.account, primary: true },
                { label: "Opening", cell: (r) => taka(r.opening) },
                { label: "Receipts", cell: (r) => taka(r.inAmt) },
                { label: "Payments", cell: (r) => taka(r.outAmt) },
                { label: "Closing", cell: (r) => <b>{taka(r.closing)}</b> },
              ]}
            />
          </Card>
          {!report && !saved && (
            <Card title="Closing checklist">
              <ul className="divide-y text-sm">
                <li className="flex justify-between py-3">
                  <span>Completed accounting month</span>
                  <Pill tone={bounds && bounds.to < today() ? "success" : "danger"}>
                    {bounds && bounds.to < today() ? "Ready" : "Not ready"}
                  </Pill>
                </li>
                <li className="flex justify-between py-3">
                  <span>Pending entries through month-end</span>
                  <Pill tone={view.pendingCount ? "danger" : "success"}>{view.pendingCount}</Pill>
                </li>
                {view.accounts.map((a) => (
                  <li key={a.account} className="flex justify-between gap-3 py-3">
                    <span>
                      {a.account} · {bounds?.to ?? "—"}
                    </span>
                    <Pill tone={a.reconciled ? "success" : "danger"}>
                      {a.reconciled ? "Reconciled" : "Reconciliation required"}
                    </Pill>
                  </li>
                ))}
              </ul>
              {view.closeProblem && (
                <p className="mt-4 text-sm text-destructive">{view.closeProblem}</p>
              )}
              <label className="mt-4 flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  className="mt-1 size-4"
                />
                I confirm these balances. Closing locks entries dated in this month and earlier.
              </label>
              <Button
                disabled={!ready || !confirmed}
                onClick={close}
                className={`mt-4 ${actionClass}`}
              >
                <LockKeyhole />
                Close month
              </Button>
            </Card>
          )}
        </>
      )}
      <Card title="Closed periods">
        <DataTable
          rowKey={(r) => r.month}
          rows={view?.closedPeriods ?? []}
          empty={error ? "Could not load closed periods" : "No closed periods yet"}
          cols={[
            { label: "Month", cell: (r) => r.month, primary: true },
            {
              label: "Closed by",
              cell: (r) => nameOf(r.closedBy),
            },
            { label: "Closed at", cell: (r) => dateTimeOf(r.closedAt) },
            {
              label: "Action",
              cell: (r) => (
                <Button variant="outline" onClick={() => setMonth(r.month)}>
                  View report
                </Button>
              ),
            },
          ]}
        />
      </Card>
    </ModulePage>
  );
}
