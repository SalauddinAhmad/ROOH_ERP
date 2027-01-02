import { createFileRoute } from "@tanstack/react-router";
import { usePortalStudent } from "@/components/app/context";
import { Empty, ListCard, PortalPage, dmy } from "@/components/app/portal-ui";
import { Card, ProgressBar } from "@/components/app/ui";

export const Route = createFileRoute("/portal/attendance")({
  head: () => ({
    meta: [
      { title: "Attendance — ROOH Student Portal" },
      {
        name: "description",
        content: "Present, absent and late days marked by the class teacher.",
      },
    ],
  }),
  component: Attendance,
});

const LABEL = {
  P: ["Present", "bg-success-soft text-success"],
  A: ["Absent", "bg-destructive/10 text-destructive"],
  L: ["Late", "bg-brand-soft text-brand"],
} as const;

function Attendance() {
  const s = usePortalStudent();
  const a = s.attendance;
  const days = s.attendanceDays ?? [];
  const total = a.present + a.absent + a.late;
  // Late still counts as attended, same rule as the teacher's attendance sheet.
  const pct = total ? Math.round(((a.present + a.late) / total) * 100) : 0;
  return (
    <PortalPage
      title="Attendance"
      subtitle={`${s.className} · Section ${s.section} · Session ${s.session}`}
    >
      {!s.attendanceDays ? null : total ? (
        <>
          <Card>
            <p className="text-4xl font-bold text-primary">{pct}%</p>
            <p className="mb-3 text-sm text-muted-foreground">
              Attended {a.present + a.late} of {total} school days marked
            </p>
            <ProgressBar value={pct} />
          </Card>
          <div className="grid grid-cols-3 gap-3">
            {(["P", "A", "L"] as const).map((k) => (
              <div key={k} className={`rounded-3xl p-4 text-center ${LABEL[k][1]}`}>
                <p className="text-2xl font-bold">
                  {k === "P" ? a.present : k === "A" ? a.absent : a.late}
                </p>
                <p className="text-xs font-semibold">{LABEL[k][0]}</p>
              </div>
            ))}
          </div>
          <h2 className="font-semibold text-primary">Day by day</h2>
          <ListCard>
            {days.slice(0, 60).map((d) => (
              <div key={d.date} className="flex items-center justify-between py-3 text-sm">
                <span>{dmy(d.date)}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${LABEL[d.mark][1]}`}
                >
                  {LABEL[d.mark][0]}
                </span>
              </div>
            ))}
          </ListCard>
        </>
      ) : (
        <Empty text="No attendance has been marked yet" />
      )}
    </PortalPage>
  );
}
