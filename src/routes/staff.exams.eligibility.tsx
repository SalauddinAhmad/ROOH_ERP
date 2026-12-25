import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Card, Pill } from "@/components/app/ui";
import { ExamsPage, useTermClass } from "@/components/app/exams-ui";
import { PickFirst, useClassStudents } from "@/components/app/academics-ui";
import { DataTable, GhostBtn, SearchBar, matches } from "@/components/app/forms";
import { StudentIdLink } from "@/components/app/StudentId";
import { useEmployeeCtx } from "@/components/app/context";
import { fullName } from "@/lib/student-store";
import { studentDues, useFees } from "@/lib/fee-store";
import { exams, rKey, useExams } from "@/lib/exam-store";
import { taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/exams/eligibility")({
  head: () => ({
    meta: [{ title: "Exam Eligibility — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: Eligibility,
});

function Eligibility() {
  const me = useEmployeeCtx();
  const f = useTermClass();
  const [q, setQ] = useState("");
  const students = useClassStudents(f.cls, f.sec).filter((s) => matches(q, s.id, fullName(s)));
  const fees = useFees((s) => s);
  const el = useExams((s) => s.eligibility);
  const clear = students.filter((s) => studentDues(s.id, fees).due === 0).map((s) => s.id);
  const decide = (ids: string[], status: "Approved" | "Rejected") => {
    if (!ids.length) return void toast.error("Nobody to update");
    exams.setEligibility(f.term, ids, status, me.name);
    toast.success(`${ids.length} updated`);
  };
  return (
    <ExamsPage
      title="Exam Eligibility"
      subtitle="Approve who can sit the exam. Fee dues are shown to help decide; a temporary pass can override."
    >
      {f.ui}
      {!f.ready ? (
        <PickFirst />
      ) : (
        <Card
          title={`${f.term} · ${f.cls} - ${f.sec}`}
          action={
            <button
              type="button"
              onClick={() => decide(clear, "Approved")}
              className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-brand-foreground"
            >
              Approve all with no dues ({clear.length})
            </button>
          }
        >
          <div className="mb-4">
            <SearchBar value={q} onChange={setQ} placeholder="Search student…" />
          </div>
          <DataTable
            rowKey={(s) => s.id}
            rows={students}
            empty="No active students"
            cols={[
              { label: "Student ID", cell: (s) => <StudentIdLink id={s.id} /> },
              { label: "Name", cell: (s) => fullName(s), primary: true },
              {
                label: "Fee due",
                cell: (s) => {
                  const d = studentDues(s.id, fees).due;
                  return <Pill tone={d ? "danger" : "success"}>{d ? taka(d) : "Clear"}</Pill>;
                },
              },
              {
                label: "Status",
                cell: (s) => {
                  const e = el[rKey(f.term, s.id)];
                  return (
                    <Pill
                      tone={
                        e?.status === "Approved"
                          ? "success"
                          : e?.status === "Rejected"
                            ? "danger"
                            : "neutral"
                      }
                    >
                      {e?.status ?? "Not decided"}
                    </Pill>
                  );
                },
              },
              {
                label: "Action",
                cell: (s) => (
                  <div className="flex gap-1">
                    <GhostBtn tone="success" onClick={() => decide([s.id], "Approved")}>
                      Approve
                    </GhostBtn>
                    <GhostBtn tone="danger" onClick={() => decide([s.id], "Rejected")}>
                      Reject
                    </GhostBtn>
                  </div>
                ),
              },
            ]}
          />
        </Card>
      )}
    </ExamsPage>
  );
}
