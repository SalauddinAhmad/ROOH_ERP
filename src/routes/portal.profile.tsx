import { createFileRoute } from "@tanstack/react-router";
import { usePortalStudent } from "@/components/portal/context";
import { Card } from "@/components/portal/Card";
import { fmtDate } from "@/lib/portal-data";

export const Route = createFileRoute("/portal/profile")({
  head: () => ({ meta: [{ title: "Profile — ROOH Student Portal" }] }),
  component: Profile,
});

function Profile() {
  const s = usePortalStudent();
  const rows = (r: [string, string][]) => (
    <dl className="divide-y">
      {r.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-4 py-3 text-sm"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>
      ))}
    </dl>
  );
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4 rounded-3xl border bg-card p-5 shadow-soft">
        <div className="grid size-16 place-items-center rounded-2xl bg-hero text-xl font-bold text-primary-foreground">{s.name.split(" ").map((p) => p[0]).join("")}</div>
        <div><h1 className="text-xl font-bold text-primary">{s.name}</h1><p className="text-sm text-muted-foreground">{s.id} · {s.className}-{s.section}</p></div>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Student">{rows([["Session", s.session], ["Campus", s.campus], ["Roll", String(s.roll)], ["House", s.house], ["Class teacher", s.classTeacher], ["Date of birth", fmtDate(s.dob)], ["Gender", s.gender], ["Blood group", s.bloodGroup]])}</Card>
        <Card title="Guardians">{rows([["Father", s.father], ["Father's phone", s.fatherPhone], ["Mother", s.mother], ["Mother's phone", s.motherPhone], ["Address", s.address]])}</Card>
      </div>
    </div>
  );
}
