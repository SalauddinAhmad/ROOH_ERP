import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Trash2 } from "lucide-react";
import { Card } from "@/components/app/ui";
import { ExamsPage } from "@/components/app/exams-ui";
import {
  ConfirmBox,
  DataTable,
  Field,
  FileField,
  FilterSelect,
  GhostBtn,
  SelectField,
  SubmitBtn,
  confirmSchema,
  parseForm,
  readFile,
  v,
} from "@/components/app/forms";
import { CLASSES } from "@/lib/student-store";
import { EXAM_TYPES } from "@/lib/exam-store";
import { addSchedule, fetchSchedules, removeSchedule } from "@/lib/exam-config-client";
import { fmtDate } from "@/lib/portal-data";

type ScheduleView = {
  id: string;
  examType: string;
  className: string;
  title: string;
  createdAt: string;
};

export const Route = createFileRoute("/staff/exams/schedule")({
  head: () => ({
    meta: [{ title: "Exam Schedule — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: Schedule,
});

const schema = z.object({
  examType: v.oneOf(EXAM_TYPES),
  className: v.oneOf(CLASSES),
  title: v.req(120),
  confirm: confirmSchema,
});

function Schedule() {
  // Timetable entries come from the server; removing one archives it on the server.
  const [all, setAll] = useState<ScheduleView[] | null>(null);
  const reload = async () => {
    setAll((await fetchSchedules()) ?? []);
  };
  useEffect(() => {
    void reload();
  }, []);
  const [type, setType] = useState(""),
    [cls, setCls] = useState(""),
    [key, setKey] = useState(0);
  const rows = (all ?? []).filter(
    (x) => (!type || x.examType === type) && (!cls || x.className === cls),
  );
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const d = parseForm(schema, form);
    if (!d) return;
    const file = readFile(form, "routine", ["image", "pdf"]);
    if (file === false) return;
    if (!file) return void toast.error("Attach the exam routine (PDF, JPG or PNG)");
    const r = await addSchedule(d.examType, d.className, d.title);
    if (!r.ok) return void toast.error(r.message);
    toast.success("Exam schedule added");
    setKey((k) => k + 1);
    void reload();
  };
  const remove = async (id: string) => {
    const r = await removeSchedule(id);
    if (!r.ok) return void toast.error(r.message);
    void reload();
  };
  return (
    <ExamsPage title="Exam Schedule" subtitle="Upload the exam routine for each class.">
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Add schedule">
          <form key={key} onSubmit={save} noValidate className="space-y-4">
            <SelectField label="Exam Type" name="examType" required options={EXAM_TYPES} />
            <SelectField label="Class" name="className" required options={CLASSES} />
            <Field label="Title" name="title" required placeholder="e.g. Mid Term routine 2026" />
            <FileField
              label="Exam Routine (PDF, JPG, PNG)"
              name="routine"
              accept="application/pdf,image/jpeg,image/png"
            />
            <ConfirmBox />
            <SubmitBtn>Add</SubmitBtn>
          </form>
        </Card>
        <Card title={`Schedules (${rows.length})`} className="lg:col-span-2">
          <div className="mb-4 flex flex-wrap gap-2">
            <FilterSelect
              value={type}
              onChange={setType}
              options={EXAM_TYPES}
              placeholder="All exams"
            />
            <FilterSelect
              value={cls}
              onChange={setCls}
              options={CLASSES}
              placeholder="All classes"
            />
          </div>
          <DataTable
            rowKey={(x) => x.id}
            rows={rows}
            empty="No schedule uploaded"
            cols={[
              { label: "Title", cell: (x) => x.title, primary: true },
              { label: "Exam", cell: (x) => x.examType },
              { label: "Class", cell: (x) => x.className },
              { label: "Added", cell: (x) => fmtDate(x.createdAt.slice(0, 10)) },
              {
                label: "",
                cell: (x) => (
                  <GhostBtn tone="danger" onClick={() => void remove(x.id)}>
                    <Trash2 className="inline size-4" />
                  </GhostBtn>
                ),
              },
            ]}
          />
          <p className="mt-3 text-xs text-muted-foreground">
            The timetable entry is saved on the school's server. The routine file itself is not yet
            stored on the server; only the entry is kept.
          </p>
        </Card>
      </div>
    </ExamsPage>
  );
}
