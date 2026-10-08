import { createFileRoute } from "@tanstack/react-router";
import { usePortalStudent } from "@/components/app/context";
import { ListCard, PortalPage } from "@/components/app/portal-ui";
import { ROUTINE } from "@/lib/portal-data";

export const Route = createFileRoute("/portal/routine")({
  head: () => ({ meta: [{ title: "Class Routine — ROOH Student Portal" }, { name: "description", content: "Daily class timetable." }] }),
  component: Routine,
});

function Routine() {
  const s = usePortalStudent();
  return (
    <PortalPage title="Class Routine" subtitle={`${s.className} · Section ${s.section} · Sun–Thu`}>
      <ListCard>
        {ROUTINE.map((r) => (
          <div key={r.time} className="flex items-center gap-4 py-3.5">
            <div className="w-16 text-sm font-semibold text-primary">{r.time}<p className="text-[11px] font-normal text-muted-foreground">{r.end}</p></div>
            <div className="h-10 w-1 rounded-full bg-brand/70" />
            <div className="min-w-0"><p className="truncate font-medium">{r.subject}</p><p className="truncate text-xs text-muted-foreground">{r.teacher} · Room {r.room}</p></div>
          </div>
        ))}
      </ListCard>
    </PortalPage>
  );
}
