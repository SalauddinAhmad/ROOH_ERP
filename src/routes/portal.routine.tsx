import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { usePortalStudent } from "@/components/app/context";
import { Empty, ListCard, PortalPage } from "@/components/app/portal-ui";
import { DAYS, classKey, dayOf, useAcademics, type Day } from "@/lib/academic-store";
import { useHR } from "@/lib/hr-store";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/portal/routine")({
  head: () => ({
    meta: [
      { title: "Class Routine — ROOH Student Portal" },
      { name: "description", content: "Daily class timetable set by the school." },
    ],
  }),
  component: Routine,
});

function Routine() {
  const s = usePortalStudent();
  const [day, setDay] = useState<Day>(dayOf(today()) ?? "Sunday");
  const slots = useAcademics((a) => a.routine[classKey(s.className, s.section)]?.[day] ?? []);
  const periods = useAcademics((a) => a.periods);
  const emps = useHR((h) => h.employees);
  const rows = periods.map((p, i) => ({ p, slot: slots[i] })).filter((r) => r.slot?.subject);
  return (
    <PortalPage title="Class Routine" subtitle={`${s.className} · Section ${s.section} · Sun–Thu`}>
      <div className="grid grid-cols-5 gap-1.5">
        {DAYS.map((d) => (
          <button
            key={d}
            onClick={() => setDay(d)}
            className={`rounded-2xl py-2.5 text-xs font-semibold transition ${d === day ? "bg-primary text-primary-foreground shadow-soft" : "border bg-card text-muted-foreground"}`}
          >
            {d.slice(0, 3)}
          </button>
        ))}
      </div>
      {rows.length ? (
        <ListCard>
          {rows.map(({ p, slot }) => (
            <div key={p.no} className="flex items-center gap-4 py-3.5">
              <div className="w-16 text-sm font-semibold text-primary">
                {p.start}
                <p className="text-[11px] font-normal text-muted-foreground">{p.end}</p>
              </div>
              <div className="h-10 w-1 rounded-full bg-brand/70" />
              <div className="min-w-0">
                <p className="truncate font-medium">{slot!.subject}</p>
                <p className="truncate text-xs text-muted-foreground">
                  Period {p.no}
                  {slot!.teacherId
                    ? ` · ${emps.find((e) => e.id === slot!.teacherId)?.name ?? ""}`
                    : ""}
                </p>
              </div>
            </div>
          ))}
        </ListCard>
      ) : (
        <Empty text="No routine has been set for this day" />
      )}
    </PortalPage>
  );
}
