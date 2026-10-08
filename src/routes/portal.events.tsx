import { createFileRoute } from "@tanstack/react-router";
import { Empty, ListCard, PortalPage, dmy } from "@/components/app/portal-ui";
import { KIND_STYLE, iso, useCalendarItems } from "@/lib/calendar-store";

export const Route = createFileRoute("/portal/events")({
  head: () => ({ meta: [{ title: "Events & News — ROOH Student Portal" }, { name: "description", content: "School events, holidays and news." }] }),
  component: Events,
});

function Events() {
  const today = iso(new Date());
  const all = useCalendarItems().filter((i) => i.kind !== "Meeting" && i.kind !== "Exam");
  const up = all.filter((i) => i.to >= today).sort((a, b) => a.from.localeCompare(b.from));
  const past = all.filter((i) => i.to < today).sort((a, b) => b.from.localeCompare(a.from));
  const list = (rows: typeof all) => (
    <ListCard>
      {rows.map((e) => (
        <div key={e.id} className="flex gap-3 py-3.5">
          <span className={`mt-1.5 size-2.5 shrink-0 rounded-full ${KIND_STYLE[e.kind].dot}`} />
          <div className="min-w-0"><p className="font-medium">{e.title}</p><p className="text-xs text-muted-foreground">{e.kind} · {dmy(e.from)}{e.to !== e.from && ` – ${dmy(e.to)}`}</p>{e.note && <p className="mt-1 text-sm text-muted-foreground">{e.note}</p>}</div>
        </div>
      ))}
    </ListCard>
  );
  return (
    <PortalPage title="Events & News">
      <h2 className="font-semibold text-primary">Upcoming</h2>
      {up.length ? list(up) : <Empty text="No upcoming events" />}
      {past.length > 0 && <><h2 className="font-semibold text-primary">Past</h2>{list(past)}</>}
    </PortalPage>
  );
}
