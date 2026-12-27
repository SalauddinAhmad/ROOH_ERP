import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card } from "@/components/app/ui";
import { HRPage, MonthSelect, Payslip, empOptions, useMonth } from "@/components/app/hr-ui";
import { PickFirst } from "@/components/app/academics-ui";
import { PrintBtn, inputCls } from "@/components/app/forms";
import { useHR } from "@/lib/hr-store";
import {
  payslipLines,
  salarySheet,
  sheetStatus,
  usePayroll,
  type PayLine,
  type PayRow,
  type SheetStatus,
} from "@/lib/payroll-store";
import { monthLabel } from "@/lib/fee-store";
import { taka } from "@/lib/portal-data";
import { amountInWords, printPad } from "@/lib/print-pad";

const cellsOf = (line?: PayLine) => (line ? [line.label, taka(line.amount)] : ["", ""]);
/** Earnings and deductions side by side, with the same lines as the payslip on screen. */
function payTable(r: PayRow) {
  const { earnings, deductions } = payslipLines(r);
  const lines = Array.from({ length: Math.max(earnings.length, deductions.length) }, (_, i) => [
    ...cellsOf(earnings[i]),
    ...cellsOf(deductions[i]),
  ]);
  return [
    ["Earnings", "Amount", "Deductions", "Amount"],
    ...lines,
    ["Total earning", taka(r.totalEarning), "Total deduction", taka(r.totalDeduction)],
  ];
}
function padPayslips(rows: PayRow[], month: string, status: SheetStatus) {
  const who =
    rows.length === 1 ? `${rows[0]!.name} (${rows[0]!.empId})` : `${rows.length} employees`;
  printPad({
    title: `Payslip — ${month}`,
    subtitle: status === "Approved" ? who : `${who} · Not approved yet`,
    tables: rows.flatMap((r) => [
      [
        ["Employee", `${r.name} · ${r.empId}`],
        ["Designation / Department", `${r.designation} · ${r.department}`],
        [
          "Payable days",
          `${r.payableDays} of ${r.workingDays} (absent ${r.absent}, late ${r.late})`,
        ],
        ["Basic salary", taka(r.basic)],
      ],
      payTable(r),
      [
        ["Net pay", taka(r.net)],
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
  const status = sheetStatus(month, ps);
  const rows = salarySheet(month, ps).filter((r) => empId === "*" || r.empId === empId);
  return (
    <HRPage
      title="Payslip"
      subtitle="Printable salary slip for one employee or everyone."
      action={
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!rows.length}
            onClick={() => padPayslips(rows, month, status)}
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
      {!empId ? (
        <PickFirst what="an employee" />
      ) : !rows.length ? (
        <p className="rounded-2xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
          {status === "Approved" || status === "Waiting for approval"
            ? `The salary of ${monthLabel(month)} was submitted without this employee, so there is no payslip.`
            : `This employee does not work here in ${monthLabel(month)}, so there is no payslip.`}
        </p>
      ) : (
        <div className="space-y-6">
          {rows.map((r) => (
            <Payslip key={r.empId} r={r} month={month} status={status} />
          ))}
        </div>
      )}
    </HRPage>
  );
}
