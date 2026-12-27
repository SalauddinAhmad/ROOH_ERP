import { createFileRoute } from "@tanstack/react-router";
import { Card } from "@/components/app/ui";
import { EmpCell, HRPage, MonthSelect, useMonth, useStaffFilter } from "@/components/app/hr-ui";
import { DataTable, PrintBtn } from "@/components/app/forms";
import { salarySheet, usePayroll, type PayRow } from "@/lib/payroll-store";
import { taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/hr/ait-report")({
  head: () => ({
    meta: [{ title: "AIT Report — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: AitReport,
});

/** The tax taken from this month's salary, with the tax on arrears paid in it. */
const taxOf = (r: PayRow) => r.ait + (r.arrearsAit ?? 0);

function AitReport() {
  const f = useStaffFilter();
  const [month, setMonth] = useMonth();
  const ps = usePayroll((s) => s);
  const rows = salarySheet(month, ps).filter((r) => f.list.some((e) => e.id === r.empId));
  return (
    <HRPage
      title="AIT Report"
      subtitle="Income tax deducted from salary for the month."
      action={<PrintBtn />}
    >
      <Card>
        <div className="space-y-2">
          <MonthSelect value={month} onChange={setMonth} />
          {f.ui}
        </div>
      </Card>
      <Card>
        <DataTable
          rowKey={(r) => r.empId}
          rows={rows}
          cols={[
            {
              label: "Employee",
              cell: (r) => <EmpCell e={{ id: r.empId, name: r.name }} />,
              primary: true,
            },
            { label: "Designation", cell: (r) => r.designation },
            { label: "Gross", cell: (r) => taka(r.gross) },
            { label: "AIT this month", cell: (r) => taka(taxOf(r)) },
            { label: "Yearly estimate", cell: (r) => taka(r.ait * 12) },
          ]}
        />
        <p className="mt-3 text-sm font-semibold text-primary">
          Total AIT: {taka(rows.reduce((total, r) => total + taxOf(r), 0))}
        </p>
      </Card>
    </HRPage>
  );
}
