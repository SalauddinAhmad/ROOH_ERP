import { createFileRoute } from "@tanstack/react-router";
import { Card, PageHeader, Pill, ProgressBar } from "@/components/app/ui";
import { useEmployeeCtx } from "@/components/app/context";
import { kpiRating, kpiTotal } from "@/lib/staff-data";

export const Route = createFileRoute("/staff/performance")({
  head: () => ({ meta: [{ title: "KPI Performance — ROOH Staff Workspace" }] }),
  component: Performance,
});

function Performance() {
  const e = useEmployeeCtx();
  const total = kpiTotal(e);
  const deg = (total / 100) * 360;

  return (
    <div className="space-y-5">
      <PageHeader
        title="KPI performance"
        subtitle="This month · scores update as tasks are submitted and reviewed"
      />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="flex flex-col items-center justify-center text-center">
          <div
            className="grid size-40 place-items-center rounded-full"
            style={{ background: `conic-gradient(var(--brand) ${deg}deg, var(--muted) 0)` }}
          >
            <div className="grid size-32 place-items-center rounded-full bg-card">
              <div>
                <p className="text-4xl font-bold text-primary">{total}</p>
                <p className="text-xs text-muted-foreground">out of 100</p>
              </div>
            </div>
          </div>
          <div className="mt-4">
            <Pill tone={total >= 80 ? "success" : total >= 70 ? "brand" : "danger"}>
              {kpiRating(total)}
            </Pill>
          </div>
        </Card>

        <Card title="Score breakdown" className="lg:col-span-2">
          <div className="space-y-4">
            {e.kpis.map((k) => (
              <div key={k.id}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{k.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Target {k.target} · Weight {k.weight}%
                    </p>
                  </div>
                  <span className="text-sm font-bold text-primary">{k.score}%</span>
                </div>
                <ProgressBar value={k.score} tone={k.score >= 90 ? "success" : "brand"} />
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card title="Daily checklist — last 10 working days">
        <div className="flex h-40 items-end gap-2">
          {e.history.map((v, i) => (
            <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[10px] text-muted-foreground">{v}%</span>
              <div
                className={`w-full rounded-t-lg ${v === 100 ? "bg-primary" : v >= 75 ? "bg-brand" : "bg-destructive/60"}`}
                style={{ height: `${v * 0.85}%` }}
              />
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Each bar is one day's share of checklist tasks submitted.
        </p>
      </Card>
    </div>
  );
}
