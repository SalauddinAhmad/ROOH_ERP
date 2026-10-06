import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Card } from "@/components/app/ui";
import { ModulePage } from "@/components/app/ModulePage";
import { GhostBtn, inputCls } from "@/components/app/forms";
import { DEFAULT_GRADES, exams, useExams, type GradeBand } from "@/lib/exam-store";

export const Route = createFileRoute("/staff/exams/grading")({
  head: () => ({ meta: [{ title: "Grading Settings — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: Grading,
});

function Grading() {
  const saved = useExams((s) => s.grades);
  const [rows, setRows] = useState<GradeBand[]>(saved);
  const upd = (i: number, p: Partial<GradeBand>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const save = () => {
    if (rows.some((r) => !r.grade.trim())) return void toast.error("Every row needs a grade name");
    const err = exams.saveGrades(rows); if (err) toast.error(err); else toast.success("Grading saved");
  };
  return (
    <ModulePage perm="module.settings" section="settings" sectionLabel="Settings" title="Grading Settings" subtitle="Marks (%) needed for each grade and its grade point. Used by every report card.">
      <Card>
        <div className="space-y-2">
          <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 text-xs font-semibold text-muted-foreground"><span>Grade</span><span>From (%)</span><span>Point</span><span /></div>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2">
              <input value={r.grade} maxLength={4} onChange={(e) => upd(i, { grade: e.target.value })} className={inputCls} aria-label="Grade" />
              <input inputMode="numeric" value={r.min} onChange={(e) => upd(i, { min: Math.min(100, Number(e.target.value.replace(/\D/g, "")) || 0) })} className={inputCls} aria-label="Minimum marks" />
              <input inputMode="decimal" value={r.point} onChange={(e) => upd(i, { point: Math.min(5, Math.max(0, Number(e.target.value) || 0)) })} className={inputCls} aria-label="Grade point" />
              <GhostBtn tone="danger" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}><Trash2 className="inline size-4" /></GhostBtn>
            </div>
          ))}
          <div className="flex flex-wrap gap-2 pt-2">
            <GhostBtn onClick={() => setRows((x) => [...x, { grade: "", min: 0, point: 0 }])}><Plus className="inline size-4" /> Add grade</GhostBtn>
            <GhostBtn onClick={() => setRows(DEFAULT_GRADES)}>Reset to default</GhostBtn>
            <button type="button" onClick={save} className="h-11 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground">Save</button>
          </div>
          <p className="text-xs text-muted-foreground">A subject at the lowest grade (point 0) makes the overall GPA 0 for the term.</p>
        </div>
      </Card>
    </ModulePage>
  );
}
