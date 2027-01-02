import { createFileRoute } from "@tanstack/react-router";
import { refreshStaffExams } from "@/lib/exam-snapshot-client";
import { useEffect, useState } from "react";
import { ExamsPage, MarkEntry, useTermClass } from "@/components/app/exams-ui";
import { PickFirst } from "@/components/app/academics-ui";
import { rKey } from "@/lib/exam-store";
import { fetchMarks, saveMarks } from "@/lib/academic-records-client";
import type { Term } from "@/lib/academic-rules";

export const Route = createFileRoute("/staff/exams/make-result")({
  ssr: false,
  loader: () => refreshStaffExams(),
  head: () => ({
    meta: [{ title: "Make Term Result — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: MakeResult,
});

function MakeResult() {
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
    void fetchMarks(f.term as Term, f.cls, f.sec, f.subject).then((m) => {
      if (alive) setLoaded({ key, marks: m });
    });
    return () => {
      alive = false;
    };
  }, [key, f.ready, f.term, f.cls, f.sec, f.subject]);
  const current = loaded?.key === key ? loaded.marks : undefined;
  return (
    <ExamsPage
      title="Make Term Result"
      subtitle="Enter term exam marks. CT, CW and HW marks come from Academics automatically."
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
          title={`${f.term} · ${f.subject} · ${f.cls} - ${f.sec}`}
          outOf={100}
          cls={f.cls}
          sec={f.sec}
          initial={current}
          onSave={async (m) => {
            const r = await saveMarks(f.term as Term, f.cls, f.sec, f.subject, m);
            return r.ok ? null : r.message;
          }}
        />
      )}
    </ExamsPage>
  );
}
