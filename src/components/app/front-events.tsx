import { CalendarDays } from "lucide-react";
import { CrudPage, Pill } from "@/components/app/front-ui";
import { front, useFront, type Draft } from "@/lib/front-client";
import { EVENT_TYPES, type SchoolEvent } from "@/lib/front-rules";
import { today } from "@/lib/dates";

/** Events List (records first) and Create Events (form first) share one implementation. */
export function EventsPage({ create }: { create?: boolean }) {
  const events = useFront((s) => s.events);
  const rows = events ?? [];
  const t = today();
  const sorted = [...rows].sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  return (
    <CrudPage<SchoolEvent>
      title={create ? "Create Events" : "Events List"}
      subtitle={
        create
          ? "Plan a school event — venue clashes are blocked"
          : "All school events, upcoming and past"
      }
      icon={CalendarDays}
      noun="Event"
      rows={events && sorted}
      formOnly={create}
      stats={[
        { label: "Upcoming", value: String(rows.filter((r) => r.date >= t).length), tone: "brand" },
        { label: "Past", value: String(rows.filter((r) => r.date < t).length) },
        {
          label: "This month",
          value: String(rows.filter((r) => r.date.startsWith(t.slice(0, 7))).length),
          tone: "success",
        },
      ]}
      blank={() => ({
        name: "",
        type: "",
        date: t,
        start: "09:00",
        end: "12:00",
        venue: "",
        organizer: "",
        audience: "",
        description: "",
      })}
      fields={[
        { key: "name", label: "Event Name", kind: "text", required: true },
        { key: "type", label: "Event Type", kind: "select", options: EVENT_TYPES, required: true },
        { key: "date", label: "Date", kind: "date", required: true },
        { key: "venue", label: "Venue", kind: "text", required: true, max: 100 },
        { key: "start", label: "Start Time", kind: "time", required: true },
        { key: "end", label: "End Time", kind: "time", required: true },
        { key: "organizer", label: "Organizer", kind: "text", max: 100 },
        {
          key: "audience",
          label: "Audience",
          kind: "text",
          max: 100,
          placeholder: "e.g. Grade 1–5, Guardians",
        },
        { key: "description", label: "Description", kind: "textarea" },
      ]}
      cols={[
        {
          label: "Event",
          cell: (r) => (
            <>
              <p className="font-medium">{r.name}</p>
              <p className="text-xs text-muted-foreground">{r.venue}</p>
            </>
          ),
        },
        { label: "Type", cell: (r) => <Pill tone="info">{r.type}</Pill> },
        {
          label: "Date & time",
          cell: (r) => (
            <span className="whitespace-nowrap">
              {r.date} · {r.start}–{r.end}
            </span>
          ),
        },
        {
          label: "Status",
          cell: (r) =>
            r.date < t ? (
              <Pill>Done</Pill>
            ) : r.date === t ? (
              <Pill tone="success">Today</Pill>
            ) : (
              <Pill tone="brand">Upcoming</Pill>
            ),
        },
      ]}
      filter={{ label: "Type", options: EVENT_TYPES, get: (r) => r.type }}
      search={(r) => `${r.name} ${r.venue} ${r.organizer} ${r.audience} ${r.description}`}
      save={(d) => front.saveEvent(d as Draft<SchoolEvent>)}
      remove={(id) => front.remove("events", id)}
    />
  );
}
