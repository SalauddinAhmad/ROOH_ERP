import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card, Pill } from "@/components/app/ui";
import { ExamsPage, useTermClass } from "@/components/app/exams-ui";
import { PickFirst, useClassStudents } from "@/components/app/academics-ui";
import {
  ConfirmBox,
  DataTable,
  Field,
  GhostBtn,
  SelectField,
  SubmitBtn,
  confirmSchema,
  parseForm,
  v,
} from "@/components/app/forms";
import { StudentIdLink } from "@/components/app/StudentId";
import { fullName, useStudents } from "@/lib/student-store";
import { type Term } from "@/lib/academic-store";
import { approvalTone } from "@/components/app/fees-ui";
import { decidePass, fetchPasses, requestPass } from "@/lib/exam-config-client";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/exams/temporary-pass")({
  head: () => ({
    meta: [{ title: "Temporary Pass — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: TempPass,
});

const schema = z.object({
  studentId: v.req(30),
  exam: v.req(80),
  start: v.date(),
  end: v.date(),
  confirm: confirmSchema,
});

type PassView = {
  id: string;
  term: string;
  studentId: string;
  exam: string;
  startDate: string;
  endDate: string;
  status: "Pending" | "Approved" | "Rejected";
};

function TempPass() {
  const f = useTermClass();
  const students = useClassStudents(f.cls, f.sec);
  const all = useStudents((s) => s.students);
  // Passes come from the server, so an approver on another device sees the same decisions.
  const [passes, setPasses] = useState<PassView[] | null>(null);
  const [failed, setFailed] = useState(false);
  const reload = async () => {
    const rows = await fetchPasses();
    setFailed(!rows);
    setPasses(rows ?? []);
  };
  useEffect(() => {
    void reload();
  }, []);
  const decide = async (id: string, status: "Approved" | "Rejected") => {
    const r = await decidePass(id, status);
    if (!r.ok) return void toast.error(r.message);
    toast.success(`Pass ${status.toLowerCase()}`);
    void reload();
  };
  const [key, setKey] = useState(0);
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    if (!students.some((s) => s.id === d.studentId))
      return void toast.error("Pick a student of this class");
    const r = await requestPass({
      term: f.term as Term,
      studentId: d.studentId,
      exam: d.exam,
      start: d.start,
      end: d.end,
    });
    if (!r.ok) return void toast.error(r.message);
    toast.success("Temporary pass created — awaiting approval");
    setKey((k) => k + 1);
    void reload();
  };
  const shown = passes ?? [];
  const st = (id: string) => all.find((s) => s.id === id);
  return (
    <ExamsPage
      title="Temporary Pass"
      subtitle="Let a student sit the exam for a set period (e.g. dues being settled)."
    >
      {f.ui}
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Create pass">
          {!f.ready ? (
            <PickFirst />
          ) : (
            <form key={key} onSubmit={save} noValidate className="space-y-4">
              <SelectField
                label="Student"
                name="studentId"
                required
                options={students.map((s) => ({ value: s.id, label: `${fullName(s)} (${s.id})` }))}
              />
              <Field label="Examination Name" name="exam" required defaultValue={f.term} />
              <Field label="Pass Start" name="start" type="date" required defaultValue={today()} />
              <Field label="Pass End" name="end" type="date" required defaultValue={today()} />
              <ConfirmBox />
              <SubmitBtn>Create</SubmitBtn>
            </form>
          )}
        </Card>
        <Card title={`Passes (${shown.length})`} className="lg:col-span-2">
          <DataTable
            rowKey={(p) => p.id}
            rows={shown}
            empty={failed ? "Could not load from the school server" : "No temporary pass yet"}
            cols={[
              { label: "St. ID", cell: (p) => <StudentIdLink id={p.studentId} /> },
              {
                label: "St. Name",
                cell: (p) => {
                  const s = st(p.studentId);
                  return s ? fullName(s) : "—";
                },
                primary: true,
              },
              { label: "Exam", cell: (p) => `${p.exam} · ${p.term}` },
              {
                label: "Class",
                cell: (p) => {
                  const s = st(p.studentId);
                  return s ? `${s.className} - ${s.section} (${s.session})` : "—";
                },
              },
              {
                label: "Status",
                cell: (p) => <Pill tone={approvalTone(p.status)}>{p.status}</Pill>,
              },
              {
                label: "Action",
                cell: (p) =>
                  p.status === "Pending" ? (
                    <div className="flex gap-1">
                      <GhostBtn tone="success" onClick={() => decide(p.id, "Approved")}>
                        Approve
                      </GhostBtn>
                      <GhostBtn tone="danger" onClick={() => decide(p.id, "Rejected")}>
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
      </div>
    </ExamsPage>
  );
}
