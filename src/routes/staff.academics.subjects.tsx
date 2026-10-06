import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card, Pill } from "@/components/app/ui";
import { AcademicsPage } from "@/components/app/academics-ui";
import { ConfirmBox, DataTable, Field, FilterSelect, GhostBtn, SelectField, SubmitBtn, confirmSchema, parseForm, v } from "@/components/app/forms";
import { CLASSES, CURRENT_SESSION } from "@/lib/student-store";
import { academics, useAcademics } from "@/lib/academic-store";

export const Route = createFileRoute("/staff/academics/subjects")({
  head: () => ({ meta: [{ title: "Class & Subject — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: SubjectsPage,
});
const schema = z.object({ className: v.oneOf(CLASSES), name: v.req(60), examEligible: z.enum(["yes", "no"]), confirm: confirmSchema });

function SubjectsPage() {
  const all = useAcademics((s) => s.subjects);
  const [cls, setCls] = useState(""), [key, setKey] = useState(0);
  const rows = all.filter((r) => r.session === CURRENT_SESSION && (!cls || r.className === cls));
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget); if (!d) return;
    const err = academics.addSubject({ className: d.className, name: d.name, session: CURRENT_SESSION, examEligible: d.examEligible === "yes" });
    if (err) return void toast.error(err);
    toast.success("Subject added — waiting for approval"); setKey((k) => k + 1);
  };
  return (
    <AcademicsPage title="Class & Subject" subtitle="Subjects of every class and whether they count in exams.">
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Add subject">
          <form key={key} onSubmit={add} noValidate className="space-y-4">
            <SelectField label="Class" name="className" required options={CLASSES} defaultValue={cls} />
            <Field label="Subject" name="name" required placeholder="e.g. Science" />
            <SelectField label="Exam eligibility" name="examEligible" required options={[{ value: "yes", label: "Counts in exam" }, { value: "no", label: "Not in exam" }]} defaultValue="yes" />
            <ConfirmBox /><SubmitBtn>Add Subject</SubmitBtn>
          </form>
        </Card>
        <Card title={`Subjects (${rows.length})`} className="lg:col-span-2" action={<FilterSelect value={cls} onChange={setCls} options={CLASSES} placeholder="All classes" />}>
          <DataTable rowKey={(r) => r.id} rows={rows} cols={[
            { label: "Class", cell: (r) => r.className },
            { label: "Subject", cell: (r) => <b className="text-primary">{r.name}</b>, primary: true },
            { label: "Exam Eligibility", cell: (r) => <button type="button" onClick={() => academics.updateSubject(r.id, { examEligible: !r.examEligible })} title="Tap to change"><Pill tone={r.examEligible ? "success" : "neutral"}>{r.examEligible ? "Yes" : "No"}</Pill></button> },
            { label: "Status", cell: (r) => <Pill tone={r.approved ? "success" : "brand"}>{r.approved ? "Approved" : "Pending"}</Pill> },
            { label: "Action", cell: (r) => <div className="flex gap-1">{!r.approved && <GhostBtn tone="success" onClick={() => academics.updateSubject(r.id, { approved: true })}>Approve</GhostBtn>}<GhostBtn tone="danger" onClick={() => academics.removeSubject(r.id)}>Remove</GhostBtn></div> },
          ]} />
        </Card>
      </div>
    </AcademicsPage>
  );
}
