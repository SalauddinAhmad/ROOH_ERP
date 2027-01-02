import { createFileRoute } from "@tanstack/react-router";
import { refreshStaffExams } from "@/lib/exam-snapshot-client";
import { useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/app/ui";
import { ExamsPage, useExamSubjects } from "@/components/app/exams-ui";
import { PickFirst } from "@/components/app/academics-ui";
import { FilterSelect, inputCls } from "@/components/app/forms";
import { SCHOOL_TYPES, classesOfType } from "@/lib/academic-store";
import { useExams, weightsOf, type Weights } from "@/lib/exam-store";
import { saveWeights } from "@/lib/exam-config-client";

export const Route = createFileRoute("/staff/exams/report-parameter")({
  ssr: false,
  loader: () => refreshStaffExams(),
  head: () => ({
    meta: [{ title: "Report Parameter — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: ParamPage,
});

const PARTS: [keyof Weights, string][] = [
  ["exam", "Term Exam"],
  ["ct", "Class Test"],
  ["cw", "Class Work"],
  ["hw", "Home Work"],
];

function ParamPage() {
  // After a failed load the store holds default weights, which must not be shown or saved.
  const loaded = Route.useLoaderData();
  const [type, setType] = useState(""),
    [cls, setCls] = useState("");
  const subjects = useExamSubjects(cls);
  const ex = useExams((s) => s);
  return (
    <ExamsPage
      title="Report Parameter"
      subtitle="How much each part counts in a subject's term result (must total 100)."
    >
      <Card>
        <div className="grid gap-2 sm:grid-cols-3">
          <FilterSelect
            value={type}
            onChange={(t) => {
              setType(t);
              setCls("");
            }}
            options={SCHOOL_TYPES}
            placeholder="All school types"
          />
          <FilterSelect
            value={cls}
            onChange={setCls}
            options={classesOfType(type)}
            placeholder="Select class"
          />
        </div>
      </Card>
      {!loaded ? (
        <p className="text-sm text-destructive">
          Could not load exam data from the school server. Check your connection and reload the
          page.
        </p>
      ) : !cls ? (
        <PickFirst what="a class" />
      ) : (
        <Card title={`${cls} — subject weights`}>
          <div className="space-y-3">
            {subjects.map((sub) => (
              <Row
                key={`${cls}-${sub}-${JSON.stringify(weightsOf(cls, sub, ex))}`}
                cls={cls}
                subject={sub}
                init={weightsOf(cls, sub, ex)}
              />
            ))}
            {!subjects.length && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No exam subjects. Add them in Academics → Class & Subject.
              </p>
            )}
          </div>
        </Card>
      )}
    </ExamsPage>
  );
}

function Row({ cls, subject, init }: { cls: string; subject: string; init: Weights }) {
  const [w, setW] = useState(init);
  const total = w.exam + w.ct + w.cw + w.hw;
  const save = async () => {
    const r = await saveWeights(cls, subject, w);
    if (!r.ok) toast.error(r.message);
    else toast.success(`${subject} saved`);
  };
  return (
    <div className="grid items-end gap-2 rounded-2xl border p-3 sm:grid-cols-[1fr_repeat(4,6rem)_auto_auto]">
      <p className="font-semibold text-primary">{subject}</p>
      {PARTS.map(([k, label]) => (
        <label key={k} className="space-y-1 text-xs text-muted-foreground">
          {label}
          <input
            inputMode="numeric"
            value={w[k]}
            onChange={(e) =>
              setW({
                ...w,
                [k]: Math.max(0, Math.min(100, Number(e.target.value.replace(/\D/g, "")) || 0)),
              })
            }
            className={`${inputCls} text-center`}
            aria-label={`${subject} ${label}`}
          />
        </label>
      ))}
      <p className={`text-sm font-bold ${total === 100 ? "text-success" : "text-destructive"}`}>
        {total}%
      </p>
      <button
        type="button"
        onClick={save}
        className="h-11 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-foreground"
      >
        Save
      </button>
    </div>
  );
}
