import { Link } from "@tanstack/react-router";
import { Building2, CalendarOff, ChevronRight, LayoutGrid, Users } from "lucide-react";
import { Card, HeroCard, IconTile, Pill, StatCard } from "./ui";
import { useEmployeeCtx } from "./context";
import { useHR } from "@/lib/hr-store";
import { SECTIONS, pageCount } from "@/lib/modules";
import { fmtDate } from "@/lib/portal-data";

/** Super Admin home: whole-school overview and every section of the ERP. */
export function AdminDashboard() {
  const e = useEmployeeCtx();
  const employees = useHR((s) => s.employees);
  const leaves = useHR((s) => s.leaves);
  const branches = useHR((s) => s.branches);
  const pending = leaves.filter((l) => l.status === "Pending");
  const buildings = branches.reduce((a, b) => a + b.buildings.length, 0);
  const totalPages = SECTIONS.reduce((a, s) => a + pageCount(s), 0);

  return (
    <div className="space-y-5">
      <HeroCard>
        <p className="text-sm text-primary-foreground/70">Today, {fmtDate(new Date().toISOString())}</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">Welcome, {e.name.split(" ")[0]}</h1>
        <p className="mt-1 text-sm text-primary-foreground/70">{e.designation} · Full access to every branch and section</p>
        <div className="mt-5 flex flex-wrap gap-2">
          {branches.map((b) => (
            <span key={b.id} className="rounded-full bg-primary-foreground/10 px-3 py-1 text-xs font-semibold">{b.name} · {b.buildings.length} building</span>
          ))}
        </div>
      </HeroCard>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon={Users} label="Staff" value={String(employees.length)} sub="Active employees" />
        <StatCard icon={CalendarOff} label="Leave requests" value={String(pending.length)} sub="Waiting for decision" tone={pending.length ? "brand" : "success"} />
        <StatCard icon={Building2} label="Branches" value={String(branches.length)} sub={`${buildings} building`} />
        <StatCard icon={LayoutGrid} label="Sections" value={String(SECTIONS.length)} sub={`${totalPages} pages from old ERP`} />
      </section>

      <Card title="All sections">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SECTIONS.map((s) => (
            <Link key={s.id} to="/staff/m/$section" params={{ section: s.id }} className="flex items-center gap-3 rounded-2xl border p-4 transition hover:border-brand">
              <IconTile icon={s.icon} tone="brand" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-primary">{s.label}</p>
                <p className="truncate text-xs text-muted-foreground">{s.menus.map((m) => m.name).join(" · ")}</p>
              </div>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          ))}
        </div>
      </Card>

      <Card title="Pending leave" link="/staff/leave-requests">
        {pending.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">Nothing waiting</p>
        ) : (
          <ul className="divide-y">
            {pending.slice(0, 5).map((l) => (
              <li key={l.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <span className="min-w-0 truncate">{employees.find((x) => x.id === l.empId)?.name ?? l.empId} · {l.type}, {l.days} day</span>
                <Pill tone="brand">Pending</Pill>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
