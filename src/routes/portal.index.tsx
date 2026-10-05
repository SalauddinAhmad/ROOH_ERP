import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarCheck, Clock, BookMarked, Trophy, ChevronRight, Wallet } from "lucide-react";
import { usePortalStudent } from "./portal";
import { feeSummary, fmtDate, HOMEWORK, NOTICES, ROUTINE, taka } from "@/lib/portal-data";

export const Route = createFileRoute("/portal/")({
  head: () => ({ meta: [{ title: "Home — ROOH Student Portal" }] }),
  component: PortalHome,
});

function PortalHome() {
  const s = usePortalStudent();
  const fs = feeSummary(s);
  const a = s.attendance;
  const pct = Math.round((a.present / (a.present + a.absent)) * 100);
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-3xl bg-hero p-6 text-primary-foreground sm:p-8">
        <p className="text-sm text-primary-foreground/70">{greet},</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">{s.name.split(" ")[0]} 👋</h1>
        <p className="mt-1 text-sm text-primary-foreground/70">{s.className} · Section {s.section} · Roll {s.roll} · {s.session}</p>
        {fs.due.length > 0 && (
          <Link to="/portal/fees" className="mt-5 flex items-center justify-between rounded-2xl bg-primary-foreground/10 p-4 backdrop-blur transition hover:bg-primary-foreground/15">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-brand"><Wallet className="size-5 text-brand-foreground" /></span>
              <div>
                <p className="text-sm font-semibold">{taka(fs.total)} due</p>
                <p className="text-xs text-primary-foreground/70">{fs.nextDue && `Pay by ${fmtDate(fs.nextDue.dueDate)}`}</p>
              </div>
            </div>
            <ChevronRight className="size-5" />
          </Link>
        )}
        <div className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-brand/25 blur-3xl" />
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={CalendarCheck} label="Attendance" value={`${pct}%`} sub={`${a.present} days present`} />
        <Stat icon={Clock} label="Late arrivals" value={String(a.late)} sub="This term" />
        <Stat icon={BookMarked} label="Homework" value={String(HOMEWORK.filter((h) => !h.done).length)} sub="Pending" />
        <Stat icon={Trophy} label="Last result" value="A+" sub="Final Term" />
      </section>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Today's classes" className="lg:col-span-2" link="/portal/academics">
          <div className="divide-y">
            {ROUTINE.slice(0, 4).map((r) => (
              <div key={r.time} className="flex items-center gap-4 py-3">
                <div className="w-14 text-sm font-semibold text-primary">{r.time}</div>
                <div className="h-9 w-1 rounded-full bg-brand/70" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{r.subject}</p>
                  <p className="truncate text-xs text-muted-foreground">{r.teacher} · Room {r.room}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Notices">
          <div className="space-y-3">
            {NOTICES.map((n) => {
              const d = new Date(n.date);
              return (
                <div key={n.title} className="flex gap-3">
                  <div className="grid w-12 shrink-0 place-items-center rounded-xl bg-brand-soft py-1.5 text-center">
                    <span className="text-lg leading-none font-bold text-accent-foreground">{d.getDate()}</span>
                    <span className="text-[10px] text-accent-foreground uppercase">{d.toLocaleString("en", { month: "short" })}</span>
                  </div>
                  <div>
                    <p className="text-sm font-medium">{n.title}</p>
                    <span className="mt-1 inline-block rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-secondary-foreground">{n.tag}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      <Card title="Homework" link="/portal/academics">
        <div className="grid gap-3 sm:grid-cols-3">
          {HOMEWORK.map((h) => (
            <div key={h.title} className="rounded-2xl border p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-brand">{h.subject}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${h.done ? "bg-success-soft text-success" : "bg-muted text-muted-foreground"}`}>{h.done ? "Done" : `Due ${h.due}`}</span>
              </div>
              <p className="mt-2 text-sm">{h.title}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function Stat({ icon: Icon, label, value, sub }: { icon: typeof Clock; label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl border bg-card p-4 shadow-soft">
      <span className="grid size-9 place-items-center rounded-xl bg-secondary"><Icon className="size-4 text-primary" /></span>
      <p className="mt-3 text-2xl font-bold text-primary">{value}</p>
      <p className="text-xs font-medium">{label}</p>
      <p className="text-[11px] text-muted-foreground">{sub}</p>
    </div>
  );
}

export function Card({ title, link, className = "", children }: { title: string; link?: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`rounded-3xl border bg-card p-5 shadow-soft ${className}`}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold text-primary">{title}</h2>
        {link && <Link to={link} className="text-xs font-semibold text-brand">View all</Link>}
      </div>
      {children}
    </section>
  );
}
