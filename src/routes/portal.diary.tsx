import { createFileRoute } from "@tanstack/react-router";
import { Empty, ListCard, PortalPage, dmy } from "@/components/app/portal-ui";
import { useGuardianDiary } from "@/lib/academic-class-work-client";

export const Route = createFileRoute("/portal/diary")({
  head: () => ({
    meta: [
      { title: "eDiary — ROOH Student Portal" },
      { name: "description", content: "Daily notes from teachers." },
    ],
  }),
  component: Diary,
});

function Diary() {
  // The server returns only this student's own notes (guardian cookie), newest first.
  const notes = useGuardianDiary();
  const rows = [...(notes ?? [])].sort((x, y) => y.date.localeCompare(x.date));
  return (
    <PortalPage title="eDiary" subtitle="Notes from teachers">
      {!notes ? null : rows.length ? (
        <ListCard>
          {rows.map((d) => (
            <div key={d.id} className="py-3.5">
              <div className="flex justify-between gap-3">
                <span className="text-xs font-semibold text-brand">{d.subject}</span>
                <span className="text-[11px] text-muted-foreground">{dmy(d.date)}</span>
              </div>
              <p className="mt-1 text-sm">{d.note || "—"}</p>
            </div>
          ))}
        </ListCard>
      ) : (
        <Empty text="No diary notes yet" />
      )}
    </PortalPage>
  );
}
