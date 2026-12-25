import { createFileRoute } from "@tanstack/react-router";
import { ExamsPage, MarkEntry, useTermClass } from "@/components/app/exams-ui";
import { PickFirst } from "@/components/app/academics-ui";
import { exams, rKey, useExams } from "@/lib/exam-store";

export const Route = createFileRoute("/staff/exams/class-performance")({
  head: () => ({
    meta: [
      { title: "Student Class Performance — ROOH ERP" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ClassPerf,
});

function ClassPerf() {
  const f = useTermClass(true);
  const key = rKey(f.term, f.cls, f.sec, f.subject);
  const initial = useExams((s) => s.classPerf[key]) ?? {};
  return (
    <ExamsPage
      title="Student Class Performance"
      subtitle="Teacher's in-class performance mark per subject (out of 10)."
    >
      {f.ui}
      {!f.ready ? (
        <PickFirst what="term, class, section and subject" />
      ) : (
        <MarkEntry
          key={key}
          title={`${f.term} · ${f.subject} · class performance`}
          outOf={10}
          cls={f.cls}
          sec={f.sec}
          initial={initial}
          onSave={(m) => exams.setClassPerf(key, m)}
        />
      )}
    </ExamsPage>
  );
}
