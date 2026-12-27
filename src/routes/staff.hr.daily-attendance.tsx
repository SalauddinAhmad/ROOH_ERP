import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card, Pill, StatCard } from "@/components/app/ui";
import { EmpCell, HRPage, useStaffFilter } from "@/components/app/hr-ui";
import { DateField } from "@/components/app/DateField";
import { DataTable, FilterSelect, PrintBtn } from "@/components/app/forms";
import { CalendarCheck, Clock, UserX } from "lucide-react";
import { empAttendance, hhmm, usePayroll } from "@/lib/payroll-store";
import { fmtDate } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/hr/daily-attendance")({
  head: () => ({
    meta: [{ title: "Daily Attendance — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: Daily,
});

function Daily() {
  const f = useStaffFilter();
  const ps = usePayroll((s) => s);
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const [date, setDate] = useState(y.toISOString().slice(0, 10)),
    [status, setStatus] = useState("");
  const rows = f.list.map((e) => ({ e, r: empAttendance(e, ps).find((x) => x.date === date) }));
  const shown = rows.filter(
    (x) =>
      !status ||
      (status === "Late"
        ? x.r?.status === "Late"
        : status === "Over Time"
          ? (x.r?.overtime ?? 0) > 0
          : !x.r || x.r.status === "Absent"),
  );
  return (
    <HRPage
      title="Daily Attendance"
      subtitle={`Daily attendance report · ${fmtDate(date)}`}
      action={<PrintBtn />}
    >
      <Card>
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-3">
            <DateField label="" value={date} onChange={setDate} />
            <FilterSelect
              value={status}
              onChange={setStatus}
              options={["Late", "Over Time", "Absent / no record"]}
              placeholder="All"
            />
          </div>
          {f.ui}
        </div>
      </Card>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          icon={CalendarCheck}
          label="Present"
          value={String(rows.filter((x) => x.r && x.r.status !== "Absent").length)}
          tone="success"
        />
        <StatCard
          icon={Clock}
          label="Late"
          value={String(rows.filter((x) => x.r?.status === "Late").length)}
          tone="brand"
        />
        <StatCard
          icon={UserX}
          label="Absent / no record"
          value={String(rows.filter((x) => !x.r || x.r.status === "Absent").length)}
          tone="danger"
        />
      </div>
      <Card>
        <DataTable
          rowKey={(x) => x.e.id}
          rows={shown}
          cols={[
            { label: "Employee", cell: (x) => <EmpCell e={x.e} />, primary: true },
            { label: "In", cell: (x) => x.r?.inTime ?? "—" },
            { label: "Out", cell: (x) => x.r?.outTime ?? "—" },
            { label: "Late", cell: (x) => hhmm(x.r?.late ?? 0) },
            { label: "Over time", cell: (x) => hhmm(x.r?.overtime ?? 0) },
            {
              label: "Status",
              cell: (x) => (
                <Pill
                  tone={
                    !x.r || x.r.status === "Absent"
                      ? "danger"
                      : x.r.status === "Late"
                        ? "brand"
                        : "success"
                  }
                >
                  {x.r?.status ?? "No record"}
                </Pill>
              ),
            },
          ]}
        />
      </Card>
    </HRPage>
  );
}
