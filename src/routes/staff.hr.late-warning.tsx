import { createFileRoute } from "@tanstack/react-router";
import { Card, Pill } from "@/components/app/ui";
import { EmpCell, HRPage, MonthSelect, useMonth } from "@/components/app/hr-ui";
import { DataTable, PrintBtn } from "@/components/app/forms";
import { useHR } from "@/lib/hr-store";
import { empAttendance, usePayroll } from "@/lib/payroll-store";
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
  const rows = emps
    .map((e) => ({
      e,
      late: empAttendance(e, ps).filter((r) => r.date.startsWith(month) && r.status === "Late")
        .length,
    }))
    .filter((x) => x.late > 0)
    .sort((a, b) => b.late - a.late);
  const warn = (n: number) =>
    n >= ps.lateRule * 2
      ? "Final warning"
      : n >= ps.lateRule
        ? "Warning — 1 day salary deducted"
        : "Reminder";
  return (
    <HRPage
      title="Late Warning"
      subtitle={`Warning report · ${monthLabel(month)} · every ${ps.lateRule} lates cost one day's salary`}
      action={<PrintBtn />}
    >
      <Card>
        <MonthSelect value={month} onChange={setMonth} />
      </Card>
      <Card>
        <DataTable
          rowKey={(x) => x.e.id}
          rows={rows}
          empty="Nobody was late this month"
          cols={[
            { label: "Employee", cell: (x) => <EmpCell e={x.e} />, primary: true },
            { label: "Designation", cell: (x) => x.e.designation },
            { label: "Department", cell: (x) => x.e.department },
            { label: "Total late", cell: (x) => x.late },
            {
              label: "Warning",
              cell: (x) => (
                <Pill tone={x.late >= ps.lateRule ? "danger" : "brand"}>{warn(x.late)}</Pill>
              ),
            },
          ]}
        />
      </Card>
    </HRPage>
  );
}
