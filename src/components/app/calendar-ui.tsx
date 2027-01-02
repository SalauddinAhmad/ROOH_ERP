import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, CalendarRange } from "lucide-react";
import { KIND_STYLE } from "@/lib/calendar-client";
import { CAL_KINDS, iso, onDay, type CalItem } from "@/lib/calendar-rules";
import { fmtDate } from "@/lib/portal-data";

const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function Legend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
      {CAL_KINDS.map((k) => (
        <span key={k} className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className={`size-2 rounded-full ${KIND_STYLE[k].dot}`} />
          {k}
        </span>
      ))}
    </div>
  );
}

/** Month grid with coloured dots per day. */
export function MonthGrid({
  year,
  month,
  items,
  selected,
  onSelect,
  compact,
}: {
  year: number;
  month: number;
  items: CalItem[];
  selected?: string | undefined;
  onSelect?: ((d: string) => void) | undefined;
  compact?: boolean;
}) {
  const today = iso(new Date());
  const cells = useMemo(() => {
    const first = new Date(year, month, 1).getDay(),
      n = new Date(year, month + 1, 0).getDate();
    return [
      ...Array(first).fill(null),
      ...Array.from({ length: n }, (_, i) => iso(new Date(year, month, i + 1))),
    ] as (string | null)[];
  }, [year, month]);
  return (
    <div>
      <div className="grid grid-cols-7 text-center text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {WD.map((d) => (
          <span key={d} className="py-1">
            {compact ? d[0] : d}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const kinds = [...new Set(onDay(items, d).map((x) => x.kind))];
          const weekend = new Date(d).getDay() === 5;
          const sel = d === selected,
            isToday = d === today;
          return (
            <button
              key={d}
              type="button"
              onClick={() => onSelect?.(d)}
              aria-label={`${fmtDate(d)}${kinds.length ? `: ${kinds.join(", ")}` : ""}`}
              className={`flex flex-col items-center justify-center rounded-xl transition ${compact ? "h-9" : "h-11"} ${sel ? "bg-primary text-primary-foreground" : isToday ? "bg-brand/15 font-bold text-brand" : "hover:bg-muted"} ${weekend && !sel ? "text-muted-foreground" : ""}`}
            >
              <span className="text-xs">{Number(d.slice(8))}</span>
              <span className="mt-0.5 flex h-1.5 gap-0.5">
                {kinds.slice(0, 3).map((k) => (
                  <span
                    key={k}
                    className={`size-1.5 rounded-full ${sel ? "bg-primary-foreground" : KIND_STYLE[k].dot}`}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DayList({
  day,
  items,
  empty = "Nothing scheduled",
}: {
  day: string;
  items: CalItem[];
  empty?: string | undefined;
}) {
  const list = onDay(items, day);
  return (
    <div>
      <p className="mb-2 text-xs font-semibold text-muted-foreground">{fmtDate(day)}</p>
      {list.length === 0 ? (
        <p className="rounded-xl bg-muted/50 py-3 text-center text-xs text-muted-foreground">
          {empty}
        </p>
      ) : (
        <ul className="space-y-1.5">
          {list.map((x) => (
            <li key={x.id} className="flex items-start gap-2.5 rounded-xl border p-2.5">
              <span className={`mt-1 size-2 shrink-0 rounded-full ${KIND_STYLE[x.kind].dot}`} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-primary">{x.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {x.kind}
                  {x.from !== x.to ? ` · ${fmtDate(x.from)} – ${fmtDate(x.to)}` : ""}
                  {x.audience ? ` · ${x.audience}` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Dashboard widget: month name and "Full year" open the Academic Calendar page. */
export function MiniCalendar({ items, loaded }: { items: CalItem[]; loaded: boolean }) {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [day, setDay] = useState(iso(now));
  const move = (n: number) =>
    setYm(({ y, m }) => {
      const d = new Date(y, m + n, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  return (
    <section className="rounded-3xl border bg-card p-5 shadow-soft">
      <div className="mb-3 flex items-center justify-between gap-2">
        <Link
          to="/staff/academics/calendar"
          search={{ year: ym.y, month: ym.m }}
          className="group min-w-0"
          title="Open the Academic Calendar"
        >
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Academic Calendar
          </p>
          <h2 className="truncate font-semibold text-primary group-hover:text-brand group-hover:underline">
            {MONTHS[ym.m]} {ym.y}
          </h2>
        </Link>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => move(-1)}
            aria-label="Previous month"
            className="grid size-8 place-items-center rounded-full border hover:bg-muted"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => move(1)}
            aria-label="Next month"
            className="grid size-8 place-items-center rounded-full border hover:bg-muted"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
      <MonthGrid compact year={ym.y} month={ym.m} items={items} selected={day} onSelect={setDay} />
      <div className="mt-3 border-t pt-3">
        <Legend />
      </div>
      <div className="mt-3">
        <DayList day={day} items={items} empty={loaded ? undefined : "Loading…"} />
      </div>
      <Link
        to="/staff/academics/calendar"
        search={{ year: ym.y }}
        onClick={() => {
          try {
            sessionStorage.setItem("rooh-cal-view", "full");
          } catch {
            /* ignore */
          }
        }}
        className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-primary/5 py-2 text-xs font-semibold text-primary hover:bg-primary/10"
      >
        <CalendarRange className="size-4" /> View full year calendar
      </Link>
    </section>
  );
}
