import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { ChevronLeft, ChevronRight, Pencil, Trash2 } from "lucide-react";
import { Card } from "@/components/app/ui";
import { AcademicsPage } from "@/components/app/academics-ui";
import { useEmployeeCtx } from "@/components/app/context";
import { DateField } from "@/components/app/DateField";
import { Field, GhostBtn, SelectField, SubmitBtn, TextArea } from "@/components/app/forms";
import { DayList, Legend, MONTHS, MonthGrid } from "@/components/app/calendar-ui";
import { CAL_KINDS, KIND_STYLE, calendar, iso, useCalendarItems, type CalEntry, type CalKind } from "@/lib/calendar-store";
import { fmtDate } from "@/lib/portal-data";

const search = z.object({ year: z.number().int().min(2000).max(2100).optional(), month: z.number().int().min(0).max(11).optional() });

export const Route = createFileRoute("/staff/academics/calendar")({
  validateSearch: (s) => search.parse({ year: Number(s["year"]) || undefined, month: s["month"] === undefined || s["month"] === "" ? undefined : Number(s["month"]) }),
  head: () => ({ meta: [{ title: "Academic Calendar — ROOH ERP" }, { name: "description", content: "Full-year school calendar of holidays, exams, events, tours and meetings." }, { name: "robots", content: "noindex" }] }),
  component: CalendarPage,
});

function CalendarPage() {
  const me = useEmployeeCtx();
  const q = Route.useSearch();
  const items = useCalendarItems();
  const [year, setYear] = useState(q.year ?? new Date().getFullYear());
  const [month, setMonth] = useState<number | null>(q.month ?? null);
  const [day, setDay] = useState(iso(new Date()));
  const [filter, setFilter] = useState<CalKind | "">("");
  const [edit, setEdit] = useState<CalEntry | null>(null), [key, setKey] = useState(0);
  const [from, setFrom] = useState(""), [to, setTo] = useState("");
  const shown = filter ? items.filter((i) => i.kind === filter) : items;
  const yearList = shown.filter((i) => i.from.slice(0, 4) <= String(year) && i.to.slice(0, 4) >= String(year));

  const startEdit = (e: CalEntry | null) => { setEdit(e); setFrom(e?.from ?? ""); setTo(e?.to ?? ""); setKey((k) => k + 1); };
  const save = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    const err = calendar.save({ id: edit?.id, kind: String(f.get("kind")) as CalKind, title: String(f.get("title") ?? ""), from, to: to || from, audience: String(f.get("audience") ?? ""), note: String(f.get("note") ?? "") }, me.id);
    if (err) return void toast.error(err);
    toast.success(edit ? "Calendar entry updated" : "Added to the calendar"); startEdit(null);
  };
  const remove = (e: CalEntry) => { if (confirm(`Delete "${e.title}"?`)) { calendar.remove(e.id); toast.success("Entry deleted"); } };

  return (
    <AcademicsPage title="Academic Calendar" subtitle="One school-year view of holidays, exams, events, tours and meetings.">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setYear(year - 1)} aria-label="Previous year" className="grid size-9 place-items-center rounded-full border hover:bg-muted"><ChevronLeft className="size-4" /></button>
            <h2 className="w-16 text-center text-xl font-bold text-primary">{year}</h2>
            <button type="button" onClick={() => setYear(year + 1)} aria-label="Next year" className="grid size-9 place-items-center rounded-full border hover:bg-muted"><ChevronRight className="size-4" /></button>
            {month !== null && <GhostBtn onClick={() => setMonth(null)}>Show full year</GhostBtn>}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(["", ...CAL_KINDS] as const).map((k) => (
              <button key={k || "all"} type="button" onClick={() => setFilter(k)} className={`h-8 rounded-full px-3 text-xs font-semibold transition ${filter === k ? "bg-primary text-primary-foreground" : "border text-muted-foreground hover:bg-muted"}`}>{k || "All"}</button>
            ))}
          </div>
        </div>
        <div className="mt-3"><Legend /></div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {month === null ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {MONTHS.map((m, i) => (
                <div key={m} className="rounded-3xl border bg-card p-4 shadow-soft">
                  <button type="button" onClick={() => setMonth(i)} className="mb-2 text-sm font-semibold text-primary hover:text-brand hover:underline">{m}</button>
                  <MonthGrid compact year={year} month={i} items={shown} selected={day} onSelect={setDay} />
                </div>
              ))}
            </div>
          ) : (
            <Card title={`${MONTHS[month]} ${year}`} action={<div className="flex gap-1"><GhostBtn onClick={() => setMonth((month + 11) % 12)}>‹ Prev</GhostBtn><GhostBtn onClick={() => setMonth((month + 1) % 12)}>Next ›</GhostBtn></div>}>
              <MonthGrid year={year} month={month} items={shown} selected={day} onSelect={setDay} />
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <Card title="Selected day"><DayList day={day} items={shown} /></Card>
          <Card title={edit ? "Edit entry" : "Add to calendar"}>
            <form key={key} onSubmit={save} className="space-y-3" data-no-export>
              <SelectField label="Type" name="kind" options={CAL_KINDS} required defaultValue={edit?.kind ?? "Holiday"} />
              <Field label="Title" name="title" required defaultValue={edit?.title} />
              <div className="grid grid-cols-2 gap-2">
                <DateField label="From" required value={from} onChange={setFrom} />
                <DateField label="To" value={to} onChange={setTo} min={from} />
              </div>
              <Field label="For (audience)" name="audience" defaultValue={edit?.audience ?? "All"} />
              <TextArea label="Note" name="note" defaultValue={edit?.note ?? ""} />
              <div className="flex gap-2"><SubmitBtn>{edit ? "Update" : "Add entry"}</SubmitBtn>{edit && <GhostBtn onClick={() => startEdit(null)}>Cancel</GhostBtn>}</div>
            </form>
          </Card>
        </div>
      </div>

      <Card title={`All entries in ${year}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-2 pr-3">Date</th><th className="pr-3">Type</th><th className="pr-3">Title</th><th className="pr-3">For</th><th className="pr-3">Source</th><th>Actions</th></tr></thead>
            <tbody>
              {yearList.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-muted-foreground">No entries</td></tr>}
              {yearList.map((x) => (
                <tr key={x.id} className="border-b last:border-0">
                  <td className="py-2.5 pr-3 whitespace-nowrap">{fmtDate(x.from)}{x.to !== x.from && ` – ${fmtDate(x.to)}`}</td>
                  <td className="pr-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${KIND_STYLE[x.kind].soft}`}>{x.kind}</span></td>
                  <td className="pr-3 font-medium text-primary">{x.title}</td>
                  <td className="pr-3 text-muted-foreground">{x.audience}</td>
                  <td className="pr-3 text-xs text-muted-foreground">{x.source}</td>
                  <td>{x.source === "Calendar" ? <div className="flex gap-1"><button type="button" aria-label="Edit" onClick={() => startEdit(x)} className="grid size-8 place-items-center rounded-lg hover:bg-muted"><Pencil className="size-4" /></button><button type="button" aria-label="Delete" onClick={() => remove(x)} className="grid size-8 place-items-center rounded-lg text-destructive hover:bg-destructive/10"><Trash2 className="size-4" /></button></div> : <span className="text-xs text-muted-foreground">Edit in {x.source}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </AcademicsPage>
  );
}
