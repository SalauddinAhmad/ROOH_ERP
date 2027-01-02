// Hifz & Arabic progress (SPR) pages — one implementation, two programs.
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { BookMarked, CalendarDays, Target, Users } from "lucide-react";
import {
  AcademicsPage,
  PickFirst,
  StudentChips,
  useClassPicker,
  useClassStudents,
  useTeacherName,
  useTeachers,
} from "./academics-ui";
import { Card, Pill, StatCard } from "./ui";
import { DateField } from "./DateField";
import {
  ConfirmBox,
  DataTable,
  Field,
  FilterSelect,
  GhostBtn,
  PrintBtn,
  SearchBar,
  SelectField,
  SubmitBtn,
  confirmSchema,
  inputCls,
  matches,
  parseForm,
  v,
} from "./forms";
import { fullName, useStudents } from "@/lib/student-store";
import { TERMS } from "@/lib/academic-store";
import { getSpr, spr, useSpr } from "@/lib/spr-client";
import type { DailyRow, Program } from "@/lib/spr-rules";
import { fmtDate } from "@/lib/portal-data";
import { today } from "@/lib/dates";

const COLS: { k: keyof DailyRow; label: string; hint: string }[] = [
  { k: "daily", label: "Daily", hint: "New lesson (Sabaq)" },
  { k: "previous", label: "Previous", hint: "Sabqi" },
  { k: "old", label: "Old", hint: "Manzil" },
  { k: "shobina", label: "Shobina", hint: "Listening" },
  { k: "note", label: "Note", hint: "Note" },
];

function useHalaqas(program: Program) {
  const all = useSpr((s) => s.halaqas);
  const tName = useTeacherName();
  return useMemo(
    () =>
      all
        .filter((h) => h.program === program)
        .map((h) => ({ ...h, label: `${h.number} - (${tName(h.ostadId)})` })),
    [all, program, tName],
  );
}
function HalaqaSelect({
  program,
  value,
  onChange,
}: {
  program: Program;
  value: string;
  onChange: (v: string) => void;
}) {
  const hs = useHalaqas(program);
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Halaqa"
      className={inputCls}
    >
      <option value="">Select halaqa</option>
      {hs.map((h) => (
        <option key={h.id} value={h.id}>
          {h.label}
        </option>
      ))}
    </select>
  );
}
function useNameOf() {
  const studs = useStudents((s) => s.students);
  return (id: string) => {
    const s = studs.find((x) => x.id === id);
    return s ? fullName(s) : id;
  };
}

const schema = z.object({
  number: v.req(20),
  room: v.req(20),
  startDate: v.date(),
  ostadId: v.req(30),
  confirm: confirmSchema,
});
export function HalaqaAssignPage({ program }: { program: Program }) {
  const hs = useHalaqas(program);
  const teachers = useTeachers();
  const [key, setKey] = useState(0);
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    const err = await spr.addHalaqa({ ...d, program });
    if (err) return void toast.error(err);
    toast.success("Halaqa created");
    setKey((k) => k + 1);
  };
  return (
    <AcademicsPage
      title={`${program} · Halaqa Assign`}
      subtitle={`Create ${program} halaqas (groups) and assign an ostad.`}
    >
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="New halaqa">
          <form key={key} onSubmit={add} noValidate className="space-y-4">
            <Field label="Halaqa Number" name="number" required placeholder="e.g. H1" />
            <Field label="Room No" name="room" required />
            <Field
              label="Start Date"
              name="startDate"
              type="date"
              required
              defaultValue={today()}
            />
            <SelectField label="Ostad" name="ostadId" required options={teachers} />
            <ConfirmBox />
            <SubmitBtn>Submit</SubmitBtn>
          </form>
        </Card>
        <Card title={`Halaqas (${hs.length})`} className="lg:col-span-2">
          <DataTable
            rowKey={(h) => h.id}
            rows={hs}
            empty="No halaqa yet"
            cols={[
              {
                label: "Halaqa",
                cell: (h) => <b className="text-primary">{h.label}</b>,
                primary: true,
              },
              { label: "Room No", cell: (h) => h.room },
              { label: "Start Date", cell: (h) => fmtDate(h.startDate) },
              { label: "Students", cell: (h) => <Pill tone="brand">{h.students.length}</Pill> },
              {
                label: "Action",
                cell: (h) => (
                  <GhostBtn
                    tone="danger"
                    onClick={async () => {
                      if (!confirm(`Remove halaqa ${h.number}?`)) return;
                      const error = await spr.removeHalaqa(h.id);
                      if (error) toast.error(error);
                      else toast.success("Halaqa removed");
                    }}
                  >
                    Remove
                  </GhostBtn>
                ),
              },
            ]}
          />
        </Card>
      </div>
    </AcademicsPage>
  );
}

export function HalaqaStudentsPage({ program }: { program: Program }) {
  const [hid, setHid] = useState("");
  const h = useSpr((s) => s.halaqas.find((x) => x.id === hid));
  const pick = useClassPicker();
  const students = useClassStudents(pick.cls, pick.sec);
  const nameOf = useNameOf();
  const [q, setQ] = useState(""),
    [sel, setSel] = useState<string[]>([]);
  useEffect(() => setSel(getSpr().halaqas.find((x) => x.id === hid)?.students ?? []), [hid]);
  const shown = students.filter((s) => matches(q, s.id, fullName(s)));
  const save = async () => {
    if (!h) return;
    const err = await spr.setStudents(h.id, sel);
    if (err) return void toast.error(err);
    toast.success(`${sel.length} students in halaqa ${h.number}`);
  };
  return (
    <AcademicsPage
      title={`${program} · Halaqa Students`}
      subtitle="Pick students for each halaqa. A student can be in only one halaqa."
    >
      <Card>
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-3">
            <HalaqaSelect program={program} value={hid} onChange={setHid} />
          </div>
          {pick.ui}
        </div>
      </Card>
      {!h ? (
        <PickFirst what="a halaqa" />
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <Card
            title={`Add students${pick.ready ? ` · ${pick.cls} - ${pick.sec}` : ""}`}
            className="lg:col-span-2"
          >
            {!pick.ready ? (
              <PickFirst />
            ) : (
              <div className="space-y-3">
                <SearchBar value={q} onChange={setQ} placeholder="Search student…" />
                <StudentChips
                  students={shown}
                  selected={sel}
                  onToggle={(id) =>
                    setSel((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))
                  }
                />
              </div>
            )}
            <div className="mt-4">
              <button
                type="button"
                onClick={save}
                className="h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground"
              >
                Save halaqa students
              </button>
            </div>
          </Card>
          <Card title={`In halaqa ${h.number} (${sel.length})`}>
            {!sel.length ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No students yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {sel.map((id) => (
                  <li
                    key={id}
                    className="flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2 text-sm"
                  >
                    <span>
                      <b className="text-primary">{nameOf(id)}</b>{" "}
                      <span className="text-xs text-muted-foreground">{id}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSel((m) => m.filter((x) => x !== id))}
                      className="text-xs font-semibold text-destructive"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </AcademicsPage>
  );
}

export function TargetPage({ program, mode }: { program: Program; mode: "term" | "month" }) {
  const [hid, setHid] = useState(""),
    [term, setTerm] = useState<string>(TERMS[0]),
    [month, setMonth] = useState(today().slice(0, 7));
  const h = useSpr((s) => s.halaqas.find((x) => x.id === hid));
  const period = mode === "term" ? `term:${term}` : `month:${month}`;
  const nameOf = useNameOf();
  const [map, setMap] = useState<Record<string, string>>({});
  useEffect(
    () =>
      setMap(
        Object.fromEntries(
          getSpr()
            .targets.filter(
              (t) => t.program === program && t.halaqaId === hid && t.period === period,
            )
            .map((t) => [t.studentId, t.target]),
        ),
      ),
    [hid, period, program],
  );
  const [ok, setOk] = useState(false);
  const save = async () => {
    if (!ok) return void toast.error("Tick “Are you sure to submit?”");
    const err = await spr.saveTargets(hid, period, map);
    if (err) return void toast.error(err);
    toast.success("Targets saved");
    setOk(false);
  };
  return (
    <AcademicsPage
      title={`${program} ${mode === "term" ? "Term" : "Month"} Target`}
      subtitle={`Set each student's ${mode === "term" ? "term" : "monthly"} target lesson.`}
    >
      <Card>
        <div className="grid gap-2 sm:grid-cols-3">
          <HalaqaSelect program={program} value={hid} onChange={setHid} />
          {mode === "term" ? (
            <FilterSelect
              value={term}
              onChange={setTerm}
              options={TERMS}
              placeholder="Select term"
            />
          ) : (
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              aria-label="Month"
              className={inputCls}
            />
          )}
        </div>
      </Card>
      {!h ? (
        <PickFirst what="a halaqa" />
      ) : (
        <Card title={`Halaqa ${h.number} · ${h.students.length} students`}>
          {!h.students.length ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Add students to this halaqa first.
            </p>
          ) : (
            <div className="space-y-2">
              {h.students.map((id) => (
                <label
                  key={id}
                  className="grid items-center gap-2 rounded-2xl border p-3 sm:grid-cols-3"
                >
                  <span>
                    <b className="text-primary">{nameOf(id)}</b>
                    <span className="block text-xs text-muted-foreground">{id}</span>
                  </span>
                  <input
                    value={map[id] ?? ""}
                    onChange={(e) => setMap((m) => ({ ...m, [id]: e.target.value.slice(0, 200) }))}
                    placeholder={
                      program === "Hifz" ? "e.g. Juz 28 – Surah Al-Mulk" : "e.g. Lesson 12 – Verbs"
                    }
                    className={`${inputCls} sm:col-span-2`}
                    aria-label={`Target for ${nameOf(id)}`}
                  />
                </label>
              ))}
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={ok}
                  onChange={(e) => setOk(e.target.checked)}
                  className="size-5 accent-[var(--color-brand)]"
                />
                Are you sure to submit?
              </label>
              <button
                type="button"
                onClick={save}
                className="h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground"
              >
                Submit Target
              </button>
            </div>
          )}
        </Card>
      )}
    </AcademicsPage>
  );
}

const blankRow = (): DailyRow => ({ daily: "", previous: "", old: "", shobina: "", note: "" });
export function DailyProgressPage({ program }: { program: Program }) {
  const [hid, setHid] = useState(""),
    [term, setTerm] = useState<string>(TERMS[0]),
    [date, setDate] = useState(today());
  const h = useSpr((s) => s.halaqas.find((x) => x.id === hid));
  const nameOf = useNameOf();
  const [rows, setRows] = useState<Record<string, DailyRow>>({});
  useEffect(() => {
    const saved = getSpr().daily.find(
      (d) => d.program === program && d.halaqaId === hid && d.date === date,
    );
    setRows(saved?.rows ?? {});
    if (saved) setTerm(saved.term);
  }, [hid, date, program]);
  const save = async () => {
    if (date > today()) return void toast.error("Can’t record progress for a future date");
    const filled = Object.fromEntries(
      Object.entries(rows).filter(([, r]) => Object.values(r).some((x) => x.trim())),
    );
    if (!Object.keys(filled).length)
      return void toast.error("Fill progress for at least one student");
    const err = await spr.saveDaily({ halaqaId: hid, date, term, rows: filled });
    if (err) return void toast.error(err);
    toast.success(`Progress saved for ${Object.keys(filled).length} students`);
  };
  return (
    <AcademicsPage
      title={`${program} Daily Progress`}
      subtitle="Daily (sabaq), previous (sabqi), old (manzil) and listening for each student."
    >
      <Card>
        <div className="grid gap-2 sm:grid-cols-3">
          <FilterSelect value={term} onChange={setTerm} options={TERMS} placeholder="Select term" />
          <HalaqaSelect program={program} value={hid} onChange={setHid} />
          <DateField label="" value={date} onChange={setDate} />
        </div>
      </Card>
      {!h ? (
        <PickFirst what="a halaqa" />
      ) : (
        <Card title={`Halaqa ${h.number} · ${fmtDate(date)}`}>
          {!h.students.length ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Add students to this halaqa first.
            </p>
          ) : (
            <div className="space-y-3">
              {h.students.map((id, i) => {
                const r = rows[id] ?? blankRow();
                return (
                  <div key={id} className="rounded-2xl border p-3">
                    <p className="mb-2 flex items-center gap-2 text-sm">
                      <span className="grid size-7 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                        {i + 1}
                      </span>
                      <b className="text-primary">{nameOf(id)}</b>
                      <span className="text-xs text-muted-foreground">{id}</span>
                    </p>
                    <div className="grid gap-2 sm:grid-cols-5">
                      {COLS.map((c) => (
                        <input
                          key={c.k}
                          value={r[c.k]}
                          onChange={(e) =>
                            setRows((m) => ({
                              ...m,
                              [id]: { ...r, [c.k]: e.target.value.slice(0, 120) },
                            }))
                          }
                          placeholder={`${c.label} · ${c.hint}`}
                          aria-label={`${c.label} for ${nameOf(id)}`}
                          className={inputCls}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
              <button
                type="button"
                onClick={save}
                className="h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground"
              >
                Submit
              </button>
            </div>
          )}
        </Card>
      )}
    </AcademicsPage>
  );
}

export function ProgressReportPage({ program }: { program: Program }) {
  const [hid, setHid] = useState(""),
    [term, setTerm] = useState<string>(TERMS[0]),
    [month, setMonth] = useState(today().slice(0, 7));
  const st = useSpr((s) => s);
  const h = st.halaqas.find((x) => x.id === hid);
  const tName = useTeacherName(),
    nameOf = useNameOf();
  const logs = st.daily
    .filter(
      (d) =>
        d.program === program && d.halaqaId === hid && d.term === term && d.date.startsWith(month),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  const tgt = (sid: string, period: string) =>
    st.targets.find(
      (t) =>
        t.program === program && t.halaqaId === hid && t.period === period && t.studentId === sid,
    )?.target ?? "—";
  return (
    <AcademicsPage
      title={`${program} Progress Report`}
      subtitle="Monthly report for each student with targets and daily lessons."
      action={h ? <PrintBtn /> : undefined}
    >
      <Card>
        <div className="grid gap-2 sm:grid-cols-3 print:hidden">
          <FilterSelect value={term} onChange={setTerm} options={TERMS} placeholder="Select term" />
          <HalaqaSelect program={program} value={hid} onChange={setHid} />
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            aria-label="Month"
            className={inputCls}
          />
        </div>
      </Card>
      {!h ? (
        <PickFirst what="a halaqa" />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard
              icon={Users}
              label="Students"
              value={String(h.students.length)}
              sub={`Ostad: ${tName(h.ostadId)}`}
            />
            <StatCard
              icon={CalendarDays}
              label="Days recorded"
              value={String(logs.length)}
              tone="brand"
            />
            <StatCard icon={BookMarked} label="Room" value={h.room} />
          </div>
          {h.students.map((id) => {
            const mine = logs.filter((l) => l.rows[id]);
            return (
              <Card
                key={id}
                title={`${nameOf(id)} · ${id}`}
                action={
                  <Pill tone={mine.length ? "success" : "neutral"}>
                    {mine.length}/{logs.length} days
                  </Pill>
                }
              >
                <div className="mb-3 grid gap-2 sm:grid-cols-2 text-sm">
                  <p className="flex items-center gap-2 rounded-xl bg-brand/10 px-3 py-2">
                    <Target className="size-4 text-brand" />
                    <span>
                      <span className="text-muted-foreground">Term target:</span>{" "}
                      {tgt(id, `term:${term}`)}
                    </span>
                  </p>
                  <p className="flex items-center gap-2 rounded-xl bg-muted px-3 py-2">
                    <Target className="size-4 text-primary" />
                    <span>
                      <span className="text-muted-foreground">Month target:</span>{" "}
                      {tgt(id, `month:${month}`)}
                    </span>
                  </p>
                </div>
                <DataTable
                  rowKey={(l) => l.date}
                  rows={mine}
                  empty="No progress this month"
                  cols={[
                    { label: "Date", cell: (l) => fmtDate(l.date), primary: true },
                    ...COLS.map((c) => ({
                      label: c.label,
                      cell: (l: (typeof mine)[number]) => l.rows[id]?.[c.k] || "—",
                    })),
                  ]}
                />
              </Card>
            );
          })}
        </>
      )}
    </AcademicsPage>
  );
}
