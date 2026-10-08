import { createFileRoute } from "@tanstack/react-router";
import { usePortalStudent } from "@/components/app/context";
import { PortalPage } from "@/components/app/portal-ui";
import { Card, ProgressBar } from "@/components/app/ui";

export const Route = createFileRoute("/portal/attendance")({
  head: () => ({ meta: [{ title: "Attendance — ROOH Student Portal" }, { name: "description", content: "Present, absent and late days this session." }] }),
  component: Attendance,
});

function Attendance() {
  const s = usePortalStudent();
  const a = s.attendance;
  const total = a.present + a.absent;
  const pct = total ? Math.round((a.present / total) * 100) : 0;
  return (
    <PortalPage title="Attendance" subtitle={`Session ${s.session}`}>
      <Card>
        <p className="text-4xl font-bold text-primary">{pct}%</p>
        <p className="mb-3 text-sm text-muted-foreground">{a.present} of {total} school days present</p>
        <ProgressBar value={pct} />
      </Card>
      <div className="grid grid-cols-3 gap-3">
        {[["Present", a.present, "text-success bg-success-soft"], ["Absent", a.absent, "text-destructive bg-destructive/10"], ["Late", a.late, "text-brand bg-brand-soft"]].map(([k, v, c]) => (
          <div key={k as string} className={`rounded-3xl p-4 text-center ${c}`}><p className="text-2xl font-bold">{v}</p><p className="text-xs font-semibold">{k}</p></div>
        ))}
      </div>
    </PortalPage>
  );
}
