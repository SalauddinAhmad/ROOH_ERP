import { createFileRoute } from "@tanstack/react-router";
import { refreshStaffExams } from "@/lib/exam-snapshot-client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Card, Pill } from "@/components/app/ui";
import { ModulePage } from "@/components/app/ModulePage";
import { GhostBtn, inputCls } from "@/components/app/forms";
import { CLASSES } from "@/lib/student-store";
import { DEFAULT_GRADES, useExams, type GradeBand } from "@/lib/exam-store";
import { clearClassGrades, saveGrades } from "@/lib/exam-config-client";

export const Route = createFileRoute("/staff/exams/grading")({
  ssr: false,
  loader: () => refreshStaffExams(),
  head: () => ({
    meta: [{ title: "Grading Settings — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: GradingRoute,
});

const ALL = "__default";

/** The editor mounts only with the school's scales: after a failed load it would offer the defaults. */
function GradingRoute() {
  const loaded = Route.useLoaderData();
  return <Grading key={String(loaded)} loaded={loaded} />;
}

function Grading({ loaded }: { loaded: boolean }) {
  const st = useExams((s) => s);
  const [scope, setScope] = useState(ALL);
  const own = scope !== ALL && !!st.classGrades?.[scope]?.length;
  const source = scope === ALL ? st.grades : own ? st.classGrades[scope]! : st.grades;
  const [rows, setRows] = useState<GradeBand[]>(source);
  useEffect(() => {
    setRows(source);
    // Not on `source`: a save elsewhere must not overwrite the rows being edited here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, own]);
  const upd = (i: number, p: Partial<GradeBand>) =>
    setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const sorted = [...rows].sort((a, b) => b.min - a.min);
  const maxOf = (b: GradeBand) => {
    const i = sorted.indexOf(b);
    return i <= 0 ? 100 : sorted[i - 1]!.min - 1;
  };
  const save = async () => {
    if (rows.some((r) => !r.grade.trim())) return void toast.error("Every row needs a grade name");
    const r = await saveGrades(rows, scope === ALL ? undefined : scope);
    if (!r.ok) toast.error(r.message);
    else toast.success(scope === ALL ? "Default grading saved" : `Grading saved for ${scope}`);
  };

  if (!loaded)
    return (
      <ModulePage
        perm="module.settings"
        section="settings"
        sectionLabel="Settings"
        title="Grading Settings"
      >
        <p className="text-sm text-destructive">
          Could not load exam data from the school server. Check your connection and reload the
          page.
        </p>
      </ModulePage>
    );

  return (
    <ModulePage
      perm="module.settings"
      section="settings"
      sectionLabel="Settings"
      title="Grading Settings"
      subtitle="Grade scale per class: marks range, grade point and performance remark. Used by every report card."
    >
      <Card title="Scale for">
        <div className="flex flex-wrap gap-2">
          {[ALL, ...CLASSES].map((c) => {
            const has = c !== ALL && !!st.classGrades?.[c]?.length;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setScope(c)}
                className={`h-10 rounded-xl border px-3 text-xs font-semibold transition ${scope === c ? "border-brand bg-brand text-brand-foreground" : "bg-card text-primary hover:bg-muted"}`}
              >
                {c === ALL ? "Default (all classes)" : c}
                {has && <span className="ml-1.5">●</span>}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          {scope === ALL ? (
            "Classes without their own scale use this default."
          ) : own ? (
            <>{scope} uses its own scale.</>
          ) : (
            <>{scope} currently uses the default scale. Edit and save to give it its own.</>
          )}
        </p>
      </Card>

      <Card
        title={scope === ALL ? "Default scale" : `${scope} scale`}
        action={
          scope !== ALL && own ? (
            <Pill tone="brand">Own scale</Pill>
          ) : (
            <Pill tone="neutral">Default</Pill>
          )
        }
      >
        <div className="overflow-x-auto">
          <div className="min-w-[640px] space-y-2">
            <div className="grid grid-cols-[5rem_6rem_6rem_6rem_1fr_auto] gap-2 text-xs font-semibold text-muted-foreground">
              <span>Grade</span>
              <span>From (%)</span>
              <span>To (%)</span>
              <span>Point</span>
              <span>Performance</span>
              <span />
            </div>
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-[5rem_6rem_6rem_6rem_1fr_auto] gap-2">
                <input
                  value={r.grade}
                  maxLength={4}
                  onChange={(e) => upd(i, { grade: e.target.value })}
                  className={inputCls}
                  aria-label="Grade"
                />
                <input
                  inputMode="numeric"
                  value={r.min}
                  onChange={(e) =>
                    upd(i, { min: Math.min(100, Number(e.target.value.replace(/\D/g, "")) || 0) })
                  }
                  className={inputCls}
                  aria-label="Minimum marks"
                />
                <div
                  className={`${inputCls} flex items-center bg-muted text-muted-foreground`}
                  aria-label="Maximum marks"
                >
                  {maxOf(r)}
                </div>
                <input
                  inputMode="decimal"
                  value={r.point}
                  onChange={(e) =>
                    upd(i, { point: Math.min(5, Math.max(0, Number(e.target.value) || 0)) })
                  }
                  className={inputCls}
                  aria-label="Grade point"
                />
                <input
                  value={r.remark ?? ""}
                  maxLength={60}
                  placeholder="e.g. Outstanding"
                  onChange={(e) => upd(i, { remark: e.target.value })}
                  className={inputCls}
                  aria-label="Performance"
                />
                <GhostBtn tone="danger" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}>
                  <Trash2 className="inline size-4" />
                </GhostBtn>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 pt-4">
          <GhostBtn onClick={() => setRows((x) => [...x, { grade: "", min: 0, point: 0 }])}>
            <Plus className="inline size-4" /> Add grade
          </GhostBtn>
          <GhostBtn onClick={() => setRows(scope === ALL ? DEFAULT_GRADES : st.grades)}>
            {scope === ALL ? "Reset to default" : "Copy default"}
          </GhostBtn>
          {scope !== ALL && own && (
            <GhostBtn
              tone="danger"
              onClick={async () => {
                const r = await clearClassGrades(scope);
                if (!r.ok) return void toast.error(r.message);
                toast.success(`${scope} now uses the default scale`);
              }}
            >
              Use default for {scope}
            </GhostBtn>
          )}
          <button
            type="button"
            onClick={save}
            className="h-11 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground"
          >
            Save
          </button>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          “To (%)” is set automatically from the next grade. A subject at point 0 makes the term GPA
          0.
        </p>
      </Card>
    </ModulePage>
  );
}
