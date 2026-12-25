import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Card, Pill } from "@/components/app/ui";
import { ExamsPage, useTermClass } from "@/components/app/exams-ui";
import { PickFirst, useClassStudents } from "@/components/app/academics-ui";
import { DateField } from "@/components/app/DateField";
import { DataTable, GhostBtn, PrintBtn } from "@/components/app/forms";
import { StudentIdLink } from "@/components/app/StudentId";
import { fullName } from "@/lib/student-store";
import { attendanceStats, classKey, useAcademics, type Term } from "@/lib/academic-store";
import { exams, useExams, type MonthlyReport } from "@/lib/exam-store";
import { fmtDate } from "@/lib/portal-data";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/exams/monthly-report")({
  head: () => ({
    meta: [{ title: "Monthly Report — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: Monthly,
});

function Monthly() {
  const f = useTermClass();
  const [from, setFrom] = useState(today().slice(0, 8) + "01"),
    [to, setTo] = useState(today());
  const [open, setOpen] = useState<string | null>(null);
  const list = useExams((s) => s.monthly).filter(
    (m) => m.term === f.term && m.className === f.cls && m.section === f.sec,
  );
  const make = () => {
    const err = exams.addMonthly({
      term: f.term as Term,
      className: f.cls,
      section: f.sec,
      from,
      to,
    });
    if (err) toast.error(err);
    else toast.success("Report period created");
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
                      <GhostBtn onClick={() => exams.toggleMonthly(m.id)}>
                        {m.published ? "Mark as Unpublish" : "Publish"}
                      </GhostBtn>
                      <GhostBtn tone="danger" onClick={() => exams.removeMonthly(m.id)}>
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

function Sheet({ m }: { m: MonthlyReport }) {
  const students = useClassStudents(m.className, m.section);
  const ac = useAcademics((s) => s);
  const prefix = classKey(m.className, m.section) + "|";
  const days = Object.entries(ac.attendance).filter(
    ([k]) =>
      k.startsWith(prefix) && k.slice(prefix.length) >= m.from && k.slice(prefix.length) <= m.to,
  );
  const tasks = ac.tasks.filter(
    (t) =>
      t.className === m.className && t.section === m.section && t.date >= m.from && t.date <= m.to,
  );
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
              const mine = tasks.filter((t) => t.marks[s.id] !== undefined);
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
