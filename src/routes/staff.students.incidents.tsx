import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import {
  ConfirmBox,
  DataTable,
  Field,
  FileField,
  FormGrid,
  SearchBar,
  SubmitBtn,
  TextArea,
  confirmSchema,
  matches,
  parseForm,
  readFile,
  v,
} from "@/components/app/forms";
import { StudentSelect } from "@/components/app/StudentForm";
import { fullName, students, useStudents } from "@/lib/student-store";
import { fmtDate } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/students/incidents")({
  head: () => ({
    meta: [{ title: "Incident Report — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: IncidentsPage,
});
const schema = z.object({
  studentId: v.req(30),
  date: v.date(),
  title: v.req(100),
  description: v.req(1000),
  action: v.opt(1000),
  confirm: confirmSchema,
});

function IncidentsPage() {
  const list = useStudents((s) => s.incidents);
  const all = useStudents((s) => s.students);
  const [q, setQ] = useState("");
  const [key, setKey] = useState(0);
  const name = (id: string) => {
    const s = all.find((x) => x.id === id);
    return s ? fullName(s) : id;
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const d = parseForm(schema, form);
    if (!d) return;
    const file = readFile(form, "file");
    if (file === false) return;
    const { confirm: _c, ...rest } = d;
    students.addIncident({ ...rest, file });
    toast.success("Incident recorded");
    setKey((k) => k + 1);
  };
  const rows = list.filter((i) => matches(q, i.studentId, name(i.studentId), i.title));
  return (
    <StudentsPage
      title="Incident Report"
      subtitle="Record behaviour, safety or health incidents with any attachment."
    >
      <Card title="New incident">
        <form key={key} onSubmit={submit} className="space-y-4" noValidate>
          <FormGrid>
            <StudentSelect />
            <Field
              label="Date"
              name="date"
              type="date"
              required
              defaultValue={new Date().toISOString().slice(0, 10)}
            />
            <Field label="Title" name="title" required />
          </FormGrid>
          <div className="grid gap-4 md:grid-cols-2">
            <TextArea label="What happened" name="description" required />
            <TextArea label="Action taken" name="action" />
          </div>
          <FileField label="Attachment (image or PDF)" name="file" />
          <ConfirmBox />
          <SubmitBtn>Submit</SubmitBtn>
        </form>
      </Card>
      <Card title="Incidents">
        <div className="mb-3">
          <SearchBar value={q} onChange={setQ} />
        </div>
        <DataTable
          rowKey={(r) => r.id}
          rows={rows}
          empty="No incidents recorded"
          cols={[
            { label: "Date", cell: (r) => fmtDate(r.date) },
            { label: "Title", cell: (r) => r.title, primary: true },
            { label: "Student", cell: (r) => `${name(r.studentId)} (${r.studentId})` },
            {
              label: "Description",
              cell: (r) => <span className="line-clamp-2 max-w-64">{r.description}</span>,
            },
            { label: "Attachment", cell: (r) => r.file?.name ?? "—" },
          ]}
        />
      </Card>
    </StudentsPage>
  );
}
