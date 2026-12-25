import { createFileRoute } from "@tanstack/react-router";
import { Card } from "@/components/app/ui";
import { EmpCell, HRPage, MonthSelect, useMonth } from "@/components/app/hr-ui";
import { DataTable, PrintBtn } from "@/components/app/forms";
import { useHR } from "@/lib/hr-store";
import { pKey, usePayroll } from "@/lib/payroll-store";
import { taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/hr/overtime-payroll")({
  head: () => ({
    meta: [{ title: "Overtime Payroll — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: OtPayroll,
});

function OtPayroll() {
  const [month, setMonth] = useMonth();
  const emps = useHR((s) => s.employees);
  const ps = usePayroll((s) => s);
  const rows = emps
    .map((e) => ({ e, h: ps.overtime[pKey(e.id, month)] ?? 0 }))
    .filter((x) => x.h > 0);
  return (
    <HRPage
      title="Overtime Payroll"
      subtitle={`Overtime paid at ${taka(ps.otRate)} per hour.`}
      action={<PrintBtn />}
    >
      <Card>
        <MonthSelect value={month} onChange={setMonth} />
      </Card>
      <Card>
        <DataTable
          rowKey={(x) => x.e.id}
          rows={rows}
          empty="No overtime entered for this month"
          cols={[
            { label: "Employee", cell: (x) => <EmpCell e={x.e} />, primary: true },
            { label: "Designation", cell: (x) => x.e.designation },
            { label: "Hours", cell: (x) => x.h },
            { label: "Amount", cell: (x) => taka(Math.round(x.h * ps.otRate)) },
          ]}
        />
        <p className="mt-3 text-right text-sm font-bold text-primary">
          Total: {taka(rows.reduce((a, x) => a + Math.round(x.h * ps.otRate), 0))}
        </p>
      </Card>
    </HRPage>
  );
}
