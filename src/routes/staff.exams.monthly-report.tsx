import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Card, Pill } from "@/components/app/ui";
import { ExamsPage, useTermClass } from "@/components/app/exams-ui";
import { PickFirst, useClassStudents } from "@/components/app/academics-ui";
import { DateField } from "@/components/app/DateField";
import { DataTable, GhostBtn, PrintBtn } from "@/components/app/forms";
import { StudentIdLink } from "@/components/app/StudentId";
import { fullName } from "@/lib/student-store";
import { attendanceStats, type Mark, type Term } from "@/lib/academic-store";
import { fetchRegister } from "@/lib/academic-records-client";
import { fetchTasks } from "@/lib/academic-tasks-client";
import {
  archiveMonthly,
  createMonthly,
  fetchMonthly,
  setMonthlyPublished,
} from "@/lib/exam-config-client";
import { fmtDate } from "@/lib/portal-data";
import { today } from "@/lib/dates";
import type { Task } from "@/lib/academic-store";

export const Route = createFileRoute("/staff/exams/monthly-report")({
  head: () => ({
    meta: [{ title: "Monthly Report — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: Monthly,
});

interface Period {
  id: string;
  term: Term;
  className: string;
  section: string;
  from: string;
  to: string;
  published: boolean;
}

function Monthly() {
  const f = useTermClass();
  const [from, setFrom] = useState(today().slice(0, 8) + "01"),
    [to, setTo] = useState(today());
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState<Period[] | null>(null);
  const reload = useCallback(() => {
    void fetchMonthly().then((rows) => setAll(rows));
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  const list = (all ?? []).filter(
    (m) => m.term === f.term && m.className === f.cls && m.section === f.sec,
  );
  const make = async () => {
    const r = await createMonthly({
      term: f.term as Term,
      className: f.cls,
      section: f.sec,
      from,
      to,
    });
    if (!r.ok) return void toast.error(r.message);
    toast.success("Report period created");
    reload();
  };
  const togglePublish = async (m: Period) => {
    const r = await setMonthlyPublished(m.id, !m.published);
    if (!r.ok) return void toast.error(r.message);
    reload();
  };
  const remove = async (id: string) => {
    const r = await archiveMonthly(id);
    if (!r.ok) return void toast.error(r.message);
    if (open === id) setOpen(null);
    reload();
  };
  const cur = list.find((m) => m.id === open);
  return (
    <ExamsPage
      title="Monthly Report"
      subtitle="Attendance and coursework for a date range, printed for guardians."
    >
      {f.ui}
      {!f.ready ? (
        <PickFirst />
      ) : (
        <>
          <Card title="Make report period">
            <div className="grid items-end gap-3 sm:grid-cols-3">
              <DateField label="From" value={from} onChange={setFrom} />
              <DateField label="To" value={to} onChange={setTo} />
              <button
                type="button"
                onClick={make}
                className="h-11 rounded-xl bg-brand px-5 text-sm font-semibold text-brand-foreground"
              >
                Make Report Period
              </button>
            </div>
          </Card>
          <Card title={`Report periods (${list.length})`}>
            <DataTable
              rowKey={(m) => m.id}
              rows={list}
              empty="No report period yet"
              cols={[
                {
                  label: "Period",
                  cell: (m) => `${fmtDate(m.from)} – ${fmtDate(m.to)}`,
                  primary: true,
                },
                {
                  label: "Status",
                  cell: (m) => (
                    <Pill tone={m.published ? "success" : "neutral"}>
                      {m.published ? "Published" : "Unpublished"}
                    </Pill>
                  ),
                },
                {
                  label: "Action",
                  cell: (m) => (
                    <div className="flex gap-1">
                      <GhostBtn tone="success" onClick={() => setOpen(m.id)}>
                        View
                      </GhostBtn>
                      <GhostBtn onClick={() => void togglePublish(m)}>
                        {m.published ? "Mark as Unpublish" : "Publish"}
                      </GhostBtn>
                      <GhostBtn tone="danger" onClick={() => void remove(m.id)}>
                        <Trash2 className="inline size-4" />
                      </GhostBtn>
                    </div>
                  ),
                },
              ]}
            />
          </Card>
          {cur && <Sheet m={cur} />}
        </>
      )}
    </ExamsPage>
  );
}

const MAX_PERIOD_DAYS = 120;

/** Every calendar date from a to b, both included (ISO yyyy-mm-dd). */
function datesBetween(a: string, b: string): string[] {
  const out: string[] = [];
  const d = new Date(`${a}T00:00:00Z`);
  const end = new Date(`${b}T00:00:00Z`);
  while (d <= end && out.length <= MAX_PERIOD_DAYS) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

function Sheet({ m }: { m: Period }) {
  const students = useClassStudents(m.className, m.section);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [days, setDays] = useState<[string, Record<string, Mark>][]>([]);
  useEffect(() => {
    void fetchTasks(m.className, m.section).then((rows) => setTasks(rows ?? []));
  }, [m.className, m.section]);
  useEffect(() => {
    let live = true;
    const dates = datesBetween(m.from, m.to);
    if (dates.length > MAX_PERIOD_DAYS) {
      toast.error(`A period can be at most ${MAX_PERIOD_DAYS} days`);
      setDays([]);
      return;
    }
    void Promise.all(
      dates.map(async (d) => [d, await fetchRegister(m.className, m.section, d)] as const),
    ).then((rows) => {
      if (!live) return;
      setDays(
        rows.flatMap(([d, mk]) =>
          mk && Object.keys(mk).length ? [[d, mk] as [string, Record<string, Mark>]] : [],
        ),
      );
    });
    return () => {
      live = false;
    };
  }, [m.className, m.section, m.from, m.to]);
  const inRange = tasks.filter((t) => t.date >= m.from && t.date <= m.to);
  return (
    <Card
      title={`Monthly report · ${fmtDate(m.from)} – ${fmtDate(m.to)}`}
      action={<PrintBtn label="Print Report" />}
    >
      <DataTable
        rowKey={(s) => s.id}
        rows={students}
        cols={[
          { label: "Student ID", cell: (s) => <StudentIdLink id={s.id} /> },
          { label: "Name", cell: (s) => fullName(s), primary: true },
          {
            label: "Attendance",
            cell: (s) => {
              const st = attendanceStats(
                Object.fromEntries(days.flatMap(([d, mk]) => (mk[s.id] ? [[d, mk[s.id]!]] : []))),
              );
              return st.total ? `${st.pct}% (${st.p}P/${st.l}L/${st.a}A)` : "—";
            },
          },
          {
            label: "Coursework",
            cell: (s) => {
              const mine = inRange.filter((t) => t.marks[s.id] !== undefined);
              if (!mine.length) return "—";
              const pct = Math.round(
                mine.reduce((a, t) => a + (t.marks[s.id]! / t.fullMarks) * 100, 0) / mine.length,
              );
              return `${pct}% over ${mine.length} tasks`;
            },
          },
        ]}
      />
    </Card>
  );
}
