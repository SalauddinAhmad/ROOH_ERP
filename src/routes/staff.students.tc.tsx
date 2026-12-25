import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useEmployeeCtx } from "@/components/app/context";
import { z } from "zod";
import { Brand } from "@/components/app/Brand";
import { Card, Pill } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import {
  ConfirmBox,
  DataTable,
  FilterSelect,
  GhostBtn,
  PrintBtn,
  SubmitBtn,
  TextArea,
  confirmSchema,
  parseForm,
  v,
} from "@/components/app/forms";
import { StudentSelect } from "@/components/app/StudentForm";
import {
  CLASSES,
  SECTIONS_LIST,
  fullName,
  statusTone,
  students,
  useStudents,
  type TcRequest,
} from "@/lib/student-store";
import { fmtDate } from "@/lib/portal-data";
import { printPad } from "@/lib/print-pad";

export const Route = createFileRoute("/staff/students/tc")({
  head: () => ({
    meta: [{ title: "TC Application — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: TcPage,
});
const schema = z.object({ studentId: v.req(30), reason: v.req(1000), confirm: confirmSchema });

function TcPage() {
  const me = useEmployeeCtx();
  const reqs = useStudents((s) => s.tcRequests);
  const all = useStudents((s) => s.students);
  const [cls, setCls] = useState(""),
    [sec, setSec] = useState("");
  const [key, setKey] = useState(0);
  const [print, setPrint] = useState<TcRequest | null>(null);
  const stu = (id: string) => all.find((x) => x.id === id);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = parseForm(schema, e.currentTarget);
    if (!d) return;
    const err = students.requestTc({ studentId: d.studentId, reason: d.reason });
    if (err) return void toast.error(err);
    toast.success("TC requested");
    setKey((k) => k + 1);
  };

  const decide = (id: string, status: "Approved" | "Rejected") => {
    const error = students.decideTc(id, status, me.id);
    if (error) toast.error(error);
    else toast.success(`TC request ${status.toLowerCase()}`);
  };

  if (print) {
    const s = stu(print.studentId);
    const issuedOn = print.issuedOn ?? print.requestedOn;
    return (
      <StudentsPage
        title="Transfer Certificate"
        action={
          <div className="flex gap-2 print:hidden">
            <GhostBtn onClick={() => setPrint(null)}>Back</GhostBtn>
            <GhostBtn
              onClick={() => {
                const g = s?.gender === "Female";
                printPad({
                  title: "Transfer Certificate",
                  subtitle: `No. ${print.certNo} · ${fmtDate(issuedOn)}`,
                  tables: [
                    [
                      ["Student", s ? fullName(s) : print.studentId],
                      ["Student ID", print.studentId],
                      ["Father", s?.fatherName ?? "—"],
                      ["Class", s ? `${s.className}-${s.section}` : "—"],
                      ["Reason for leaving", print.reason],
                    ],
                    [
                      ["Certificate"],
                      [
                        `This is to certify that ${s ? fullName(s) : print.studentId} (ID ${print.studentId}), ${g ? "daughter" : "son"} of ${s?.fatherName ?? "—"}, was a student of ${s ? `${s.className}-${s.section}` : "—"}. ${g ? "She" : "He"} is leaving the school for the following reason: ${print.reason}. We wish ${g ? "her" : "him"} every success.`,
                      ],
                    ],
                  ],
                  signatures: ["Class Teacher", "Principal"],
                });
              }}
            >
              Print on school pad
            </GhostBtn>
            <PrintBtn />
          </div>
        }
      >
        <div className="mx-auto max-w-2xl rounded-2xl border-4 border-double border-primary bg-card p-10 text-center">
          <Brand className="mx-auto h-12" />
          <h2 className="mt-6 text-2xl font-bold tracking-wide text-primary uppercase">
            Transfer Certificate
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            No. {print.certNo} · {fmtDate(issuedOn)}
          </p>
          <p className="mt-8 leading-relaxed">
            This is to certify that <b>{s ? fullName(s) : print.studentId}</b> (ID {print.studentId}
            ), {s?.gender === "Female" ? "daughter" : "son"} of <b>{s?.fatherName}</b>, was a
            student of{" "}
            <b>
              {s?.className}-{s?.section}
            </b>
            . {s?.gender === "Female" ? "She" : "He"} is leaving the school for the following
            reason: {print.reason}. We wish {s?.gender === "Female" ? "her" : "him"} every success.
          </p>
          <div className="mt-16 flex justify-between text-sm">
            <span className="border-t px-6 pt-1">Class Teacher</span>
            <span className="border-t px-6 pt-1">Principal</span>
          </div>
        </div>
      </StudentsPage>
    );
  }

  const rows = reqs.filter((r) => {
    const s = stu(r.studentId);
    return (!cls || s?.className === cls) && (!sec || s?.section === sec);
  });
  return (
    <StudentsPage
      title="TC Application"
      subtitle="Request a transfer certificate; once approved it can be printed."
    >
      <Card title="New request">
        <form key={key} onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid gap-4 md:grid-cols-2">
            <StudentSelect alumni />
            <TextArea label="Reason" name="reason" required />
          </div>
          <ConfirmBox />
          <SubmitBtn>Submit</SubmitBtn>
        </form>
      </Card>
      <Card title="Requests">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row">
          <FilterSelect value={cls} onChange={setCls} options={CLASSES} placeholder="All classes" />
          <FilterSelect
            value={sec}
            onChange={setSec}
            options={SECTIONS_LIST}
            placeholder="All sections"
          />
        </div>
        <DataTable
          rowKey={(r) => r.id}
          rows={rows}
          empty="No TC requests"
          cols={[
            {
              label: "Student",
              cell: (r) => {
                const s = stu(r.studentId);
                return s ? `${fullName(s)} (${r.studentId})` : r.studentId;
              },
              primary: true,
            },
            {
              label: "Class",
              cell: (r) => {
                const s = stu(r.studentId);
                return s ? `${s.className}-${s.section}` : "—";
              },
            },
            { label: "Requested", cell: (r) => fmtDate(r.requestedOn) },
            { label: "Status", cell: (r) => <Pill tone={statusTone(r.status)}>{r.status}</Pill> },
            {
              label: "Action",
              cell: (r) =>
                r.status === "Pending" ? (
                  <div className="flex gap-2">
                    <GhostBtn tone="success" onClick={() => decide(r.id, "Approved")}>
                      Approve
                    </GhostBtn>
                    <GhostBtn tone="danger" onClick={() => decide(r.id, "Rejected")}>
                      Reject
                    </GhostBtn>
                  </div>
                ) : r.status === "Approved" ? (
                  <GhostBtn onClick={() => setPrint(r)}>Print TC</GhostBtn>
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
