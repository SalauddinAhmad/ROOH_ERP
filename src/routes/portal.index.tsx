import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CalendarCheck,
  NotebookPen,
  PencilRuler,
  BookMarked,
  ClipboardList,
  Clock,
  Trophy,
  CalendarDays,
  Award,
  BookOpenText,
  Wallet,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import { usePortalStudent } from "@/components/app/context";
import { Empty, dmy } from "@/components/app/portal-ui";
import { feeSummary, fmtDate, taka } from "@/lib/portal-data";
import { forGuardian, useCalendarItems, iso } from "@/lib/calendar-store";
import { useAcademics } from "@/lib/academic-store";

export const Route = createFileRoute("/portal/")({
  head: () => ({
    meta: [
      { title: "Home — ROOH Student Portal" },
      {
        name: "description",
        content:
          "Student and guardian home: attendance, diary, homework, results and school events.",
      },
    ],
  }),
  component: PortalHome,
});

type Tile = { to: string; label: string; icon: LucideIcon; cls: string };
const TILES: Tile[] = [
  {
    to: "/portal/attendance",
    label: "Attendance",
    icon: CalendarCheck,
    cls: "bg-success-soft text-success",
  },
  { to: "/portal/diary", label: "eDiary", icon: NotebookPen, cls: "bg-brand-soft text-brand" },
  {
    to: "/portal/classwork",
    label: "Class Work",
    icon: PencilRuler,
    cls: "bg-secondary text-primary",
  },
  { to: "/portal/homework", label: "Homework", icon: BookMarked, cls: "bg-secondary text-primary" },
  {
    to: "/portal/class-tests",
    label: "Class Test",
    icon: ClipboardList,
    cls: "bg-destructive/10 text-destructive",
  },
  { to: "/portal/routine", label: "Class Routine", icon: Clock, cls: "bg-brand-soft text-brand" },
  { to: "/portal/clubs", label: "ECA & Club", icon: Award, cls: "bg-success-soft text-success" },
  {
    to: "/portal/calendar",
    label: "Calendar",
    icon: CalendarDays,
    cls: "bg-brand-soft text-brand",
  },
  { to: "/portal/results", label: "Result", icon: Trophy, cls: "bg-secondary text-primary" },
  {
    to: "/portal/hifz",
    label: "Hifz & Arabic",
    icon: BookOpenText,
    cls: "bg-success-soft text-success",
  },
  { to: "/portal/fees", label: "Fees", icon: Wallet, cls: "bg-brand-soft text-brand" },
];

function Section({
  title,
  to,
  children,
}: {
  title: string;
  to: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-primary">{title}</h2>
        <Link to={to} className="flex items-center text-xs font-semibold text-brand">
          See all <ChevronRight className="size-4" />
        </Link>
      </div>
      {children}
    </section>
  );
}

function PortalHome() {
  const s = usePortalStudent();
  const fs = feeSummary(s);
  const today = iso(new Date());
  const items = useCalendarItems().filter((i) => forGuardian(i, s.className));
  const lessons = useAcademics((a) =>
    a.lessons.filter((l) => l.className === s.className && l.status === "Approved").slice(0, 3),
  );
  const events = items
    .filter((i) => i.kind !== "Exam" && i.to >= today)
    .sort((a, b) => a.from.localeCompare(b.from))
    .slice(0, 6);
  const exams = items
    .filter((i) => i.kind === "Exam" && i.to >= today)
    .sort((a, b) => a.from.localeCompare(b.from))
    .slice(0, 3);
  const initials = s.name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2);

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-hero p-5 text-primary-foreground sm:p-7">
        <div className="relative flex items-center gap-4">
          <div className="grid size-16 shrink-0 place-items-center rounded-2xl bg-primary-foreground/15 text-xl font-bold ring-2 ring-primary-foreground/20">
            {initials}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold sm:text-2xl">{s.name}</h1>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
              <span className="rounded-full bg-primary-foreground/15 px-2.5 py-1">
                {s.className}
              </span>
              <span className="rounded-full bg-primary-foreground/15 px-2.5 py-1">
                Section {s.section}
              </span>
              <span className="rounded-full bg-brand px-2.5 py-1 text-brand-foreground">
                {s.id}
              </span>
            </div>
          </div>
        </div>
        {fs.due.length > 0 && (
          <Link
            to="/portal/fees"
            className="relative mt-5 flex items-center justify-between rounded-2xl bg-primary-foreground/10 p-3.5 backdrop-blur transition hover:bg-primary-foreground/15"
          >
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-brand">
                <Wallet className="size-5 text-brand-foreground" />
              </span>
              <div>
                <p className="text-sm font-semibold">{taka(fs.total)} due</p>
                <p className="text-xs text-primary-foreground/70">
                  {fs.nextDue && `Pay by ${fmtDate(fs.nextDue.dueDate)}`}
                </p>
              </div>
            </div>
            <ChevronRight className="size-5" />
          </Link>
        )}
        <div className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-brand/25 blur-3xl" />
      </section>

      <section className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {TILES.map((t) => (
          <Link
            key={t.to}
            to={t.to}
            className="flex min-h-28 flex-col items-center justify-center gap-2.5 rounded-3xl border bg-card p-3 text-center shadow-soft transition active:scale-95 hover:-translate-y-0.5"
          >
            <span className={`grid size-12 place-items-center rounded-2xl ${t.cls}`}>
              <t.icon className="size-6" />
            </span>
            <span className="text-xs leading-tight font-semibold">{t.label}</span>
          </Link>
        ))}
      </section>

      <Section title="Daily lesson" to="/portal/lessons">
        {lessons.length ? (
          <div className="divide-y rounded-3xl border bg-card px-4 shadow-soft">
            {lessons.map((l) => (
              <div key={l.id} className="py-3">
                <p className="text-xs font-semibold text-brand">
                  {l.subject} · {l.week}
                </p>
                <p className="text-sm font-medium">{l.topic || l.chapter}</p>
              </div>
            ))}
          </div>
        ) : (
          <Empty text="No lesson plan for today" />
        )}
      </Section>

      <Section title="Events & news" to="/portal/events">
        {events.length ? (
          <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0">
            {events.map((e) => (
              <div
                key={e.id}
                className="w-64 shrink-0 snap-start rounded-3xl border bg-card p-4 shadow-soft sm:w-auto"
              >
                <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-semibold text-accent-foreground">
                  {e.kind}
                </span>
                <p className="mt-2 line-clamp-2 font-semibold">{e.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {dmy(e.from)}
                  {e.to !== e.from && ` – ${dmy(e.to)}`}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <Empty text="No upcoming events" />
        )}
      </Section>

      <Section title="Exam schedule" to="/portal/exams">
        {exams.length ? (
          <div className="divide-y rounded-3xl border bg-card px-4 shadow-soft">
            {exams.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-3 py-3">
                <p className="text-sm font-medium">{e.title}</p>
                <p className="shrink-0 text-xs text-muted-foreground">{dmy(e.from)}</p>
              </div>
            ))}
          </div>
        ) : (
          <Empty text="No exam schedule available" />
        )}
      </Section>
    </div>
  );
}
