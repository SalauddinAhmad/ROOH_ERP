import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { BookOpenText } from "lucide-react";
import { Card, Pill } from "@/components/app/ui";
import {
  AcademicsPage,
  PickFirst,
  useClassPicker,
  useClassStudents,
  useSubjects,
} from "@/components/app/academics-ui";
import {
  ConfirmBox,
  Field,
  FilterSelect,
  GhostBtn,
  SelectField,
  SubmitBtn,
  TextArea,
  confirmSchema,
  parseForm,
  v,
} from "@/components/app/forms";
import { fullName } from "@/lib/student-store";
import { TERMS, type Term } from "@/lib/academic-store";
import { fmtDate } from "@/lib/portal-data";
import { useClassTasks } from "@/lib/academic-tasks-client";
import { removeDiaryEntry, sendDiaryEntry, useClassDiary } from "@/lib/academic-class-work-client";
import { autoComplete } from "@/lib/workflow-store";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/academics/diary")({
  head: () => ({ meta: [{ title: "Diary — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: DiaryPage,
});
const schema = z.object({
  date: v.date(),
  subject: v.req(60),
  homeworkId: v.opt(20),
  classworkId: v.opt(20),
  studentId: v.opt(30),
  note: z.string().trim().min(1, "is required").max(800),
  confirm: confirmSchema,
});

function DiaryPage() {
  const pick = useClassPicker();
  const [term, setTerm] = useState<string>(TERMS[0]),
    [scope, setScope] = useState<"All" | "Single">("All"),
    [key, setKey] = useState(0);
  const students = useClassStudents(pick.cls, pick.sec);
  const subjects = useSubjects(pick.cls);
  const tasks = useClassTasks(pick.cls, pick.sec, pick.ready).filter((t) => t.term === term);
  const { rows, reload } = useClassDiary(pick.cls, pick.sec);
  const entries = rows.slice().sort((a, b) => b.date.localeCompare(a.date));
  const title = (id: string) => tasks.find((t) => t.id === id)?.title;
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    if (scope === "Single" && !d.studentId) return void toast.error("Choose the student");
    const res = await sendDiaryEntry({
      date: d.date,
      term: term as Term,
      className: pick.cls,
      section: pick.sec,
      studentId: scope === "Single" ? (d.studentId ?? "") : "",
      subject: d.subject,
      homeworkId: d.homeworkId ?? "",
      classworkId: d.classworkId ?? "",
      note: d.note,
    });
    if (!res.ok) return void toast.error(res.message);
    const n = d.date ? autoComplete(d.date, { diaryWritten: true }) : 0;
    toast.success(`Diary entry added — guardians can see it${n ? " · My Day task done" : ""}`);
    setKey((k) => k + 1);
    reload();
  };
  return (
    <AcademicsPage
      title="Diary"
      subtitle="Daily note to guardians: what was done and what to do at home."
    >
      <Card>
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-3">
            <FilterSelect
              value={term}
              onChange={setTerm}
              options={TERMS}
              placeholder="Select term"
            />
          </div>
          {pick.ui}
        </div>
      </Card>
      {!pick.ready ? (
        <PickFirst />
      ) : (
        <div className="grid gap-5 lg:grid-cols-5">
          <Card title="Add diary entry" className="lg:col-span-2">
            <form key={key} onSubmit={save} noValidate className="space-y-4">
              <div
                className="flex gap-1 rounded-2xl bg-muted p-1"
                role="radiogroup"
                aria-label="Who is it for"
              >
                {(["All", "Single"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={scope === s}
                    onClick={() => setScope(s)}
                    className={`h-10 flex-1 rounded-xl text-sm font-semibold ${scope === s ? "bg-card text-primary shadow-soft" : "text-muted-foreground"}`}
                  >
                    {s === "All" ? "Whole class" : "One student"}
                  </button>
                ))}
              </div>
              {scope === "Single" && (
                <SelectField
                  label="Student"
                  name="studentId"
                  required
                  options={students.map((s) => ({
                    value: s.id,
                    label: `${fullName(s)} (${s.id})`,
                  }))}
                />
              )}
              <Field label="Date" name="date" type="date" required defaultValue={today()} />
              <SelectField label="Subject" name="subject" required options={subjects} />
              <SelectField
                label="Homework"
                name="homeworkId"
                options={tasks
                  .filter((t) => t.kind === "Home Work")
                  .map((t) => ({ value: t.id, label: `${t.subject}: ${t.title}` }))}
                placeholder="None"
              />
              <SelectField
                label="Classwork"
                name="classworkId"
                options={tasks
                  .filter((t) => t.kind === "Class Work")
                  .map((t) => ({ value: t.id, label: `${t.subject}: ${t.title}` }))}
                placeholder="None"
              />
              <TextArea label="Note" name="note" required />
              <ConfirmBox />
              <SubmitBtn>Add</SubmitBtn>
            </form>
          </Card>
          <div className="space-y-3 lg:col-span-3">
            {!entries.length && (
              <p className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">
                No diary entries yet.
              </p>
            )}
            {entries.map((d) => (
              <article
                key={d.id}
                className="relative rounded-3xl border bg-card p-5 pl-7 shadow-soft"
              >
                <span className="absolute top-5 bottom-5 left-3 w-1 rounded-full bg-brand" />
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <BookOpenText className="size-4 text-brand" />
                  {fmtDate(d.date)}
                  <Pill tone="brand">{d.subject}</Pill>
                  <Pill>{d.studentId ? d.studentId : "Whole class"}</Pill>
                </div>
                <p className="text-sm">{d.note}</p>
                {(d.homeworkId || d.classworkId) && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {d.homeworkId && `Homework: ${title(d.homeworkId) ?? "—"}`}{" "}
                    {d.classworkId && `· Classwork: ${title(d.classworkId) ?? "—"}`}
                  </p>
                )}
                <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                  <span>By {d.by}</span>
                  <GhostBtn
                    tone="danger"
                    onClick={async () => {
                      const res = await removeDiaryEntry(d.id);
                      if (!res.ok) return void toast.error(res.message);
                      reload();
                    }}
                  >
                    Remove
                  </GhostBtn>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </AcademicsPage>
  );
}
