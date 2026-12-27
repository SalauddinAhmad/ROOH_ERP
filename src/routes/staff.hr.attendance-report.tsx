import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card } from "@/components/app/ui";
import { EmpCell, HRPage, useStaffFilter } from "@/components/app/hr-ui";
import { DateField } from "@/components/app/DateField";
import { DataTable, FilterSelect, PrintBtn } from "@/components/app/forms";
import { empAttendance, hhmm, usePayroll } from "@/lib/payroll-store";
import { fmtDate } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/hr/attendance-report")({
  head: () => ({
    meta: [{ title: "Attendance Report — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: Report,
});

const csvCell = (v: string | number) =>
  `"${String(v)
    .replace(/"/g, '""')
    .replace(/^[=+\-@]/, "'$&")}"`;

function Report() {
  const f = useStaffFilter();
  const ps = usePayroll((s) => s);
  const d = new Date();
  const to0 = d.toISOString().slice(0, 10);
  d.setDate(d.getDate() - 30);
  const [type, setType] = useState("Summary"),
    [from, setFrom] = useState(d.toISOString().slice(0, 10)),
    [to, setTo] = useState(to0);
  const data = f.list.map((e) => {
    const rows = empAttendance(e, ps).filter((r) => r.date >= from && r.date <= to);
    return {
      e,
      rows,
      present: rows.filter((r) => r.status !== "Absent").length,
      late: rows.filter((r) => r.status === "Late").length,
      ot: rows.filter((r) => r.overtime > 0).length,
      worked: rows.reduce((a, r) => a + r.worked, 0),
    };
  });
  const csv = () => {
    const lines = [
      ["Employee ID", "Name", "Designation", "Present", "Late", "Overtime days", "Worked"]
        .map(csvCell)
        .join(","),
      ...data.map((x) =>
        [x.e.id, x.e.name, x.e.designation, x.present, x.late, x.ot, hhmm(x.worked)]
          .map(csvCell)
          .join(","),
      ),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    a.download = `attendance-${from}-to-${to}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <HRPage
      title="Attendance Report"
      subtitle={`${fmtDate(from)} to ${fmtDate(to)}`}
      action={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={csv}
            className="h-11 rounded-xl border px-4 text-sm font-semibold text-primary print:hidden"
          >
            CSV
          </button>
          <PrintBtn />
        </div>
      }
    >
      <div className="print:hidden">
        <Card>
          <div className="space-y-2">
            <div className="grid gap-2 sm:grid-cols-3">
              <FilterSelect
                value={type}
                onChange={setType}
                options={["Attendance", "Summary"]}
                placeholder="Type"
              />
              <DateField label="" value={from} onChange={setFrom} />
              <DateField label="" value={to} onChange={setTo} />
            </div>
            {f.ui}
          </div>
        </Card>
      </div>
      {type === "Summary" ? (
        <Card>
          <DataTable
            rowKey={(x) => x.e.id}
            rows={data}
            cols={[
              { label: "Employee", cell: (x) => <EmpCell e={x.e} />, primary: true },
              { label: "Designation", cell: (x) => x.e.designation },
              { label: "Present days", cell: (x) => x.present },
              { label: "Late days", cell: (x) => x.late },
              { label: "Overtime days", cell: (x) => x.ot },
              { label: "Total working time", cell: (x) => hhmm(x.worked) },
            ]}
          />
        </Card>
      ) : (
        data.map((x) => (
          <Card
            key={x.e.id}
            title={`${x.e.name} (${x.e.id}) · ${x.e.designation} — Present ${x.present} · Late ${x.late} · Overtime ${x.ot}`}
          >
            <DataTable
              rowKey={(r) => r.date}
              rows={x.rows}
              empty="No records"
              cols={[
                { label: "Date", cell: (r) => fmtDate(r.date), primary: true },
                { label: "In", cell: (r) => r.inTime },
                { label: "Out", cell: (r) => r.outTime },
                { label: "Late", cell: (r) => hhmm(r.late) },
                { label: "Over time", cell: (r) => hhmm(r.overtime) },
                { label: "Working time", cell: (r) => hhmm(r.worked) },
              ]}
            />
          </Card>
        ))
      )}
    </HRPage>
  );
}
