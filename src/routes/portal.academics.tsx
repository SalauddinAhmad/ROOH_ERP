import { createFileRoute } from "@tanstack/react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePortalStudent } from "@/components/portal/context";
import { Card } from "@/components/portal/Card";
import { HOMEWORK, RESULTS, ROUTINE } from "@/lib/portal-data";

export const Route = createFileRoute("/portal/academics")({
  head: () => ({ meta: [{ title: "Academics — ROOH Student Portal" }] }),
  component: Academics,
});

const grade = (m: number) => (m >= 90 ? "A+" : m >= 80 ? "A" : m >= 70 ? "A-" : m >= 60 ? "B" : "C");

function Academics() {
  const s = usePortalStudent();
  const a = s.attendance;
  const total = a.present + a.absent;
  const avg = Math.round(RESULTS.reduce((x, r) => x + r.final, 0) / RESULTS.length);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-primary">Academics</h1>
      <Tabs defaultValue="routine">
        <TabsList className="grid h-11 w-full grid-cols-4 rounded-xl sm:w-auto">
          <TabsTrigger value="routine" className="rounded-lg">Routine</TabsTrigger>
          <TabsTrigger value="attendance" className="rounded-lg">Attendance</TabsTrigger>
          <TabsTrigger value="homework" className="rounded-lg">Homework</TabsTrigger>
          <TabsTrigger value="results" className="rounded-lg">Results</TabsTrigger>
        </TabsList>

        <TabsContent value="routine" className="mt-4">
          <Card title={`Class routine · ${s.className}-${s.section}`}>
            <div className="space-y-2">
              {ROUTINE.map((r) => (
                <div key={r.time} className="flex items-center gap-4 rounded-2xl bg-muted/60 p-3">
                  <div className="w-20 text-xs text-muted-foreground"><p className="font-semibold text-primary">{r.time}</p>{r.end}</div>
                  <div className="flex-1"><p className="font-medium">{r.subject}</p><p className="text-xs text-muted-foreground">{r.teacher}</p></div>
                  <span className="rounded-full bg-card px-2.5 py-1 text-xs">Room {r.room}</span>
                </div>
              ))}
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="attendance" className="mt-4">
          <Card title="Attendance this session">
            <div className="flex flex-col items-center gap-6 sm:flex-row">
              <div className="relative grid size-36 place-items-center rounded-full" style={{ background: `conic-gradient(var(--brand) ${(a.present / total) * 360}deg, var(--muted) 0)` }}>
                <div className="grid size-28 place-items-center rounded-full bg-card text-center">
                  <div><p className="text-3xl font-bold text-primary">{Math.round((a.present / total) * 100)}%</p><p className="text-xs text-muted-foreground">present</p></div>
                </div>
              </div>
              <div className="grid flex-1 grid-cols-3 gap-3">
                {[["Present", a.present, "text-success"], ["Absent", a.absent, "text-destructive"], ["Late", a.late, "text-brand"]].map(([l, v, c]) => (
                  <div key={l as string} className="rounded-2xl border p-4 text-center"><p className={`text-2xl font-bold ${c}`}>{v}</p><p className="text-xs text-muted-foreground">{l}</p></div>
                ))}
              </div>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="homework" className="mt-4">
          <Card title="Homework & diary">
            <div className="divide-y">
              {HOMEWORK.map((h) => (
                <div key={h.title} className="flex items-center justify-between gap-3 py-3">
                  <div><p className="text-xs font-semibold text-brand">{h.subject}</p><p className="text-sm">{h.title}</p></div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${h.done ? "bg-success-soft text-success" : "bg-muted text-muted-foreground"}`}>{h.done ? "Done" : `Due ${h.due}`}</span>
                </div>
              ))}
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="results" className="mt-4">
          <Card title={`Term results · Average ${avg}%`}>
            <div className="overflow-hidden rounded-2xl border">
              <table className="w-full text-sm">
                <thead className="bg-muted text-xs text-muted-foreground"><tr><th className="p-3 text-left">Subject</th><th className="p-3">Mid</th><th className="p-3">Final</th><th className="p-3">Grade</th></tr></thead>
                <tbody className="divide-y">
                  {RESULTS.map((r) => (
                    <tr key={r.subject}><td className="p-3 font-medium">{r.subject}</td><td className="p-3 text-center">{r.mid}</td><td className="p-3 text-center">{r.final}</td><td className="p-3 text-center"><span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-bold text-accent-foreground">{grade(r.final)}</span></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
