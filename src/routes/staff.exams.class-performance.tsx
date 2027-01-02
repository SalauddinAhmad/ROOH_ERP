import { createFileRoute } from "@tanstack/react-router";
import { refreshStaffExams } from "@/lib/exam-snapshot-client";
import { useEffect, useState } from "react";
import { ExamsPage, MarkEntry, useTermClass } from "@/components/app/exams-ui";
import { PickFirst } from "@/components/app/academics-ui";
import { rKey } from "@/lib/exam-store";
import { fetchClassPerf, saveClassPerf } from "@/lib/exam-config-client";
import type { Term } from "@/lib/academic-rules";

export const Route = createFileRoute("/staff/exams/class-performance")({
  ssr: false,
  loader: () => refreshStaffExams(),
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
  // Marks come from the server. The entry form mounts only once the saved marks for this exact key arrive.
  const [loaded, setLoaded] = useState<{
    key: string;
    marks: Record<string, number> | null;
  } | null>(null);
  useEffect(() => {
    if (!f.ready) return;
    let alive = true;
    void fetchClassPerf(f.term as Term, f.cls, f.sec, f.subject).then((m) => {
      if (alive) setLoaded({ key, marks: m });
    });
    return () => {
      alive = false;
    };
  }, [key, f.ready, f.term, f.cls, f.sec, f.subject]);
  const current = loaded?.key === key ? loaded.marks : undefined;
  return (
    <ExamsPage
      title="Student Class Performance"
      subtitle="Teacher's in-class performance mark per subject (out of 10)."
    >
      {f.ui}
      {!f.ready ? (
        <PickFirst what="term, class, section and subject" />
      ) : current === undefined ? (
        <p className="text-sm text-muted-foreground">Loading saved marks…</p>
      ) : current === null ? (
        <p className="text-sm text-destructive">
          Could not load the saved marks. Check your connection and reload the page.
        </p>
      ) : (
        <MarkEntry
          key={key}
          title={`${f.term} · ${f.subject} · class performance`}
          outOf={10}
          cls={f.cls}
          sec={f.sec}
          initial={current}
          onSave={async (m) => {
            const r = await saveClassPerf(f.term as Term, f.cls, f.sec, f.subject, m);
            return r.ok ? null : r.message;
          }}
        />
      )}
    </ExamsPage>
  );
}
