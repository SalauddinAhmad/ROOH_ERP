import { createFileRoute } from "@tanstack/react-router";
import { CalendarCheck, Clock, LogIn, LogOut, TimerOff } from "lucide-react";
import { toast } from "sonner";
import { Card, HeroCard, PageHeader, Pill, StatCard } from "@/components/app/ui";
import { useEmployeeCtx } from "@/components/app/context";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { HrData } from "@/components/app/HrData";
import { attendanceLog } from "@/lib/hr-store";
import { payrollServer } from "@/lib/hr-payroll-client";
import { usePayroll } from "@/lib/payroll-store";
import { fmtDate } from "@/lib/portal-data";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/attendance")({
  head: () => ({ meta: [{ title: "My Attendance — ROOH Staff Workspace" }] }),
  component: () => (
    <HrData>
      <Attendance />
    </HrData>
  ),
});

function Attendance() {
  const me = useEmployeeCtx();
  // The office hours are the ones the school server holds for this person.
  const e = usePayroll((s) => s.people?.employees.find((x) => x.id === me.id)) ?? me;
  const checkins = usePayroll((s) => s.people?.checkins[me.id]) ?? [];
  const [busy, setBusy] = useState(false);
  const record = async (action: "in" | "out") => {
    setBusy(true);
    const err = await payrollServer.checkin(action, today());
    setBusy(false);
    if (err) toast.error(err);
    else toast.success(action === "in" ? "Checked in" : "Checked out");
  };
  const log = attendanceLog(e, checkins);
  const checkIn = checkins.find((c) => c.date === today());
  const present = log.filter((r) => r.status !== "Absent").length;
  const late = log.filter((r) => r.status === "Late").length;
  const absent = log.filter((r) => r.status === "Absent").length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="My attendance"
        subtitle={`Office hours ${e.workingHours.replace("-", " – ")}`}
      />
      <HeroCard>
        <p className="text-sm text-primary-foreground/70">{fmtDate(today())}</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div className="flex gap-8">
            <div>
              <p className="text-xs text-primary-foreground/60">In time</p>
              <p className="text-3xl font-bold">{checkIn?.inTime ?? "--:--"}</p>
            </div>
            <div>
              <p className="text-xs text-primary-foreground/60">Out time</p>
              <p className="text-3xl font-bold">{checkIn?.outTime ?? "--:--"}</p>
            </div>
          </div>
          {!checkIn?.inTime ? (
            <Button
              onClick={() => record("in")}
              disabled={busy}
              className="h-12 rounded-xl bg-brand px-6 text-brand-foreground hover:bg-brand/90"
            >
              <LogIn className="size-4" /> Check in
            </Button>
          ) : !checkIn.outTime ? (
            <Button
              onClick={() => record("out")}
              disabled={busy}
              className="h-12 rounded-xl bg-brand px-6 text-brand-foreground hover:bg-brand/90"
            >
              <LogOut className="size-4" /> Check out
            </Button>
          ) : (
            <Pill tone="success">Day complete</Pill>
          )}
        </div>
      </HeroCard>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          icon={CalendarCheck}
          label="Present"
          value={String(present)}
          sub={`of ${log.length} working days`}
          tone="success"
        />
        <StatCard
          icon={Clock}
          label="Late"
          value={String(late)}
          sub="Arrived after start time"
          tone={late > 3 ? "danger" : "brand"}
        />
        <StatCard
          icon={TimerOff}
          label="Absent"
          value={String(absent)}
          sub="No check-in"
          tone={absent ? "danger" : "default"}
        />
        <StatCard
          icon={Clock}
          label="Avg. late"
          value={`${late ? Math.round(log.reduce((a, r) => a + r.late, 0) / late) : 0} min`}
          sub="When late"
        />
      </section>

      <Card title="In & out record">
        <div className="-mx-5 overflow-x-auto px-5">
          <table className="w-full min-w-[480px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-2 font-medium">Date</th>
                <th className="font-medium">In</th>
                <th className="font-medium">Out</th>
                <th className="font-medium">Late</th>
                <th className="text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {log.map((r) => (
                <tr key={r.date}>
                  <td className="py-3 font-medium">{fmtDate(r.date)}</td>
                  <td>{r.inTime}</td>
                  <td>{r.outTime}</td>
                  <td className={r.late ? "text-brand" : "text-muted-foreground"}>
                    {r.late ? `${r.late} min` : "—"}
                  </td>
                  <td className="text-right">
                    <Pill
                      tone={
                        r.status === "Present"
                          ? "success"
                          : r.status === "Late"
                            ? "brand"
                            : "danger"
                      }
                    >
                      {r.status}
                    </Pill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
