import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Briefcase,
  Building2,
  CalendarDays,
  ChevronRight,
  ListChecks,
  Target,
  UserCheck,
} from "lucide-react";
import { Card, HeroCard, ProgressBar, StatCard } from "@/components/app/ui";
import { useEmployeeCtx } from "@/components/app/context";
import { useChecklist } from "@/components/app/useChecklist";
import { AdminDashboard } from "@/components/app/AdminDashboard";
import { kpiRating, kpiTotal } from "@/lib/staff-data";
import { fmtDate } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/")({
  head: () => ({ meta: [{ title: "Overview — ROOH Staff Workspace" }] }),
  component: StaffHome,
});

function StaffHome() {
  const e = useEmployeeCtx();
  return e.role === "super_admin" ? <AdminDashboard /> : <PersonalHome />;
}

function PersonalHome() {
  const e = useEmployeeCtx();
  const { pct, doneCount } = useChecklist(e);
  const kpi = kpiTotal(e);
  // New staff have no history yet.
  const avg = e.history.length
    ? `${Math.round(e.history.reduce((a, b) => a + b, 0) / e.history.length)}%`
    : "—";

  return (
    <div className="space-y-5">
      <HeroCard>
        <p className="text-sm text-primary-foreground/70">
          Today, {fmtDate(new Date().toISOString())}
        </p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Hello, {e.name.split(" ")[0]}</h1>
        <p className="mt-1 text-sm text-primary-foreground/70">
          {e.designation} · {e.department}
        </p>
        <Link
          to="/staff/checklist"
          className="mt-5 block rounded-2xl bg-primary-foreground/10 p-4 backdrop-blur transition hover:bg-primary-foreground/15"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">
              Today's checklist · {doneCount}/{e.checklist.length} done
            </p>
            <ChevronRight className="size-5" />
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-primary-foreground/15">
            <div
              className="h-full rounded-full bg-brand transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
        </Link>
      </HeroCard>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          icon={ListChecks}
          label="Today"
          value={`${pct}%`}
          sub="Checklist done"
          tone={pct === 100 ? "success" : "brand"}
        />
        <StatCard icon={CalendarDays} label="Last 10 days" value={avg} sub="Average completion" />
        <StatCard icon={Target} label="KPI score" value={String(kpi)} sub={kpiRating(kpi)} />
        <StatCard
          icon={UserCheck}
          label="Responsibilities"
          value={String(e.responsibilities.length)}
          sub="In your job description"
        />
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Job description" className="lg:col-span-2">
          <p className="text-sm text-muted-foreground">{e.jobSummary}</p>
          <h3 className="mt-4 mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Key responsibilities
          </h3>
          <ul className="space-y-2">
            {e.responsibilities.map((r, i) => (
              <li key={r} className="flex gap-3 text-sm">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-soft text-[11px] font-bold text-accent-foreground">
                  {i + 1}
                </span>
                {r}
              </li>
            ))}
          </ul>
        </Card>
        <div className="space-y-5">
          <Card title="Position">
            <dl className="space-y-3 text-sm">
              {[
                [Briefcase, "Designation", e.designation],
                [Building2, "Department", e.department],
                [UserCheck, "Reports to", e.reportsTo],
                [CalendarDays, "Joined", fmtDate(e.joined)],
              ].map(([I, k, v]) => {
                const Icon = I as typeof Briefcase;
                return (
                  <div key={k as string} className="flex gap-3">
                    <Icon className="mt-0.5 size-4 text-brand" />
                    <div>
                      <dt className="text-xs text-muted-foreground">{k as string}</dt>
                      <dd className="font-medium">{v as string}</dd>
                    </div>
                  </div>
                );
              })}
            </dl>
          </Card>
          <Card title="KPI this month" link="/staff/performance">
            <p className="text-3xl font-bold text-primary">
              {kpi}
              <span className="text-base text-muted-foreground">/100</span>
            </p>
            <p className="mb-3 text-xs text-muted-foreground">{kpiRating(kpi)}</p>
            <ProgressBar value={kpi} />
          </Card>
        </div>
      </div>
    </div>
  );
}
