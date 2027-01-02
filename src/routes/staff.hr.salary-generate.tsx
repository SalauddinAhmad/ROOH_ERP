import { Link, createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Banknote, Calculator, Users } from "lucide-react";
import { Card, Pill, StatCard } from "@/components/app/ui";
import {
  HRPage,
  MonthSelect,
  Payslip,
  useMonth,
  useStaffFilter,
  useStaffName,
} from "@/components/app/hr-ui";
import { useEmployeeCtx } from "@/components/app/context";
import { GhostBtn, inputCls } from "@/components/app/forms";
import {
  grossOf,
  isManagingDirector,
  monthsWithSheet,
  salarySheet,
  sheetStatus,
  usePayroll,
  withoutApprovedSalary,
  type PayRow,
} from "@/lib/payroll-store";
import { monthLabel } from "@/lib/fee-store";
import { fmtDate, taka } from "@/lib/portal-data";
import { thisMonth } from "@/lib/dates";
import { payrollServer } from "@/lib/hr-payroll-client";

export const Route = createFileRoute("/staff/hr/salary-generate")({
  head: () => ({
    meta: [{ title: "Salary Generate — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: SalaryGenerate,
});

const COLS: [keyof PayRow, string][] = [
  ["workingDays", "Working days"],
  ["absent", "Absent"],
  ["late", "Late"],
  ["halfDay", "Half day"],
  ["preJoinDays", "Before joining"],
  ["postExitDays", "After last day"],
  ["specialLeave", "Special leave"],
  ["shortLeave", "Short leave"],
  ["unauthorised", "Unauthorised"],
  ["payableDays", "Payable days"],
  ["basic", "Basic"],
  ["gross", "Gross"],
  ["perDay", "Per day"],
  ["allowance", "Allowance"],
  ["overtime", "Overtime"],
  ["festival", "Festival bonus"],
  ["adjustmentAdd", "Adjustment"],
  ["arrears", "Arrears"],
  ["totalEarning", "Total earning"],
  ["absentDeduction", "Absent ded."],
  ["lateDeduction", "Late ded."],
  ["halfDayDeduction", "Half-day ded."],
  ["joinDeduction", "Joining ded."],
  ["exitDeduction", "Leaving ded."],
  ["lunch", "Lunch"],
  ["otherDeduction", "Other ded."],
  ["loan", "Loan"],
  ["ait", "AIT"],
  ["arrearsAit", "AIT on arrears"],
  ["totalDeduction", "Total deduction"],
  ["net", "Net payable"],
];
const MONEY = new Set<keyof PayRow>([
  "basic",
  "gross",
  "perDay",
  "allowance",
  "overtime",
  "festival",
  "adjustmentAdd",
  "arrears",
  "totalEarning",
  "absentDeduction",
  "lateDeduction",
  "halfDayDeduction",
  "joinDeduction",
  "exitDeduction",
  "lunch",
  "otherDeduction",
  "loan",
  "ait",
  "arrearsAit",
  "totalDeduction",
  "net",
]);

const STATUS_TONE = {
  Draft: "neutral",
  Returned: "danger",
  "Waiting for approval": "brand",
  Approved: "success",
} as const;

const OPEN_STATUSES = ["Waiting for approval", "Returned"] as const;

function SalaryGenerate() {
  const me = useEmployeeCtx();
  const f = useStaffFilter();
  const nameOf = useStaffName();
  const [month, setMonth] = useMonth();
  const ps = usePayroll((s) => s);
  const run = ps.runs[month];
  const status = sheetStatus(month, ps);
  const isDraft = status === "Draft" || status === "Returned";
  const isDirector = isManagingDirector(me.id);
  // The page opens on this month, so other months that need work are linked.
  const otherMonths = OPEN_STATUSES.map((status) => ({
    status,
    months: monthsWithSheet(status, ps).filter((m) => m !== month),
  })).filter((group) => group.months.length > 0);
  const lastReturn = run?.returns?.at(-1);
  const sheet = salarySheet(month, ps);
  const rows = sheet.filter((r) => f.list.some((e) => e.id === r.empId));
  const unapproved = status === "Approved" ? [] : withoutApprovedSalary(month, ps);
  const [sure, setSure] = useState(false),
    [reason, setReason] = useState(""),
    [view, setView] = useState<PayRow | null>(null),
    [busy, setBusy] = useState(false);
  const openMonth = (m: string) => {
    setMonth(m);
    setView(null);
    setSure(false);
    setReason("");
  };
  const finish = (err: string | null, done: string) => {
    if (err) return void toast.error(err);
    toast.success(done);
    setView(null);
    setSure(false);
    setReason("");
  };
  const send = async (write: () => Promise<string | null>, done: string) => {
    setBusy(true);
    const err = await write();
    setBusy(false);
    finish(err, done);
  };
  const submit = async () => {
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    await send(
      () => payrollServer.submitRun(month, sheet),
      `Salary for ${monthLabel(month)} sent to the Managing Director`,
    );
  };
  const approve = async () => {
    if (!sure) return void toast.error("Please tick “I have checked this salary sheet”");
    await send(
      () => payrollServer.decideRun(month, "Approve", ""),
      `Salary for ${monthLabel(month)} approved — payslips are final`,
    );
  };
  const sendBack = async () =>
    send(
      () => payrollServer.decideRun(month, "Return", reason),
      `Salary for ${monthLabel(month)} returned to HR`,
    );
  return (
    <HRPage
      title="Salary Generate"
      subtitle="Monthly salary sheet from attendance, leave, overtime, allowances, adjustments and AIT."
    >
      <Card>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <MonthSelect value={month} onChange={openMonth} />
            <Pill tone={STATUS_TONE[status]}>{status}</Pill>
            {run && (status === "Approved" || status === "Waiting for approval") && (
              <span className="text-xs text-muted-foreground">
                Sent {fmtDate(run.generatedOn)}
                {run.submittedBy && ` by ${nameOf(run.submittedBy)}`}
                {run.approvedOn &&
                  ` · Approved ${fmtDate(run.approvedOn)} by ${nameOf(run.approvedBy ?? "")}`}
              </span>
            )}
          </div>
          {otherMonths.map(({ status, months }) => (
            <div
              key={status}
              className="mt-3 flex flex-wrap items-center gap-2 text-sm print:hidden"
            >
              {status}:
              {months.map((m) => (
                <GhostBtn key={m} onClick={() => openMonth(m)}>
                  {monthLabel(m)}
                </GhostBtn>
              ))}
            </div>
          ))}
          {f.ui}
        </div>
      </Card>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={Users} label="Employees" value={String(rows.length)} />
        <StatCard
          icon={Calculator}
          label="Total earning"
          value={taka(rows.reduce((a, r) => a + r.totalEarning, 0))}
        />
        <StatCard
          icon={Banknote}
          label="Net payable"
          value={taka(rows.reduce((a, r) => a + r.net, 0))}
          tone="brand"
        />
      </div>
      {status === "Returned" && lastReturn && (
        <p className="rounded-2xl bg-muted p-4 text-sm print:hidden">
          The Managing Director returned this sheet on {fmtDate(lastReturn.on)}:{" "}
          <b className="break-words">{lastReturn.reason}</b>. Correct it and send it again.
        </p>
      )}
      {unapproved.length > 0 && (
        <p className="rounded-2xl bg-muted p-4 text-sm print:hidden">
          These gross salaries are not approved by a second person yet:{" "}
          <b>
            {unapproved.map((e) => `${e.name} (${e.id}) ${taka(grossOf(e, month, ps))}`).join(", ")}
          </b>
          .{" "}
          <Link to="/staff/hr/salary-management" className="font-semibold text-brand underline">
            Send them for approval in Salary Management
          </Link>
        </p>
      )}
      <Card title={`Salary sheet · ${monthLabel(month)}`}>
        <p className="mb-2 text-xs text-muted-foreground print:hidden">
          Scroll sideways — the employee name stays fixed on the left.
        </p>
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full min-w-[2600px] text-xs">
            <thead className="sticky top-0 z-20 bg-card">
              <tr className="border-b text-left text-muted-foreground">
                <th className="sticky left-0 z-10 w-10 bg-card py-2 pr-2">Sl.</th>
                <th className="sticky left-10 z-10 min-w-44 bg-card shadow-[4px_0_6px_-4px_var(--color-border)]">
                  Employee
                </th>
                <th>Department</th>
                <th>Designation</th>
                <th>Joining date</th>
                {COLS.map(([, l]) => (
                  <th key={l} className="px-1">
                    {l}
                  </th>
                ))}
                <th>Remarks</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.empId} className="border-b last:border-0">
                  <td className="sticky left-0 z-10 w-10 bg-card py-2 pr-2">{i + 1}</td>
                  <td className="sticky left-10 z-10 min-w-44 bg-card shadow-[4px_0_6px_-4px_var(--color-border)]">
                    <b className="text-primary">{r.name}</b>
                    <span className="block font-mono text-muted-foreground">{r.empId}</span>
                  </td>
                  <td>{r.department}</td>
                  <td>{r.designation}</td>
                  <td>{r.joined}</td>
                  {COLS.map(([k]) => (
                    <td key={k} className={`px-1 ${k === "net" ? "font-bold text-brand" : ""}`}>
                      {MONEY.has(k) ? taka((r[k] as number | undefined) ?? 0) : String(r[k] ?? 0)}
                    </td>
                  ))}
                  <td>{r.remarks || "—"}</td>
                  <td>
                    <GhostBtn onClick={() => setView(r)}>View</GhostBtn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {status === "Waiting for approval" && !isDirector && (
          <p className="mt-4 rounded-2xl bg-muted p-4 text-sm print:hidden">
            This sheet is waiting for the Managing Director. Nothing in this month can be changed
            until it is approved or returned.
          </p>
        )}
        {status === "Waiting for approval" && isDirector && (
          <div className="mt-4 space-y-4 print:hidden">
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={sure}
                  onChange={(e) => setSure(e.target.checked)}
                  className="size-4 accent-brand"
                />{" "}
                I have checked this salary sheet
              </label>
              <button
                type="button"
                onClick={approve}
                disabled={busy}
                className="h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground"
              >
                Approve salary
              </button>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-0 flex-1 basis-60 space-y-1 text-xs text-muted-foreground">
                If something is wrong, write what HR has to correct
                <input
                  value={reason}
                  maxLength={300}
                  onChange={(e) => setReason(e.target.value)}
                  className={inputCls}
                />
              </label>
              <button
                type="button"
                onClick={sendBack}
                disabled={busy}
                className="h-11 rounded-xl border px-5 text-sm font-semibold"
              >
                Return to HR
              </button>
            </div>
          </div>
        )}
        {isDraft && month > thisMonth() && (
          <p className="mt-4 rounded-2xl bg-muted p-4 text-sm print:hidden">
            {monthLabel(month)} has not started yet. This is only a preview and cannot be submitted.
          </p>
        )}
        {isDraft && month <= thisMonth() && isDirector && (
          <p className="mt-4 rounded-2xl bg-muted p-4 text-sm print:hidden">
            HR prepares this sheet and sends it to you for approval.
          </p>
        )}
        {isDraft && month <= thisMonth() && !isDirector && (
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={sure}
                onChange={(e) => setSure(e.target.checked)}
                className="size-4 accent-brand"
              />{" "}
              Are you sure to submit?
            </label>
            <button
              type="button"
              onClick={submit}
              disabled={busy}
              className="h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground"
            >
              Send for approval
            </button>
            <span className="text-xs text-muted-foreground">
              Add festival bonus in Adjustment & Overtime before sending.
            </span>
          </div>
        )}
      </Card>
      {view && (
        <div className="space-y-2">
          <div className="flex justify-end print:hidden">
            <GhostBtn onClick={() => setView(null)}>Close</GhostBtn>
          </div>
          <Payslip r={view} month={month} status={status} />
        </div>
      )}
    </HRPage>
  );
}
