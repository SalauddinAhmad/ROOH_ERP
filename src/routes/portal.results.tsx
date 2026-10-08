import { createFileRoute } from "@tanstack/react-router";
import { usePortalStudent } from "@/components/app/context";
import { PortalPage } from "@/components/app/portal-ui";
import { Card } from "@/components/app/ui";
import { RESULTS } from "@/lib/portal-data";

export const Route = createFileRoute("/portal/results")({
  head: () => ({ meta: [{ title: "Results — ROOH Student Portal" }, { name: "description", content: "Term results by subject." }] }),
  component: Results,
});

const grade = (n: number) => (n >= 80 ? "A+" : n >= 70 ? "A" : n >= 60 ? "A-" : n >= 50 ? "B" : n >= 40 ? "C" : "F");

function Results() {
  const s = usePortalStudent();
  const avg = Math.round(RESULTS.reduce((a, r) => a + r.final, 0) / RESULTS.length);
  return (
    <PortalPage title="Results" subtitle={`Session ${s.session}`}>
      <Card><p className="text-sm text-muted-foreground">Final Term average</p><p className="text-4xl font-bold text-primary">{avg}% <span className="text-xl text-brand">{grade(avg)}</span></p></Card>
      <Card title="Subjects">
        <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-4 text-sm">
          {["Subject", "Mid", "Final", "Grade"].map((h) => <span key={h} className="pb-2 text-xs font-semibold text-muted-foreground">{h}</span>)}
          {RESULTS.map((r) => [
            <span key={r.subject + "s"} className="border-t py-2.5 font-medium">{r.subject}</span>,
            <span key={r.subject + "m"} className="border-t py-2.5 text-right">{r.mid}</span>,
            <span key={r.subject + "f"} className="border-t py-2.5 text-right">{r.final}</span>,
            <span key={r.subject + "g"} className="border-t py-2.5 text-right font-bold text-primary">{grade(r.final)}</span>,
          ])}
        </div>
      </Card>
    </PortalPage>
  );
}
