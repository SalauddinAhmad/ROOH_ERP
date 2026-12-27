import { StudentIdLink } from "@/components/app/StudentId";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useEmployeeCtx } from "@/components/app/context";
import { z } from "zod";
import { Card, Pill } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import {
  ConfirmBox,
  DataTable,
  Field,
  FormGrid,
  GhostBtn,
  SubmitBtn,
  TextArea,
  confirmSchema,
  parseForm,
  v,
} from "@/components/app/forms";
import { StudentSelect } from "@/components/app/StudentForm";
import { fullName, statusTone, students, useStudents } from "@/lib/student-store";
import { fmtDate } from "@/lib/portal-data";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/students/exit")({
  head: () => ({
    meta: [{ title: "Student Exit — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: ExitPage,
});
const schema = z.object({
  studentId: v.req(30),
  exitDate: v.date(),
  reason: v.req(1000),
  feedback: v.opt(1000),
  confirm: confirmSchema,
});

function ExitPage() {
  const me = useEmployeeCtx();
  const exits = useStudents((s) => s.exits);
  const all = useStudents((s) => s.students);
  const [key, setKey] = useState(0);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    const { confirm: _c, ...rest } = d;
    const err = students.requestExit(rest);
    if (err) return void toast.error(err);
    toast.success("Exit request added — approve it to move the student to Alumni");
    setKey((k) => k + 1);
  };
  return (
    <StudentsPage
      title="Student Exit"
      subtitle="Record a student leaving the school. Approved exits move to Alumni."
    >
      <Card title="New exit">
        <form key={key} onSubmit={submit} className="space-y-4" noValidate>
          <FormGrid>
            <StudentSelect />
            <Field label="Exit Date" name="exitDate" type="date" required defaultValue={today()} />
          </FormGrid>
          <div className="grid gap-4 md:grid-cols-2">
            <TextArea label="Reason For TC" name="reason" required />
            <TextArea label="Experience Feedback" name="feedback" />
          </div>
          <ConfirmBox />
          <SubmitBtn>Add</SubmitBtn>
        </form>
      </Card>
      <Card title="Exits">
        <DataTable
          rowKey={(r) => r.id}
          rows={exits}
          cols={[
            { label: "Student ID", cell: (r) => <StudentIdLink id={r.studentId} /> },
            {
              label: "Student Name",
              cell: (r) => {
                const s = all.find((x) => x.id === r.studentId);
                return s ? fullName(s) : "—";
              },
              primary: true,
            },
            {
              label: "Class",
              cell: (r) => {
                const s = all.find((x) => x.id === r.studentId);
                return s ? `${s.className}-${s.section}` : "—";
              },
            },
            { label: "Exit Date", cell: (r) => fmtDate(r.exitDate) },
            {
              label: "Reason",
              cell: (r) => <span className="line-clamp-1 max-w-48">{r.reason}</span>,
            },
            { label: "Status", cell: (r) => <Pill tone={statusTone(r.status)}>{r.status}</Pill> },
            {
              label: "Action",
              cell: (r) =>
                r.status === "Pending" ? (
                  <div className="flex gap-2">
                    <GhostBtn
                      tone="success"
                      onClick={() => {
                        const error = students.decideExit(r.id, "Approved", me.id);
                        if (error) toast.error(error);
                        else toast.success("Moved to Alumni");
                      }}
                    >
                      Approve
                    </GhostBtn>
                    <GhostBtn
                      tone="danger"
                      onClick={() => {
                        const error = students.decideExit(r.id, "Rejected", me.id);
                        if (error) toast.error(error);
                        else toast("Exit request rejected");
                      }}
                    >
                      Reject
                    </GhostBtn>
                  </div>
                ) : (
                  "—"
                ),
            },
          ]}
        />
      </Card>
    </StudentsPage>
  );
}
