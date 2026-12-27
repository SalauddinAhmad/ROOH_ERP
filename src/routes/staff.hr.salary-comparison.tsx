import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card } from "@/components/app/ui";
import { EmpCell, HRPage, MonthSelect } from "@/components/app/hr-ui";
import { DataTable, PrintBtn } from "@/components/app/forms";
import { useHR } from "@/lib/hr-store";
import { salarySheet, usePayroll, type PayRow } from "@/lib/payroll-store";
import { roundTaka } from "@/lib/amount";
import { monthLabel } from "@/lib/fee-store";
import { taka } from "@/lib/portal-data";
import { addMonths, thisMonth } from "@/lib/dates";
import type { Employee } from "@/lib/staff-data";

export const Route = createFileRoute("/staff/hr/salary-comparison")({
  head: () => ({
    meta: [{ title: "Salary Comparison — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: Comparison,
});

const prevMonth = () => addMonths(thisMonth(), -1);
interface TwoMonths {
  e: Employee;
  first: PayRow | undefined;
  second: PayRow | undefined;
}
/** How much an amount changed. An employee who is not on a month's sheet counts as 0 in it. */
function diff(r: TwoMonths, amount: (row: PayRow) => number) {
  const n = roundTaka((r.second ? amount(r.second) : 0) - (r.first ? amount(r.first) : 0));
  return (
    <span className={n > 0 ? "text-success" : n < 0 ? "text-destructive" : "text-muted-foreground"}>
      {n > 0 ? "+" : ""}
      {taka(n)}
    </span>
  );
}
/** Joining, leaving or a missed sheet is not a raise or a cut. */
function increment(r: TwoMonths) {
  if (!r.first) return "Not on the first sheet";
  if (!r.second) return "Not on the second sheet";
  return diff(r, (m) => m.gross);
}

function Comparison() {
  const emps = useHR((s) => s.employees);
  const ps = usePayroll((s) => s);
  const [a, setA] = useState(prevMonth()),
    [b, setB] = useState(thisMonth());
  const firstSheet = salarySheet(a, ps),
    secondSheet = salarySheet(b, ps);
  const rows: TwoMonths[] = emps
    .map((e) => ({
      e,
      first: firstSheet.find((r) => r.empId === e.id),
      second: secondSheet.find((r) => r.empId === e.id),
    }))
    .filter((r) => r.first || r.second);
  return (
    <HRPage
      title="Salary Comparison"
      subtitle={`${monthLabel(a)} vs ${monthLabel(b)} — find what changed and why.`}
      action={<PrintBtn />}
    >
      <Card>
        <div className="flex flex-wrap gap-2">
          <MonthSelect value={a} onChange={setA} label="First month" />
          <MonthSelect value={b} onChange={setB} label="Second month" />
        </div>
      </Card>
      <Card>
        <DataTable
          rowKey={(r) => r.e.id}
          rows={rows}
          empty="Nobody is on the salary sheet of these months"
          cols={[
            { label: "Employee", cell: (r) => <EmpCell e={r.e} />, primary: true },
            { label: "Department", cell: (r) => r.e.department },
            {
              label: "Gross",
              cell: (r) => (
                <span>
                  {taka(r.second?.gross ?? 0)} {diff(r, (m) => m.gross)}
                </span>
              ),
            },
            {
              label: "Basic",
              cell: (r) => (
                <span>
                  {taka(r.second?.basic ?? 0)} {diff(r, (m) => m.basic)}
                </span>
              ),
            },
            { label: "Increment", cell: increment },
            { label: "Arrears", cell: (r) => diff(r, (m) => m.arrears ?? 0) },
            {
              label: "Others",
              cell: (r) => diff(r, (m) => m.allowance + m.overtime + m.adjustmentAdd),
            },
            { label: "Total earning", cell: (r) => diff(r, (m) => m.totalEarning) },
            {
              label: "Salary ded.",
              cell: (r) =>
                diff(
                  r,
                  (m) =>
                    m.absentDeduction +
                    m.lateDeduction +
                    (m.halfDayDeduction ?? 0) +
                    (m.joinDeduction ?? 0) +
                    (m.exitDeduction ?? 0) +
                    m.otherDeduction,
                ),
            },
            { label: "Lunch", cell: (r) => diff(r, (m) => m.lunch) },
            { label: "Loan adj.", cell: (r) => diff(r, (m) => m.loan) },
            { label: "AIT", cell: (r) => diff(r, (m) => m.ait + (m.arrearsAit ?? 0)) },
            { label: "Festival", cell: (r) => diff(r, (m) => m.festival) },
            { label: "Total deduction", cell: (r) => diff(r, (m) => m.totalDeduction) },
            {
              label: "Net payable",
              cell: (r) => (
                <span>
                  <b>{taka(r.second?.net ?? 0)}</b> {diff(r, (m) => m.net)}
                </span>
              ),
            },
          ]}
        />
      </Card>
    </HRPage>
  );
}
