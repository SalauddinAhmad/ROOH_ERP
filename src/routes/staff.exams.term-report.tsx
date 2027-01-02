import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { refreshStaffExams } from "@/lib/exam-snapshot-client";
import { toast } from "sonner";
import { Card, Pill } from "@/components/app/ui";
import { ExamsPage, ReportCard, useExamSubjects, useTermClass } from "@/components/app/exams-ui";
import { examSubjectsProblem } from "@/lib/academic-setup-rules";
import { PickFirst, useClassStudents } from "@/components/app/academics-ui";
import { DataTable, PrintBtn } from "@/components/app/forms";
import { StudentIdLink } from "@/components/app/StudentId";
import { fullName } from "@/lib/student-store";
import { rKey, termResult, useExams } from "@/lib/exam-store";
import { fetchPublished, setPublished } from "@/lib/exam-config-client";
import { useClassTasks } from "@/lib/academic-tasks-client";
import type { Term } from "@/lib/academic-rules";

export const Route = createFileRoute("/staff/exams/term-report")({
  ssr: false,
  loader: () => refreshStaffExams(),
  head: () => ({
    meta: [{ title: "Term Report — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: TermReport,
});

function TermReport() {
  const f = useTermClass();
  const students = useClassStudents(f.cls, f.sec);
  const subs = useExamSubjects(f.cls);
  const ex = useExams((s) => s);
  const tasks = useClassTasks(f.cls, f.sec, f.ready);
  const key = rKey(f.term, f.cls, f.sec);
  // Publish state is read from the server for this class and section; the cache is only a mirror.
  const [pub, setPub] = useState<{ key: string; on: boolean } | null>(null);
  useEffect(() => {
    if (!f.ready) return;
    let live = true;
    void fetchPublished(f.term as Term, f.cls, f.sec).then((on) => {
      if (live && on !== null) setPub({ key, on });
    });
    return () => {
      live = false;
    };
  }, [f.ready, f.term, f.cls, f.sec, key]);
  const published = pub?.key === key ? pub.on : false;
  const ranked = students
    .map((s) => ({ s, r: termResult(f.term, s.id, f.cls, f.sec, subs, tasks, ex) }))
    .sort((a, b) => b.r.gpa - a.r.gpa || b.r.avg - a.r.avg);
  const toggle = async () => {
    const problem = published ? null : examSubjectsProblem(subs);
    if (problem) return void toast.error(problem);
    if (!published && ranked.some((x) => !x.r.complete))
      return void toast.error("Some term exam marks are missing — complete Make Term Result first");
    const r = await setPublished(f.term as Term, f.cls, f.sec, !published);
    if (!r.ok) return void toast.error(r.message);
    setPub({ key, on: !published });
    toast.success(published ? "Result unpublished" : "Result published to guardians");
  };
  return (
    <ExamsPage title="Term Report" subtitle="Class result sheet, report cards and publishing.">
      {f.ui}
      {!f.ready ? (
        <PickFirst />
      ) : (
        <>
          <Card
            title={`${f.term} · ${f.cls} - ${f.sec}`}
            action={
              <div className="flex gap-2 print:hidden">
                <PrintBtn label="Print Report" />
                <button
                  type="button"
                  onClick={toggle}
                  disabled={pub?.key !== key}
                  className={`h-11 rounded-xl px-5 text-sm font-semibold disabled:opacity-50 ${published ? "border text-primary" : "bg-primary text-primary-foreground"}`}
                >
                  {published ? "Unpublish" : "Publish"}
                </button>
              </div>
            }
          >
            <div className="print:hidden">
              <DataTable
                rowKey={(x) => x.s.id}
                rows={ranked}
                empty="No active students"
                cols={[
                  {
                    label: "Position",
                    cell: (x) =>
                      x.r.failed ? "—" : String(ranked.filter((y) => !y.r.failed).indexOf(x) + 1),
                  },
                  { label: "Student ID", cell: (x) => <StudentIdLink id={x.s.id} /> },
                  { label: "Name", cell: (x) => fullName(x.s), primary: true },
                  { label: "Average", cell: (x) => `${x.r.avg}%` },
                  { label: "GPA", cell: (x) => x.r.gpa.toFixed(2) },
                  {
                    label: "Grade",
                    cell: (x) => <Pill tone={x.r.failed ? "danger" : "brand"}>{x.r.grade}</Pill>,
                  },
                  {
                    label: "Marks",
                    cell: (x) => (
                      <Pill tone={x.r.complete ? "success" : "neutral"}>
                        {x.r.complete ? "Complete" : "Pending"}
                      </Pill>
                    ),
                  },
                ]}
              />
            </div>
          </Card>
          <div className="space-y-4">
            {ranked.map((x) => (
              <ReportCard key={x.s.id} student={x.s} term={f.term} tasks={tasks} />
            ))}
          </div>
        </>
      )}
    </ExamsPage>
  );
}
