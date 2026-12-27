import { Link, createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Banknote, Calculator, Users } from "lucide-react";
import { Card, Pill, StatCard } from "@/components/app/ui";
import { HRPage, MonthSelect, Payslip, useMonth, useStaffFilter } from "@/components/app/hr-ui";
import { useEmployeeCtx } from "@/components/app/context";
import { GhostBtn } from "@/components/app/forms";
import {
  grossOf,
  payroll,
  salarySheet,
  usePayroll,
  withoutApprovedSalary,
  type PayRow,
} from "@/lib/payroll-store";
import { monthLabel } from "@/lib/fee-store";
import { taka } from "@/lib/portal-data";
import { thisMonth } from "@/lib/dates";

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

function SalaryGenerate() {
  const me = useEmployeeCtx();
  const f = useStaffFilter();
  const [month, setMonth] = useMonth();
  const ps = usePayroll((s) => s);
  const run = ps.runs[month];
  const sheet = salarySheet(month, ps);
  const rows = sheet.filter((r) => f.list.some((e) => e.id === r.empId));
  const unapproved = run?.submitted ? [] : withoutApprovedSalary(month, ps);
  const [sure, setSure] = useState(false),
    [view, setView] = useState<PayRow | null>(null);
  const submit = () => {
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    const err = payroll.submitRun(month, me.id);
    if (err) toast.error(err);
    else toast.success(`Salary for ${monthLabel(month)} submitted — payslips are final`);
  };
  return (
    <HRPage
      title="Salary Generate"
      subtitle="Monthly salary sheet from attendance, leave, overtime, allowances, adjustments and AIT."
    >
      <Card>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <MonthSelect
              value={month}
              onChange={(m) => {
                setMonth(m);
                setView(null);
              }}
            />
            <Pill tone={run?.submitted ? "success" : "neutral"}>
              {run?.submitted ? `Submitted ${run.generatedOn}` : "Draft — live calculation"}
            </Pill>
          </div>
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
        {!run?.submitted && month > thisMonth() && (
          <p className="mt-4 rounded-2xl bg-muted p-4 text-sm print:hidden">
            {monthLabel(month)} has not started yet. This is only a preview and cannot be submitted.
          </p>
        )}
        {!run?.submitted && month <= thisMonth() && (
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
              className="h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground"
            >
              Submit salary
            </button>
            <span className="text-xs text-muted-foreground">
              Add festival bonus in Adjustment & Overtime before submitting.
            </span>
          </div>
        )}
      </Card>
      {view && (
        <div className="space-y-2">
          <div className="flex justify-end print:hidden">
            <GhostBtn onClick={() => setView(null)}>Close</GhostBtn>
          </div>
          <Payslip r={view} month={month} submitted={Boolean(run?.submitted)} />
        </div>
      )}
    </HRPage>
  );
}
