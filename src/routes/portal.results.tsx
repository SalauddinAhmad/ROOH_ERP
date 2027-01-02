import { createFileRoute } from "@tanstack/react-router";
import { refreshGuardianExams } from "@/lib/exam-snapshot-client";
import { usePortalStudent } from "@/components/app/context";
import { Empty, PortalPage } from "@/components/app/portal-ui";
import { Card } from "@/components/app/ui";
import { TERMS } from "@/lib/academic-store";
import { useGuardianAcademics } from "@/lib/academic-setup-client";
import { getExams, rKey, termResult, useExams } from "@/lib/exam-store";
import { useMyCoursework } from "@/lib/academic-tasks-client";

export const Route = createFileRoute("/portal/results")({
  ssr: false,
  loader: () => refreshGuardianExams(),
  head: () => ({
    meta: [
      { title: "Results — ROOH Student Portal" },
      { name: "description", content: "Published term results by subject." },
    ],
  }),
  component: Results,
});

function Results() {
  const s = usePortalStudent();
  const published = useExams((x) => x.published);
  useExams((x) => x.examMarks); // re-render when marks change
  const tasks = useMyCoursework();
  // False when the exam records could not be read (the loader has already said so).
  const loaded = Route.useLoaderData();
  // Null until the server answers: no result is worked out without the school's subject list.
  const school = useGuardianAcademics();
  const subjects = (school?.subjects ?? []).filter((x) => x.examEligible).map((x) => x.name);
  // Only terms the school has published for this class & section are shown, and only once the
  // coursework has arrived: a result worked out without it would show the wrong total.
  const ready = loaded && !!school && !!tasks;
  const terms = ready ? TERMS.filter((t) => published[rKey(t, s.className, s.section)]) : [];
  return (
    <PortalPage
      title="Results"
      subtitle={`${s.className} · Section ${s.section} · Session ${s.session}`}
    >
      {ready && !terms.length && (
        <Empty text="Results will appear here once the school publishes them" />
      )}
      {terms.map((t) => {
        const r = termResult(t, s.id, s.className, s.section, subjects, tasks!, getExams());
        return (
          <div key={t} className="space-y-3">
            <Card>
              <p className="text-sm text-muted-foreground">{t}</p>
              <p className="text-4xl font-bold text-primary">
                {r.avg}% <span className="text-xl text-brand">{r.grade}</span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                GPA {r.gpa.toFixed(2)}
                {r.failed ? " · needs improvement in a subject" : ""}
              </p>
            </Card>
            <Card title="Subjects">
              <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 text-sm">
                {["Subject", "Total", "Grade"].map((h) => (
                  <span key={h} className="pb-2 text-xs font-semibold text-muted-foreground">
                    {h}
                  </span>
                ))}
                {r.rows.map((x) => [
                  <span key={x.subject + "s"} className="border-t py-2.5 font-medium">
                    {x.subject}
                  </span>,
                  <span key={x.subject + "t"} className="border-t py-2.5 text-right">
                    {x.complete ? x.total : "—"}
                  </span>,
                  <span
                    key={x.subject + "g"}
                    className="border-t py-2.5 text-right font-bold text-primary"
                  >
                    {x.grade}
                  </span>,
                ])}
              </div>
            </Card>
          </div>
        );
      })}
    </PortalPage>
  );
}
