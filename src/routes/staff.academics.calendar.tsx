import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { CalendarRange, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { Card } from "@/components/app/ui";
import { AcademicsPage } from "@/components/app/academics-ui";
import { DateField } from "@/components/app/DateField";
import { Field, GhostBtn, SelectField, SubmitBtn, TextArea } from "@/components/app/forms";
import { DayList, Legend, MONTHS, MonthGrid } from "@/components/app/calendar-ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { KIND_STYLE, calendar, useCalendarItems } from "@/lib/calendar-client";
import { CAL_KINDS, iso, type CalEntry, type CalKind } from "@/lib/calendar-rules";
import { fmtDate } from "@/lib/portal-data";

const search = z.object({
  year: z.number().int().min(2000).max(2100).optional(),
  month: z.number().int().min(0).max(11).optional(),
});

export const Route = createFileRoute("/staff/academics/calendar")({
  validateSearch: (s) =>
    search.parse({
      year: Number(s["year"]) || undefined,
      month: s["month"] === undefined || s["month"] === "" ? undefined : Number(s["month"]),
    }),
  head: () => ({
    meta: [
      { title: "Academic Calendar — ROOH ERP" },
      {
        name: "description",
        content: "Full-year school calendar of holidays, exams, events, tours and meetings.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CalendarPage,
});

function CalendarPage() {
  const q = Route.useSearch();
  const { items, loaded } = useCalendarItems();
  const [busy, setBusy] = useState(false);
  const [year, setYear] = useState(q.year ?? new Date().getFullYear());
  const [month, setMonth] = useState<number | null>(() => {
    if (q.month !== undefined) return q.month;
    try {
      if (sessionStorage.getItem("rooh-cal-view") === "full") return null;
    } catch {
      /* ignore */
    }
    return new Date().getMonth();
  });
  const setView = (m: number | null) => {
    setMonth(m);
    try {
      if (m === null) sessionStorage.setItem("rooh-cal-view", "full");
      else sessionStorage.removeItem("rooh-cal-view");
    } catch {
      /* ignore */
    }
  };
  const [day, setDay] = useState(iso(new Date()));
  const [filter, setFilter] = useState<CalKind | "">("");
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<CalEntry | null>(null);
  const [key, setKey] = useState(0);
  const [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const shown = filter ? items.filter((i) => i.kind === filter) : items;
  const yearList = shown.filter(
    (i) => i.from.slice(0, 4) <= String(year) && i.to.slice(0, 4) >= String(year),
  );
  const dayMonth = Number(day.slice(5, 7)) - 1,
    dayYear = Number(day.slice(0, 4));

  const openForm = (e: CalEntry | null, presetDay?: string) => {
    setEdit(e);
    setFrom(e?.from ?? presetDay ?? day);
    setTo(e?.to ?? "");
    setKey((k) => k + 1);
    setOpen(true);
  };
  const save = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (busy) return;
    const f = new FormData(ev.currentTarget);
    setBusy(true);
    const err = await calendar.save({
      id: edit?.id,
      kind: String(f.get("kind")) as CalKind,
      title: String(f.get("title") ?? ""),
      from,
      to: to || from,
      audience: String(f.get("audience") ?? ""),
      note: String(f.get("note") ?? ""),
    });
    setBusy(false);
    if (err) return void toast.error(err);
    toast.success(edit ? "Calendar entry updated" : "Added to the calendar");
    setOpen(false);
  };
  const remove = async (e: CalEntry) => {
    if (!confirm(`Delete "${e.title}"?`)) return;
    const err = await calendar.remove(e.id);
    if (err) return void toast.error(err);
    toast.success("Entry deleted");
  };

  return (
    <AcademicsPage
      title="Academic Calendar"
      subtitle="One school-year view of holidays, exams, events, tours and meetings."
    >
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setYear(year - 1)}
              aria-label="Previous year"
              className="grid size-9 place-items-center rounded-full border hover:bg-muted"
            >
              <ChevronLeft className="size-4" />
            </button>
            <h2 className="w-16 text-center text-xl font-bold text-primary">{year}</h2>
            <button
              type="button"
              onClick={() => setYear(year + 1)}
              aria-label="Next year"
              className="grid size-9 place-items-center rounded-full border hover:bg-muted"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(["", ...CAL_KINDS] as const).map((k) => (
              <button
                key={k || "all"}
                type="button"
                onClick={() => setFilter(k)}
                className={`h-8 rounded-full px-3 text-xs font-semibold transition ${filter === k ? "bg-primary text-primary-foreground" : "border text-muted-foreground hover:bg-muted"}`}
              >
                {k || "All"}
              </button>
            ))}
            <button
              type="button"
              onClick={() => openForm(null)}
              className="ml-1 inline-flex h-8 items-center gap-1.5 rounded-full bg-brand px-3 text-xs font-semibold text-white shadow-sm transition hover:opacity-90"
            >
              <Plus className="size-3.5" />
              Add entry
            </button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t pt-3">
          <button
            type="button"
            onClick={() => setView(null)}
            aria-pressed={month === null}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${month === null ? "bg-brand text-white shadow-sm" : "border text-muted-foreground hover:bg-muted"}`}
          >
            <CalendarRange className="size-3.5" />
            Full year
          </button>
          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
          {MONTHS.map((m, i) => (
            <button
              key={m}
              type="button"
              onClick={() => setView(i)}
              aria-pressed={month === i}
              title={`${m} ${year}`}
              className={`h-8 w-11 rounded-full text-xs font-semibold transition ${month === i ? "bg-brand text-white shadow-sm" : "border text-muted-foreground hover:bg-muted"}`}
            >
              {m.slice(0, 3)}
            </button>
          ))}
        </div>
        <div className="mt-3">
          <Legend />
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {month === null ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {MONTHS.map((m, i) => {
                const active = dayMonth === i && dayYear === year;
                return (
                  <div
                    key={m}
                    className={`rounded-3xl border bg-card p-4 shadow-soft transition ${active ? "border-brand/60 ring-2 ring-brand/20" : ""}`}
                  >
                    <button
                      type="button"
                      onClick={() => setView(i)}
                      className={`mb-2 inline-flex items-center gap-1.5 text-sm font-semibold hover:text-brand hover:underline ${active ? "text-brand" : "text-primary"}`}
                    >
                      {m}
                      {active && (
                        <span className="rounded-full bg-brand/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-brand">
                          Selected day
                        </span>
                      )}
                    </button>
                    <MonthGrid
                      compact
                      year={year}
                      month={i}
                      items={shown}
                      selected={day}
                      onSelect={setDay}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <Card
              title={`${MONTHS[month]} ${year}`}
              action={
                <div className="flex gap-1">
                  <GhostBtn onClick={() => setMonth((month + 11) % 12)}>‹ Prev</GhostBtn>
                  <GhostBtn onClick={() => setMonth((month + 1) % 12)}>Next ›</GhostBtn>
                </div>
              }
            >
              <MonthGrid year={year} month={month} items={shown} selected={day} onSelect={setDay} />
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <Card
            title="Selected day"
            action={
              <button
                type="button"
                onClick={() => openForm(null, day)}
                className="inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold text-primary hover:bg-muted"
              >
                <Plus className="size-3" />
                Add on this day
              </button>
            }
          >
            <DayList day={day} items={shown} empty={loaded ? undefined : "Loading…"} />
          </Card>
        </div>
      </div>

      <Card title={`All entries in ${year}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-2 pr-3">Date</th>
                <th className="pr-3">Type</th>
                <th className="pr-3">Title</th>
                <th className="pr-3">For</th>
                <th className="pr-3">Source</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {yearList.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-muted-foreground">
                    {loaded ? "No entries" : "Loading…"}
                  </td>
                </tr>
              )}
              {yearList.map((x) => (
                <tr key={x.id} className="border-b last:border-0">
                  <td className="py-2.5 pr-3 whitespace-nowrap">
                    {fmtDate(x.from)}
                    {x.to !== x.from && ` – ${fmtDate(x.to)}`}
                  </td>
                  <td className="pr-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-semibold ${KIND_STYLE[x.kind].soft}`}
                    >
                      {x.kind}
                    </span>
                  </td>
                  <td className="pr-3 font-medium text-primary">{x.title}</td>
                  <td className="pr-3 text-muted-foreground">{x.audience}</td>
                  <td className="pr-3 text-xs text-muted-foreground">{x.source}</td>
                  <td>
                    {x.source === "Calendar" ? (
                      <div className="flex gap-1">
                        <button
                          type="button"
                          aria-label="Edit"
                          onClick={() => openForm(x)}
                          className="grid size-8 place-items-center rounded-lg hover:bg-muted"
                        >
                          <Pencil className="size-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete"
                          onClick={() => void remove(x)}
                          className="grid size-8 place-items-center rounded-lg text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg" data-no-export>
          <DialogHeader>
            <DialogTitle>{edit ? "Edit calendar entry" : "Add to calendar"}</DialogTitle>
            <DialogDescription>
              {edit
                ? `Editing "${edit.title}"`
                : "Add a holiday, exam, event, tour or meeting to the school calendar."}
            </DialogDescription>
          </DialogHeader>
          <form key={key} onSubmit={save} className="space-y-3">
            <SelectField
              label="Type"
              name="kind"
              options={CAL_KINDS}
              required
              defaultValue={edit?.kind ?? "Holiday"}
            />
            <Field label="Title" name="title" required defaultValue={edit?.title} />
            <div className="grid grid-cols-2 gap-2">
              <DateField label="From" required value={from} onChange={setFrom} />
              <DateField label="To" value={to} onChange={setTo} min={from} />
            </div>
            <Field label="For (audience)" name="audience" defaultValue={edit?.audience ?? "All"} />
            <TextArea label="Note" name="note" defaultValue={edit?.note ?? ""} />
            <div className="flex gap-2 pt-1">
              <SubmitBtn>{edit ? "Update entry" : "Add entry"}</SubmitBtn>
              <GhostBtn onClick={() => setOpen(false)}>Cancel</GhostBtn>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </AcademicsPage>
  );
}
