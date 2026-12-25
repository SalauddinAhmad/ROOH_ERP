import { Link, createFileRoute } from "@tanstack/react-router";
import {
  BookMarked,
  CalendarCheck,
  ClipboardList,
  Clock,
  NotebookPen,
  PenLine,
  Trophy,
} from "lucide-react";
import { usePortalStudent } from "@/components/app/context";
import { PortalPage } from "@/components/app/portal-ui";

export const Route = createFileRoute("/portal/academics")({
  head: () => ({
    meta: [
      { title: "Academics — ROOH Student Portal" },
      {
        name: "description",
        content: "Routine, attendance, diary, class work, homework, tests and results.",
      },
    ],
  }),
  component: Academics,
});

const LINKS = [
  { to: "/portal/routine", label: "Class Routine", icon: Clock },
  { to: "/portal/attendance", label: "Attendance", icon: CalendarCheck },
  { to: "/portal/diary", label: "eDiary", icon: NotebookPen },
  { to: "/portal/classwork", label: "Class Work", icon: PenLine },
  { to: "/portal/homework", label: "Homework", icon: BookMarked },
  { to: "/portal/class-tests", label: "Class Test", icon: ClipboardList },
  { to: "/portal/results", label: "Results", icon: Trophy },
] as const;

function Academics() {
  const s = usePortalStudent();
  return (
    <PortalPage title="Academics" subtitle={`${s.className} · Section ${s.section}`}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {LINKS.map(({ to, label, icon: I }) => (
          <Link
            key={to}
            to={to}
            className="rounded-3xl border bg-card p-4 shadow-soft transition active:scale-[0.98]"
          >
            <span className="grid size-11 place-items-center rounded-2xl bg-secondary">
              <I className="size-5 text-primary" />
            </span>
            <p className="mt-3 text-sm font-semibold">{label}</p>
          </Link>
        ))}
      </div>
    </PortalPage>
  );
}
