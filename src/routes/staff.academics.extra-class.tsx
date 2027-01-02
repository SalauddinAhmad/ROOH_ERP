import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card } from "@/components/app/ui";
import {
  AcademicsPage,
  PickFirst,
  StudentChips,
  useClassPicker,
  useClassStudents,
  useSubjects,
} from "@/components/app/academics-ui";
import {
  ConfirmBox,
  Field,
  GhostBtn,
  SelectField,
  SubmitBtn,
  TextArea,
  confirmSchema,
  parseForm,
  v,
} from "@/components/app/forms";
import { academicSetup } from "@/lib/academic-setup-client";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/academics/extra-class")({
  head: () => ({
    meta: [{ title: "Special & Extra Class — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: ExtraClassPage,
});
const schema = z.object({
  subject: v.req(60),
  date: v.date(),
  time: z.string().regex(/^\d{2}:\d{2}$/, "must be a valid time"),
  note: v.opt(500),
  confirm: confirmSchema,
});

function ExtraClassPage() {
  const pick = useClassPicker();
  const students = useClassStudents(pick.cls, pick.sec);
  const subjects = useSubjects(pick.cls);
  const [sel, setSel] = useState<string[]>([]),
    [key, setKey] = useState(0);
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    if (d.date < today()) return void toast.error("Pick today or a future date");
    if (!sel.length) return void toast.error("Pick the students who must attend");
    const err = await academicSetup.saveExtra({
      subject: d.subject,
      date: d.date,
      time: d.time,
      note: d.note ?? "",
      className: pick.cls,
      section: pick.sec,
      students: sel,
    });
    if (err) return void toast.error(err);
    toast.success(`Extra class set for ${sel.length} students`);
    setSel([]);
    setKey((k) => k + 1);
  };
  return (
    <AcademicsPage
      title="Special & Extra Class"
      subtitle="Arrange extra support classes for selected students."
    >
      <Card>{pick.ui}</Card>
      {!pick.ready ? (
        <PickFirst />
      ) : (
        <Card title="New extra class">
          <form key={key} onSubmit={save} noValidate className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <SelectField label="Subject" name="subject" required options={subjects} />
              <Field label="Date" name="date" type="date" required defaultValue={today()} />
              <Field label="Time" name="time" type="time" required defaultValue="14:00" />
            </div>
            <TextArea label="Note" name="note" />
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">
                Students ({sel.length}/{students.length})
              </p>
              <GhostBtn
                onClick={() =>
                  setSel(sel.length === students.length ? [] : students.map((s) => s.id))
                }
              >
                {sel.length === students.length ? "Clear" : "Select all"}
              </GhostBtn>
            </div>
            <StudentChips
              students={students}
              selected={sel}
              onToggle={(id) =>
                setSel((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))
              }
            />
            <ConfirmBox />
            <SubmitBtn>Submit</SubmitBtn>
          </form>
        </Card>
      )}
    </AcademicsPage>
  );
}
