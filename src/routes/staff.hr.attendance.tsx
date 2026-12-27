import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Card, Pill } from "@/components/app/ui";
import { HRPage, empOptions } from "@/components/app/hr-ui";
import { useEmployeeCtx } from "@/components/app/context";
import { DateField } from "@/components/app/DateField";
import { DataTable, inputCls } from "@/components/app/forms";
import { useHR } from "@/lib/hr-store";
import { empAttendance, hhmm, payroll, usePayroll } from "@/lib/payroll-store";
import { fmtDate } from "@/lib/portal-data";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/hr/attendance")({
  head: () => ({
    meta: [{ title: "Employee Attendance — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: Attendance,
});

function Attendance() {
  const me = useEmployeeCtx();
  const emps = useHR((s) => s.employees);
  const ps = usePayroll((s) => s);
  const [emp, setEmp] = useState(""),
    [date, setDate] = useState(today()),
    [inT, setIn] = useState("08:00"),
    [outT, setOut] = useState("16:00");
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(today());
  const e = emps.find((x) => x.id === emp);
  const rows = e
    ? empAttendance(e, ps).filter((r) => (!from || r.date >= from) && (!to || r.date <= to))
    : [];
  const add = () => {
    if (!e) return void toast.error("Select an employee");
    if (date > today()) return void toast.error("Attendance cannot be added for a future date");
    const err = payroll.setManual(e.id, date, { inTime: inT, outTime: outT }, me.id);
    if (err) toast.error(err);
    else toast.success("Attendance saved");
  };
  return (
    <HRPage
      title="Attendance"
      subtitle="Machine/check-in records for each employee; HR can add or correct a day."
    >
      <Card title="Add attendance">
        <div className="grid items-end gap-3 sm:grid-cols-5">
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="text-xs font-semibold text-muted-foreground">Employee</span>
            <select
              value={emp}
              onChange={(x) => setEmp(x.target.value)}
              className={inputCls}
              aria-label="Employee"
            >
              <option value="">Select employee</option>
              {empOptions(emps).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <DateField label="Date" value={date} onChange={setDate} />
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-muted-foreground">In time</span>
            <input
              type="time"
              value={inT}
              onChange={(x) => setIn(x.target.value)}
              className={inputCls}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-muted-foreground">Out time</span>
            <input
              type="time"
              value={outT}
              onChange={(x) => setOut(x.target.value)}
              className={inputCls}
            />
          </label>
        </div>
        <button
          type="button"
          onClick={add}
          className="mt-4 h-11 rounded-xl bg-brand px-5 text-sm font-semibold text-brand-foreground"
        >
          Add Attendance
        </button>
      </Card>
      {e && (
        <Card title={`${e.name} (${e.id}) · ${e.designation}`}>
          <div className="mb-4 grid gap-2 sm:grid-cols-3">
            <DateField label="From" value={from} onChange={setFrom} />
            <DateField label="To" value={to} onChange={setTo} />
          </div>
          <DataTable
            rowKey={(r) => r.date}
            rows={rows}
            empty="No attendance in this range"
            cols={[
              { label: "Date", cell: (r) => fmtDate(r.date), primary: true },
              { label: "In", cell: (r) => r.inTime },
              { label: "Out", cell: (r) => r.outTime },
              { label: "Late", cell: (r) => hhmm(r.late) },
              { label: "Over time", cell: (r) => hhmm(r.overtime) },
              {
                label: "Status",
                cell: (r) => (
                  <Pill
                    tone={
                      r.status === "Absent" ? "danger" : r.status === "Late" ? "brand" : "success"
                    }
                  >
                    {r.status}
                    {ps.manual[e.id]?.[r.date] ? " · HR" : ""}
                  </Pill>
                ),
              },
            ]}
          />
        </Card>
      )}
    </HRPage>
  );
}
