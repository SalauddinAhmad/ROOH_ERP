import { createFileRoute } from "@tanstack/react-router";
import { Card } from "@/components/app/ui";
import { EmpCell, HRPage, MonthSelect, useMonth } from "@/components/app/hr-ui";
import { DataTable, PrintBtn } from "@/components/app/forms";
import { useHR } from "@/lib/hr-store";
import { pKey, salarySheet, usePayroll } from "@/lib/payroll-store";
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
  // Only what the salary sheet of the month pays: nobody who has left, and the rate of a submitted month.
  const rows = salarySheet(month, ps).filter((r) => r.overtime > 0);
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
          rowKey={(r) => r.empId}
          rows={rows}
          empty="No overtime entered for this month"
          cols={[
            {
              label: "Employee",
              cell: (r) => {
                const e = emps.find((x) => x.id === r.empId);
                return e ? <EmpCell e={e} /> : r.name;
              },
              primary: true,
            },
            { label: "Designation", cell: (r) => r.designation },
            { label: "Hours", cell: (r) => ps.overtime[pKey(r.empId, month)] ?? 0 },
            { label: "Amount", cell: (r) => taka(r.overtime) },
          ]}
        />
        <p className="mt-3 text-right text-sm font-bold text-primary">
          Total: {taka(rows.reduce((total, r) => total + r.overtime, 0))}
        </p>
      </Card>
    </HRPage>
  );
}
