import { createFileRoute } from "@tanstack/react-router";
import { ExamsPage, MarkEntry, useTermClass } from "@/components/app/exams-ui";
import { PickFirst } from "@/components/app/academics-ui";
import { exams, rKey, useExams } from "@/lib/exam-store";

export const Route = createFileRoute("/staff/exams/make-result")({
  head: () => ({
    meta: [{ title: "Make Term Result — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: MakeResult,
});

function MakeResult() {
  const f = useTermClass(true);
  const key = rKey(f.term, f.cls, f.sec, f.subject);
  const initial = useExams((s) => s.examMarks[key]) ?? {};
  return (
    <ExamsPage
      title="Make Term Result"
      subtitle="Enter term exam marks. CT, CW and HW marks come from Academics automatically."
    >
      {f.ui}
      {!f.ready ? (
        <PickFirst what="term, class, section and subject" />
      ) : (
        <MarkEntry
          key={key}
          title={`${f.term} · ${f.subject} · ${f.cls} - ${f.sec}`}
          outOf={100}
          cls={f.cls}
          sec={f.sec}
          initial={initial}
          onSave={(m) => exams.setExamMarks(key, m)}
        />
      )}
    </ExamsPage>
  );
}
