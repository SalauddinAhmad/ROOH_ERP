import { createFileRoute } from "@tanstack/react-router";
import { Card } from "@/components/app/ui";
import { EmpCell, HRPage, MonthSelect, useMonth, useStaffFilter } from "@/components/app/hr-ui";
import { DataTable, PrintBtn } from "@/components/app/forms";
import { payslipOf, usePayroll } from "@/lib/payroll-store";
import { taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/hr/ait-report")({
  head: () => ({
    meta: [{ title: "AIT Report — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: AitReport,
});

function AitReport() {
  const f = useStaffFilter();
  const [month, setMonth] = useMonth();
  const ps = usePayroll((s) => s);
  const rows = f.list.map((e) => ({ e, r: payslipOf(e, month, ps) }));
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
          rowKey={(x) => x.e.id}
          rows={rows}
          cols={[
            { label: "Employee", cell: (x) => <EmpCell e={x.e} />, primary: true },
            { label: "Designation", cell: (x) => x.e.designation },
            { label: "Gross", cell: (x) => taka(x.r.gross) },
            { label: "AIT this month", cell: (x) => taka(x.r.ait) },
            { label: "Yearly estimate", cell: (x) => taka(x.r.ait * 12) },
          ]}
        />
        <p className="mt-3 text-sm font-semibold text-primary">
          Total AIT: {taka(rows.reduce((a, x) => a + x.r.ait, 0))}
        </p>
      </Card>
    </HRPage>
  );
}
