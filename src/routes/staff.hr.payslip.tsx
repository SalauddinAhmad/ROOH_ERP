import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card } from "@/components/app/ui";
import { HRPage, MonthSelect, Payslip, empOptions, useMonth } from "@/components/app/hr-ui";
import { PickFirst } from "@/components/app/academics-ui";
import { PrintBtn, inputCls } from "@/components/app/forms";
import { useHR } from "@/lib/hr-store";
import { payslipOf, usePayroll, type PayRow } from "@/lib/payroll-store";
import { amountInWords, printPad } from "@/lib/print-pad";

const tk = (n: number) => `৳${Math.round(n).toLocaleString("en-IN")}`;
function padPayslips(rows: PayRow[], month: string) {
  printPad({
    title: `Payslip — ${month}`,
    subtitle:
      rows.length === 1 ? `${rows[0]!.name} (${rows[0]!.empId})` : `${rows.length} employees`,
    tables: rows.flatMap((r) => [
      [
        ["Employee", `${r.name} · ${r.empId}`],
        ["Designation / Department", `${r.designation} · ${r.department}`],
        [
          "Payable days",
          `${r.payableDays} of ${r.workingDays} (absent ${r.absent}, late ${r.late})`,
        ],
      ],
      [
        ["Earnings", "Amount", "Deductions", "Amount"],
        ["Basic", tk(r.basic), "Absent", tk(r.absentDeduction)],
        ["Allowance", tk(r.allowance), "Late", tk(r.lateDeduction)],
        ["Overtime", tk(r.overtime), "Lunch", tk(r.lunch)],
        ["Festival", tk(r.festival), "Loan", tk(r.loan)],
        ["Adjustment", tk(r.adjustmentAdd), "AIT", tk(r.ait)],
        ["", "", "Other", tk(r.otherDeduction)],
        ["Total earning", tk(r.totalEarning), "Total deduction", tk(r.totalDeduction)],
      ],
      [
        ["Net pay", tk(r.net)],
        ["In words", amountInWords(r.net)],
        ["Pay type", r.payType],
      ],
    ]),
    signatures: ["Prepared By", "Checked By (HR)", "Approved By (MD)", "Employee"],
  });
}

export const Route = createFileRoute("/staff/hr/payslip")({
  head: () => ({ meta: [{ title: "Payslip — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: PayslipPage,
});

function PayslipPage() {
  const emps = useHR((s) => s.employees);
  const ps = usePayroll((s) => s);
  const [month, setMonth] = useMonth();
  const [empId, setEmp] = useState("");
  const run = ps.runs[month];
  const list = empId === "*" ? emps : emps.filter((e) => e.id === empId);
  const rows = list.map((e) =>
    run?.submitted
      ? (run.rows.find((r) => r.empId === e.id) ?? payslipOf(e, month, ps))
      : payslipOf(e, month, ps),
  );
  return (
    <HRPage
      title="Payslip"
      subtitle="Printable salary slip for one employee or everyone."
      action={
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!rows.length}
            onClick={() => padPayslips(rows, month)}
            className="rounded-full border px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            Print on school pad
          </button>
          <PrintBtn label="Print payslips" />
        </div>
      }
    >
      <div className="print:hidden">
        <Card>
          <div className="grid gap-2 sm:grid-cols-3">
            <MonthSelect value={month} onChange={setMonth} />
            <select
              value={empId}
              onChange={(e) => setEmp(e.target.value)}
              className={inputCls}
              aria-label="Employee"
            >
              <option value="">Select employee</option>
              <option value="*">All employees</option>
              {empOptions(emps).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </Card>
      </div>
      {!rows.length ? (
        <PickFirst what="an employee" />
      ) : (
        <div className="space-y-6">
          {rows.map((r) => (
            <Payslip key={r.empId} r={r} month={month} submitted={Boolean(run?.submitted)} />
          ))}
        </div>
      )}
    </HRPage>
  );
}
