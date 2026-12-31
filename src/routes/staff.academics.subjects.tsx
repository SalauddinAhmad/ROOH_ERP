import { createFileRoute } from "@tanstack/react-router";
import { refreshStaffExams } from "@/lib/exam-snapshot-client";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card, Pill } from "@/components/app/ui";
import { AcademicsPage } from "@/components/app/academics-ui";
import {
  ConfirmBox,
  DataTable,
  Field,
  FilterSelect,
  GhostBtn,
  SelectField,
  SubmitBtn,
  confirmSchema,
  parseForm,
  v,
} from "@/components/app/forms";
import { CLASSES, CURRENT_SESSION } from "@/lib/student-store";
import { academics, useAcademics } from "@/lib/academic-store";
import { blockedByServerUse } from "@/lib/academic-usage-client";
import { subjectHasMarks } from "@/lib/exam-store";

export const Route = createFileRoute("/staff/academics/subjects")({
  loader: () => refreshStaffExams(),
  head: () => ({
    meta: [{ title: "Class & Subject — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: SubjectsPage,
});
const schema = z.object({
  className: v.oneOf(CLASSES),
  name: v.req(60),
  examEligible: z.enum(["yes", "no"]),
  confirm: confirmSchema,
});

function SubjectsPage() {
  const all = useAcademics((s) => s.subjects);
  const [cls, setCls] = useState(""),
    [key, setKey] = useState(0),
    [editId, setEditId] = useState("");
  const editing = all.find((r) => r.id === editId);
  const rows = all.filter((r) => r.session === CURRENT_SESSION && (!cls || r.className === cls));
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    const body = { className: d.className, name: d.name, examEligible: d.examEligible === "yes" };
    // A class or name change is refused when the server holds class work for the old subject.
    const renamed =
      !!editing && (editing.className !== body.className || editing.name !== body.name.trim());
    const serverBlock =
      editing && renamed
        ? await blockedByServerUse(
            { className: editing.className, subject: editing.name },
            "the class and name cannot change",
          )
        : null;
    const err = editing
      ? academics.editSubject(
          editing.id,
          body,
          subjectHasMarks(editing.className, editing.name),
          serverBlock,
        )
      : academics.addSubject({ ...body, session: CURRENT_SESSION });
    if (err) return void toast.error(err);
    toast.success(editing ? "Subject updated" : "Subject added — waiting for approval");
    setEditId("");
    setKey((k) => k + 1);
  };
  return (
    <AcademicsPage
      title="Class & Subject"
      subtitle="Subjects of every class and whether they count in exams."
    >
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title={editing ? "Edit subject" : "Add subject"}>
          <form key={`${key}-${editId}`} onSubmit={add} noValidate className="space-y-4">
            <SelectField
              label="Class"
              name="className"
              required
              options={CLASSES}
              defaultValue={editing?.className ?? cls}
            />
            <Field
              label="Subject"
              name="name"
              required
              placeholder="e.g. Science"
              defaultValue={editing?.name}
            />
            <SelectField
              label="Exam eligibility"
              name="examEligible"
              required
              options={[
                { value: "yes", label: "Counts in exam" },
                { value: "no", label: "Not in exam" },
              ]}
              defaultValue={editing ? (editing.examEligible ? "yes" : "no") : "yes"}
            />
            <ConfirmBox />
            <div className="flex gap-2">
              <SubmitBtn>{editing ? "Save changes" : "Add Subject"}</SubmitBtn>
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
        <Card
          title={`Subjects (${rows.length})`}
          className="lg:col-span-2"
          action={
            <FilterSelect
              value={cls}
              onChange={setCls}
              options={CLASSES}
              placeholder="All classes"
            />
          }
        >
          <DataTable
            rowKey={(r) => r.id}
            rows={rows}
            cols={[
              { label: "Class", cell: (r) => r.className },
              {
                label: "Subject",
                cell: (r) => <b className="text-primary">{r.name}</b>,
                primary: true,
              },
              {
                label: "Exam Eligibility",
                cell: (r) => (
                  <button
                    type="button"
                    onClick={() => academics.updateSubject(r.id, { examEligible: !r.examEligible })}
                    title="Tap to change"
                  >
                    <Pill tone={r.examEligible ? "success" : "neutral"}>
                      {r.examEligible ? "Yes" : "No"}
                    </Pill>
                  </button>
                ),
              },
              {
                label: "Status",
                cell: (r) => (
                  <Pill tone={r.approved ? "success" : "brand"}>
                    {r.approved ? "Approved" : "Pending"}
                  </Pill>
                ),
              },
              {
                label: "Action",
                cell: (r) => (
                  <div className="flex gap-1">
                    {!r.approved && (
                      <GhostBtn
                        tone="success"
                        onClick={() => academics.updateSubject(r.id, { approved: true })}
                      >
                        Approve
                      </GhostBtn>
                    )}
                    <GhostBtn
                      onClick={() => {
                        setEditId(r.id);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      Edit
                    </GhostBtn>
                    <GhostBtn
                      tone="danger"
                      onClick={async () => {
                        if (!confirm(`Delete ${r.name} (${r.className})?`)) return;
                        const serverBlock = await blockedByServerUse(
                          { className: r.className, subject: r.name },
                          "cannot delete",
                        );
                        const err = academics.removeSubject(
                          r.id,
                          subjectHasMarks(r.className, r.name),
                          serverBlock,
                        );
                        if (err) toast.error(err);
                        else {
                          toast.success("Subject deleted");
                          if (editId === r.id) setEditId("");
                        }
                      }}
                    >
                      Delete
                    </GhostBtn>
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
