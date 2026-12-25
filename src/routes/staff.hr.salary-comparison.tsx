import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card } from "@/components/app/ui";
import { EmpCell, HRPage, MonthSelect } from "@/components/app/hr-ui";
import { DataTable, PrintBtn } from "@/components/app/forms";
import { useHR } from "@/lib/hr-store";
import { payslipOf, thisMonth, usePayroll, type PayRow } from "@/lib/payroll-store";
import { monthLabel } from "@/lib/fee-store";
import { taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/hr/salary-comparison")({
  head: () => ({
    meta: [{ title: "Salary Comparison — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: Comparison,
});

const prevMonth = () => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return d.toISOString().slice(0, 7);
};
const diff = (n: number) => (
  <span className={n > 0 ? "text-success" : n < 0 ? "text-destructive" : "text-muted-foreground"}>
    {n > 0 ? "+" : ""}
    {taka(n)}
  </span>
);

function Comparison() {
  const emps = useHR((s) => s.employees);
  const ps = usePayroll((s) => s);
  const [a, setA] = useState(prevMonth()),
    [b, setB] = useState(thisMonth());
  const get = (m: string, id: string): PayRow | undefined =>
    ps.runs[m]?.rows.find((r) => r.empId === id) ??
    (() => {
      const e = emps.find((x) => x.id === id);
      return e ? payslipOf(e, m, ps) : undefined;
    })();
  const rows = emps.map((e) => ({ e, x: get(a, e.id)!, y: get(b, e.id)! }));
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
          cols={[
            { label: "Employee", cell: (r) => <EmpCell e={r.e} />, primary: true },
            { label: "Department", cell: (r) => r.e.department },
            {
              label: "Gross",
              cell: (r) => (
                <span>
                  {taka(r.y.gross)} {diff(r.y.gross - r.x.gross)}
                </span>
              ),
            },
            {
              label: "Basic",
              cell: (r) => (
                <span>
                  {taka(r.y.basic)} {diff(r.y.basic - r.x.basic)}
                </span>
              ),
            },
            { label: "Increment", cell: (r) => diff(r.y.gross - r.x.gross) },
            {
              label: "Others",
              cell: (r) =>
                diff(
                  r.y.allowance +
                    r.y.overtime +
                    r.y.adjustmentAdd -
                    (r.x.allowance + r.x.overtime + r.x.adjustmentAdd),
                ),
            },
            { label: "Total earning", cell: (r) => diff(r.y.totalEarning - r.x.totalEarning) },
            {
              label: "Salary ded.",
              cell: (r) =>
                diff(
                  r.y.absentDeduction +
                    r.y.lateDeduction +
                    (r.y.halfDayDeduction ?? 0) +
                    r.y.otherDeduction -
                    (r.x.absentDeduction +
                      r.x.lateDeduction +
                      (r.x.halfDayDeduction ?? 0) +
                      r.x.otherDeduction),
                ),
            },
            { label: "Lunch", cell: (r) => diff(r.y.lunch - r.x.lunch) },
            { label: "Loan adj.", cell: (r) => diff(r.y.loan - r.x.loan) },
            { label: "AIT", cell: (r) => diff(r.y.ait - r.x.ait) },
            { label: "Festival", cell: (r) => diff(r.y.festival - r.x.festival) },
            {
              label: "Total deduction",
              cell: (r) => diff(r.y.totalDeduction - r.x.totalDeduction),
            },
            {
              label: "Net payable",
              cell: (r) => (
                <span>
                  <b>{taka(r.y.net)}</b> {diff(r.y.net - r.x.net)}
                </span>
              ),
            },
          ]}
        />
      </Card>
    </HRPage>
  );
}
