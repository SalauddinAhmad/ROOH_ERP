import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card, Pill } from "@/components/app/ui";
import { AcademicsPage, useSubjects } from "@/components/app/academics-ui";
import { useEmployeeCtx } from "@/components/app/context";
import { ConfirmBox, DataTable, Field, FilterSelect, GhostBtn, SelectField, SubmitBtn, TextArea, confirmSchema, parseForm, v } from "@/components/app/forms";
import { CLASSES } from "@/lib/student-store";
import { TERMS, WEEKS, academics, today, useAcademics, type Term } from "@/lib/academic-store";
import { fmtDate } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/academics/lesson-plans")({
  head: () => ({ meta: [{ title: "Lesson Plan — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: LessonPlanPage,
});
const schema = z.object({ week: v.oneOf(WEEKS), subject: v.req(60), chapter: v.req(120), topic: v.req(120), lesson: z.string().trim().min(1, "is required").max(1500), duration: v.req(30), confirm: confirmSchema });
const tone = { Pending: "brand", Approved: "success", Returned: "danger" } as const;

function LessonPlanPage() {
  const me = useEmployeeCtx();
  const all = useAcademics((s) => s.lessons);
  const [term, setTerm] = useState<string>(TERMS[0]), [cls, setCls] = useState(""), [subj, setSubj] = useState(""), [week, setWeek] = useState(""), [key, setKey] = useState(0);
  const subjects = useSubjects(cls);
  const rows = all.filter((l) => l.term === term && (!cls || l.className === cls) && (!subj || l.subject === subj) && (!week || l.week === week)).sort((a, b) => a.week.localeCompare(b.week));
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!cls) return void toast.error("Choose a class first");
    const d = parseForm(schema, e.currentTarget); if (!d) return;
    academics.saveLesson({ ...d, term: term as Term, className: cls, submittedOn: today(), by: me.name, status: "Pending" });
    toast.success("Lesson plan submitted for approval"); setKey((k) => k + 1);
  };
  return (
    <AcademicsPage title="Lesson Plan" subtitle="Weekly plan per subject; the department head approves or returns it.">
      <Card>
        <div className="grid gap-2 sm:grid-cols-4">
          <FilterSelect value={term} onChange={setTerm} options={TERMS} placeholder="Select term" />
          <FilterSelect value={cls} onChange={(c) => { setCls(c); setSubj(""); }} options={CLASSES} placeholder="Select class" />
          <FilterSelect value={subj} onChange={setSubj} options={subjects} placeholder="All subjects" />
          <FilterSelect value={week} onChange={setWeek} options={WEEKS} placeholder="All weeks" />
        </div>
      </Card>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Make lesson plan">
          <form key={`${key}-${cls}`} onSubmit={save} noValidate className="space-y-4">
            <SelectField label="Week" name="week" required options={WEEKS} defaultValue={week} />
            <SelectField label="Subject" name="subject" required options={subjects} defaultValue={subj} placeholder={cls ? "Select" : "Choose class above"} />
            <Field label="Chapter" name="chapter" required />
            <Field label="Topic" name="topic" required />
            <TextArea label="Lesson (objectives & activities)" name="lesson" required />
            <Field label="Duration" name="duration" required placeholder="e.g. 3 periods" />
            <ConfirmBox /><SubmitBtn>Submit plan</SubmitBtn>
          </form>
        </Card>
        <Card title={`Plans (${rows.length})`} className="lg:col-span-2">
          <DataTable rowKey={(r) => r.id} rows={rows} empty="No lesson plans for this filter" cols={[
            { label: "Week", cell: (r) => r.week },
            { label: "Chapter / Topic", cell: (r) => <span><b className="text-primary">{r.chapter}</b><span className="block text-xs text-muted-foreground">{r.className} · {r.subject} · {r.topic}</span></span>, primary: true },
            { label: "Lesson", cell: (r) => <span className="line-clamp-2 max-w-xs text-xs">{r.lesson}</span> },
            { label: "Duration", cell: (r) => r.duration },
            { label: "Submitted", cell: (r) => `${fmtDate(r.submittedOn)} · ${r.by}` },
            { label: "Status", cell: (r) => <Pill tone={tone[r.status]}>{r.status}</Pill> },
            { label: "Action", cell: (r) => <div className="flex gap-1">{r.status !== "Approved" && <GhostBtn tone="success" onClick={() => academics.decideLesson(r.id, "Approved")}>Approve</GhostBtn>}{r.status === "Pending" && <GhostBtn onClick={() => academics.decideLesson(r.id, "Returned")}>Return</GhostBtn>}<GhostBtn tone="danger" onClick={() => academics.removeLesson(r.id)}>Remove</GhostBtn></div> },
          ]} />
        </Card>
      </div>
    </AcademicsPage>
  );
}
