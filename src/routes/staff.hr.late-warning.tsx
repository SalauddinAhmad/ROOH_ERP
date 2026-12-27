import { createFileRoute } from "@tanstack/react-router";
import { Card, Pill } from "@/components/app/ui";
import { EmpCell, HRPage, MonthSelect, useMonth } from "@/components/app/hr-ui";
import { DataTable, PrintBtn } from "@/components/app/forms";
import { useHR } from "@/lib/hr-store";
import { salarySheet, usePayroll } from "@/lib/payroll-store";
import { monthLabel } from "@/lib/fee-store";

export const Route = createFileRoute("/staff/hr/late-warning")({
  head: () => ({
    meta: [{ title: "Late Warning — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: LateWarning,
});

function LateWarning() {
  const [month, setMonth] = useMonth();
  const emps = useHR((s) => s.employees);
  const ps = usePayroll((s) => s);
  // The same lates as on the salary sheet, so a warning always matches the day that was deducted.
  const sheet = salarySheet(month, ps);
  // A submitted sheet keeps the rule it was made with, also after the rule is changed.
  const lateRule = sheet[0]?.record?.lateRule ?? ps.lateRule;
  const rows = sheet.filter((r) => r.late > 0).sort((a, b) => b.late - a.late);
  const warn = (n: number) =>
    n >= lateRule * 2
      ? "Final warning"
      : n >= lateRule
        ? "Warning — 1 day salary deducted"
        : "Reminder";
  return (
    <HRPage
      title="Late Warning"
      subtitle={`Warning report · ${monthLabel(month)} · every ${lateRule} lates cost one day's salary`}
      action={<PrintBtn />}
    >
      <Card>
        <MonthSelect value={month} onChange={setMonth} />
      </Card>
      <Card>
        <DataTable
          rowKey={(r) => r.empId}
          rows={rows}
          empty="Nobody was late this month"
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
            { label: "Department", cell: (r) => r.department },
            { label: "Total late", cell: (r) => r.late },
            {
              label: "Warning",
              cell: (r) => (
                <Pill tone={r.late >= lateRule ? "danger" : "brand"}>{warn(r.late)}</Pill>
              ),
            },
          ]}
        />
      </Card>
    </HRPage>
  );
}
