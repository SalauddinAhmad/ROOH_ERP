import { createFileRoute } from "@tanstack/react-router";
import { Card } from "@/components/app/ui";
import { HRPage, MonthSelect, useMonth } from "@/components/app/hr-ui";
import { DataTable, PrintBtn } from "@/components/app/forms";
import { monthsWithSheet, salarySheet, sheetStatus, usePayroll } from "@/lib/payroll-store";
import { monthLabel } from "@/lib/fee-store";
import { taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/hr/salary-report")({
  head: () => ({
    meta: [{ title: "Salary Report by HR — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: SalaryReport,
});

function SalaryReport() {
  const [month, setMonth] = useMonth();
  const ps = usePayroll((s) => s);
  const rows = salarySheet(month, ps);
  const depts = [...new Set(rows.map((r) => r.department))].map((d) => {
    const rs = rows.filter((r) => r.department === d);
    return {
      d,
      n: rs.length,
      gross: rs.reduce((a, r) => a + r.gross, 0),
      earn: rs.reduce((a, r) => a + r.totalEarning, 0),
      ded: rs.reduce((a, r) => a + r.totalDeduction, 0),
      net: rs.reduce((a, r) => a + r.net, 0),
    };
  });
  const prev = monthsWithSheet("Approved", ps).reverse();
  return (
    <HRPage
      title="Salary Report by HR"
      subtitle={`Department-wise salary summary · ${monthLabel(month)}${` (${sheetStatus(month, ps).toLowerCase()})`}`}
      action={<PrintBtn />}
    >
      <Card>
        <div className="flex flex-wrap items-center gap-3">
          <MonthSelect value={month} onChange={setMonth} />
          {prev.length > 0 && (
            <span className="text-xs text-muted-foreground">
              Approved months: {prev.map(monthLabel).join(", ")}
            </span>
          )}
        </div>
      </Card>
      <Card>
        <DataTable
          rowKey={(x) => x.d}
          rows={depts}
          cols={[
            { label: "Department", cell: (x) => x.d, primary: true },
            { label: "Staff", cell: (x) => x.n },
            { label: "Gross", cell: (x) => taka(x.gross) },
            { label: "Total earning", cell: (x) => taka(x.earn) },
            { label: "Deduction", cell: (x) => taka(x.ded) },
            { label: "Net payable", cell: (x) => <b className="text-brand">{taka(x.net)}</b> },
          ]}
        />
        <p className="mt-3 text-right text-sm font-bold text-primary">
          Grand total net: {taka(depts.reduce((a, x) => a + x.net, 0))}
        </p>
      </Card>
    </HRPage>
  );
}
