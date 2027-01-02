import { createFileRoute } from "@tanstack/react-router";
import { refreshStaffExams } from "@/lib/exam-snapshot-client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/app/ui";
import { ExamsPage, useTermClass } from "@/components/app/exams-ui";
import { PickFirst, useClassStudents } from "@/components/app/academics-ui";
import { inputCls } from "@/components/app/forms";
import { fullName } from "@/lib/student-store";
import { RATINGS, rKey, type Behaviour } from "@/lib/exam-store";
import { fetchBehaviour, saveBehaviour } from "@/lib/exam-config-client";
import type { Term } from "@/lib/academic-rules";

export const Route = createFileRoute("/staff/exams/performance-summary")({
  ssr: false,
  loader: () => refreshStaffExams(),
  head: () => ({
    meta: [{ title: "Performance Summary — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: Summary,
});

const COLS: [keyof Omit<Behaviour, "comments">, string][] = [
  ["punctuality", "Punctuality"],
  ["behavior", "Class Behavior"],
  ["cleanliness", "Cleanliness"],
  ["handwriting", "Handwriting"],
];
const EMPTY: Behaviour = {
  punctuality: "",
  behavior: "",
  cleanliness: "",
  handwriting: "",
  comments: "",
};

function Summary() {
  const f = useTermClass();
  const key = rKey(f.term, f.cls, f.sec);
  return (
    <ExamsPage
      title="Performance Summary"
      subtitle="Behaviour ratings and teacher comments printed on the report card."
    >
      {f.ui}
      {!f.ready ? <PickFirst /> : <Sheet key={key} term={f.term as Term} cls={f.cls} sec={f.sec} />}
    </ExamsPage>
  );
}

type SheetState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; saved: Record<string, Behaviour> };

function Sheet({ term, cls, sec }: { term: Term; cls: string; sec: string }) {
  const students = useClassStudents(cls, sec);
  // The sheet opens only once the saved ratings arrive from the server. A failed load shows an error,
  // never an empty sheet that a submit could overwrite.
  const [state, setState] = useState<SheetState>({ status: "loading" });
  const [rows, setRows] = useState<Record<string, Behaviour>>({});
  const [sure, setSure] = useState(false);
  useEffect(() => {
    let alive = true;
    setState({ status: "loading" });
    void fetchBehaviour(term, cls, sec).then((m) => {
      if (!alive) return;
      if (!m) return setState({ status: "error" });
      const saved = m as Record<string, Behaviour>;
      setRows(saved);
      setState({ status: "ready", saved });
    });
    return () => {
      alive = false;
    };
  }, [term, cls, sec]);
  const upd = (id: string, patch: Partial<Behaviour>) =>
    setRows((r) => ({ ...r, [id]: { ...EMPTY, ...r[id], ...patch } }));
  const submit = async () => {
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    const r = await saveBehaviour(term, cls, sec, rows);
    if (!r.ok) return void toast.error(r.message);
    toast.success("Performance summary saved");
  };
  if (state.status === "loading")
    return <p className="text-sm text-muted-foreground">Loading saved ratings…</p>;
  if (state.status === "error")
    return (
      <p className="text-sm text-destructive">
        Could not load the saved ratings. Check your connection and reload the page.
      </p>
    );
  return (
    <Card title={`${cls} - ${sec}`}>
      <div className="space-y-3">
        {students.map((s) => {
          const r = { ...EMPTY, ...rows[s.id] };
          return (
            <div key={s.id} className="rounded-2xl border p-3">
              <p className="mb-2 text-sm">
                <b className="text-primary">{fullName(s)}</b>{" "}
                <span className="text-xs text-muted-foreground">{s.id}</span>
              </p>
              <div className="grid gap-2 sm:grid-cols-4">
                {COLS.map(([c, label]) => (
                  <select
                    key={c}
                    aria-label={`${label} for ${fullName(s)}`}
                    value={r[c]}
                    onChange={(e) => upd(s.id, { [c]: e.target.value })}
                    className={inputCls}
                  >
                    <option value="">{label}</option>
                    {RATINGS.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                ))}
              </div>
              <input
                value={r.comments}
                maxLength={300}
                onChange={(e) => upd(s.id, { comments: e.target.value })}
                placeholder="Comments"
                aria-label={`Comments for ${fullName(s)}`}
                className={`${inputCls} mt-2`}
              />
            </div>
          );
        })}
        {!students.length && (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No active students in this class.
          </p>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={sure}
            onChange={(e) => setSure(e.target.checked)}
            className="size-4 accent-brand"
          />{" "}
          Are you sure to submit?
        </label>
        <button
          type="button"
          onClick={submit}
          className="h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground"
        >
          Submit
        </button>
      </div>
    </Card>
  );
}
