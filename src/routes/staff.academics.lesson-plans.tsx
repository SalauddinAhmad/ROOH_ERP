import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card, Pill } from "@/components/app/ui";
import { AcademicsPage, useSubjects } from "@/components/app/academics-ui";
import {
  ConfirmBox,
  DataTable,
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
import { CLASSES } from "@/lib/student-store";
import { TERMS, WEEKS, type Term } from "@/lib/academic-store";
import {
  decideLessonPlan,
  removeLessonPlan,
  sendLessonPlan,
  useLessonPlans,
} from "@/lib/academic-class-work-client";
import { fmtDate } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/academics/lesson-plans")({
  head: () => ({
    meta: [{ title: "Lesson Plan — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: LessonPlanPage,
});
const schema = z.object({
  week: v.oneOf(WEEKS),
  subject: v.req(60),
  chapter: v.req(120),
  topic: v.req(120),
  lesson: z.string().trim().min(1, "is required").max(1500),
  duration: v.req(30),
  confirm: confirmSchema,
});
const tone = { Pending: "brand", Approved: "success", Returned: "danger" } as const;

function LessonPlanPage() {
  const { rows: all, reload } = useLessonPlans();
  const decide = async (id: string, status: "Approved" | "Returned") => {
    const res = await decideLessonPlan(id, status);
    if (!res.ok) return void toast.error(res.message);
    toast.success(`Lesson plan ${status.toLowerCase()}`);
    reload();
  };
  const [term, setTerm] = useState<string>(TERMS[0]),
    [cls, setCls] = useState(""),
    [subj, setSubj] = useState(""),
    [week, setWeek] = useState(""),
    [key, setKey] = useState(0),
    [editId, setEditId] = useState("");
  const editing = all.find((l) => l.id === editId);
  const subjects = useSubjects(cls);
  const rows = all
    .filter(
      (l) =>
        l.term === term &&
        (!cls || l.className === cls) &&
        (!subj || l.subject === subj) &&
        (!week || l.week === week),
    )
    .sort((a, b) => a.week.localeCompare(b.week));
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!cls) return void toast.error("Choose a class first");
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    const res = await sendLessonPlan({
      ...d,
      term: (editing?.term ?? term) as Term,
      className: cls,
      ...(editing ? { id: editing.id } : {}),
    });
    if (!res.ok) return void toast.error(res.message);
    toast.success(
      editing
        ? "Lesson plan updated — sent again for approval"
        : "Lesson plan submitted for approval",
    );
    setEditId("");
    setKey((k) => k + 1);
    reload();
  };
  return (
    <AcademicsPage
      title="Lesson Plan"
      subtitle="Weekly plan per subject; the department head approves or returns it."
    >
      <Card>
        <div className="grid gap-2 sm:grid-cols-4">
          <FilterSelect value={term} onChange={setTerm} options={TERMS} placeholder="Select term" />
          <FilterSelect
            value={cls}
            onChange={(c) => {
              setCls(c);
              setSubj("");
            }}
            options={CLASSES}
            placeholder="Select class"
          />
          <FilterSelect
            value={subj}
            onChange={setSubj}
            options={subjects}
            placeholder="All subjects"
          />
          <FilterSelect value={week} onChange={setWeek} options={WEEKS} placeholder="All weeks" />
        </div>
      </Card>
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title={editing ? "Edit lesson plan" : "Make lesson plan"}>
          <form key={`${key}-${cls}-${editId}`} onSubmit={save} noValidate className="space-y-4">
            <SelectField
              label="Week"
              name="week"
              required
              options={WEEKS}
              defaultValue={editing?.week ?? week}
            />
            <SelectField
              label="Subject"
              name="subject"
              required
              options={subjects}
              defaultValue={editing?.subject ?? subj}
              placeholder={cls ? "Select" : "Choose class above"}
            />
            <Field label="Chapter" name="chapter" required defaultValue={editing?.chapter} />
            <Field label="Topic" name="topic" required defaultValue={editing?.topic} />
            <TextArea
              label="Lesson (objectives & activities)"
              name="lesson"
              required
              defaultValue={editing?.lesson}
            />
            <Field
              label="Duration"
              name="duration"
              required
              placeholder="e.g. 3 periods"
              defaultValue={editing?.duration}
            />
            <ConfirmBox />
            <div className="flex gap-2">
              <SubmitBtn>{editing ? "Save & resubmit" : "Submit plan"}</SubmitBtn>
              {editing && (
                <GhostBtn
                  onClick={() => {
                    setEditId("");
                    setKey((k) => k + 1);
                  }}
                >
                  Cancel
                </GhostBtn>
              )}
            </div>
          </form>
        </Card>
        <Card title={`Plans (${rows.length})`} className="lg:col-span-2">
          <DataTable
            rowKey={(r) => r.id}
            rows={rows}
            empty="No lesson plans for this filter"
            cols={[
              { label: "Week", cell: (r) => r.week },
              {
                label: "Chapter / Topic",
                cell: (r) => (
                  <span>
                    <b className="text-primary">{r.chapter}</b>
                    <span className="block text-xs text-muted-foreground">
                      {r.className} · {r.subject} · {r.topic}
                    </span>
                  </span>
                ),
                primary: true,
              },
              {
                label: "Lesson",
                cell: (r) => <span className="line-clamp-2 max-w-xs text-xs">{r.lesson}</span>,
              },
              { label: "Duration", cell: (r) => r.duration },
              { label: "Submitted", cell: (r) => `${fmtDate(r.submittedOn)} · ${r.by}` },
              { label: "Status", cell: (r) => <Pill tone={tone[r.status]}>{r.status}</Pill> },
              {
                label: "Action",
                cell: (r) => (
                  <div className="flex gap-1">
                    {r.status === "Pending" && (
                      <GhostBtn tone="success" onClick={() => void decide(r.id, "Approved")}>
                        Approve
                      </GhostBtn>
                    )}
                    {r.status === "Pending" && (
                      <GhostBtn onClick={() => void decide(r.id, "Returned")}>Return</GhostBtn>
                    )}
                    {r.status !== "Approved" && (
                      <GhostBtn
                        onClick={() => {
                          setCls(r.className);
                          setEditId(r.id);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                      >
                        Edit
                      </GhostBtn>
                    )}
                    {r.status !== "Approved" && (
                      <GhostBtn
                        tone="danger"
                        onClick={async () => {
                          if (!confirm(`Remove lesson plan "${r.chapter}"?`)) return;
                          const res = await removeLessonPlan(r.id);
                          if (!res.ok) return void toast.error(res.message);
                          if (editId === r.id) setEditId("");
                          toast.success("Lesson plan removed");
                          reload();
                        }}
                      >
                        Remove
                      </GhostBtn>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </Card>
      </div>
    </AcademicsPage>
  );
}
