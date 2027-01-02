import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Card } from "@/components/app/ui";
import {
  AcademicsPage,
  PickFirst,
  useClassPicker,
  useSubjects,
} from "@/components/app/academics-ui";
import { FilterSelect, GhostBtn, PrintBtn, inputCls } from "@/components/app/forms";
import { DAYS, TERMS, WEEKS, type Term, type WeekRow } from "@/lib/academic-store";
import { academicSetup, useAcademics } from "@/lib/academic-setup-client";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/academics/weekly-schedule")({
  head: () => ({
    meta: [{ title: "Weekly Lesson Schedule — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: WeeklyPage,
});
const COLS: { k: keyof Omit<WeekRow, "day" | "subject">; label: string }[] = [
  { k: "books", label: "Books / Study Materials" },
  { k: "notebooks", label: "Notebooks" },
  { k: "classwork", label: "Class Work" },
  { k: "homework", label: "Home Work" },
];

function WeeklyPage() {
  const pick = useClassPicker();
  const [term, setTerm] = useState<string>(TERMS[0]),
    [month, setMonth] = useState(today().slice(0, 7));
  const subjects = useSubjects(pick.cls);
  const plans = useAcademics((s) =>
    s.weekly.filter(
      (w) =>
        w.className === pick.cls && w.section === pick.sec && w.month === month && w.term === term,
    ),
  ).sort((a, b) => a.week.localeCompare(b.week));
  const [draft, setDraft] = useState<{ week: string; rows: WeekRow[] } | null>(null);
  const start = () => {
    const free = WEEKS.find((w) => !plans.some((p) => p.week === w));
    if (!free) return void toast.error("All 5 weeks of this month are planned");
    setDraft({
      week: free,
      rows: DAYS.map((day) => ({
        day,
        subject: "",
        books: "",
        notebooks: "",
        classwork: "",
        homework: "",
      })),
    });
  };
  const upd = (i: number, k: keyof WeekRow, val: string) =>
    setDraft(
      (d) =>
        d && { ...d, rows: d.rows.map((r, j) => (j === i ? { ...r, [k]: val.slice(0, 160) } : r)) },
    );
  const save = async () => {
    if (!draft) return;
    const rows = draft.rows.filter((r) => r.subject);
    if (!rows.length) return void toast.error("Fill at least one day");
    const err = await academicSetup.saveWeekly({
      term: term as Term,
      month,
      week: draft.week,
      className: pick.cls,
      section: pick.sec,
      rows,
    });
    if (err) return void toast.error(err);
    toast.success(`${draft.week} saved`);
    setDraft(null);
  };
  return (
    <AcademicsPage
      title="Weekly Lesson Schedule"
      subtitle="What each day needs: books, notebooks, class work and home work."
      action={
        pick.ready ? (
          <div className="flex gap-2">
            <GhostBtn onClick={start}>
              <Plus className="inline size-4" /> Add New Week
            </GhostBtn>
            <PrintBtn />
          </div>
        ) : undefined
      }
    >
      <Card>
        <div className="space-y-2 print:hidden">
          <div className="grid gap-2 sm:grid-cols-3">
            <FilterSelect
              value={term}
              onChange={setTerm}
              options={TERMS}
              placeholder="Select term"
            />
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              aria-label="Month"
              className={inputCls}
            />
          </div>
          {pick.ui}
        </div>
      </Card>
      {!pick.ready ? (
        <PickFirst />
      ) : (
        <>
          {draft && (
            <Card
              title={`New plan — ${draft.week}`}
              action={
                <div className="flex gap-2">
                  <GhostBtn onClick={() => setDraft(null)}>Cancel</GhostBtn>
                  <button
                    type="button"
                    onClick={save}
                    className="h-9 rounded-xl bg-brand px-4 text-xs font-semibold text-brand-foreground"
                  >
                    Save week
                  </button>
                </div>
              }
            >
              <div className="space-y-3">
                <select
                  value={draft.week}
                  onChange={(e) => setDraft({ ...draft, week: e.target.value })}
                  className={`${inputCls} sm:w-44`}
                  aria-label="Week"
                >
                  {WEEKS.map((w) => (
                    <option key={w}>{w}</option>
                  ))}
                </select>
                {draft.rows.map((r, i) => (
                  <div key={r.day} className="grid gap-2 rounded-2xl border p-3 md:grid-cols-6">
                    <p className="self-center font-bold text-primary">{r.day}</p>
                    <select
                      value={r.subject}
                      onChange={(e) => upd(i, "subject", e.target.value)}
                      className={inputCls}
                      aria-label={`${r.day} subject`}
                    >
                      <option value="">No class</option>
                      {subjects.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                    {COLS.map((c) => (
                      <input
                        key={c.k}
                        value={r[c.k]}
                        onChange={(e) => upd(i, c.k, e.target.value)}
                        placeholder={c.label}
                        aria-label={`${r.day} ${c.label}`}
                        className={inputCls}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </Card>
          )}
          {!plans.length && !draft && (
            <p className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">
              No weeks planned for this month. Tap “Add New Week”.
            </p>
          )}
          {plans.map((p) => (
            <Card
              key={p.id}
              title={`${p.week} · ${pick.cls} - ${pick.sec}`}
              action={
                <GhostBtn
                  tone="danger"
                  onClick={async () => {
                    const err = await academicSetup.removeWeekly(p.id);
                    if (err) toast.error(err);
                  }}
                >
                  Remove
                </GhostBtn>
              }
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b text-left text-xs text-muted-foreground">
                      <th className="px-2 py-2">Day</th>
                      <th className="px-2">Subject</th>
                      {COLS.map((c) => (
                        <th key={c.k} className="px-2">
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {p.rows.map((r) => (
                      <tr key={r.day}>
                        <td className="px-2 py-2 font-bold text-primary">{r.day}</td>
                        <td className="px-2">{r.subject}</td>
                        {COLS.map((c) => (
                          <td key={c.k} className="px-2">
                            {r[c.k] || "—"}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </>
      )}
    </AcademicsPage>
  );
}
