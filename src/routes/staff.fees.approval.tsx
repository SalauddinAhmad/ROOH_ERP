import { StudentIdLink } from "@/components/app/StudentId";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Card, Pill } from "@/components/app/ui";
import { FeesPage, Receipt, approvalTone } from "@/components/app/fees-ui";
import { DataTable, FilterSelect, GhostBtn } from "@/components/app/forms";
import { fullName, useStudents } from "@/lib/student-store";
import { fees, studentDues, useFees, type Payment } from "@/lib/fee-store";
import { fmtDate, taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/fees/approval")({
  head: () => ({ meta: [{ title: "Fees Approval — ROOH ERP" }, { name: "robots", content: "noindex" }] }),
  component: ApprovalPage,
});

function ApprovalPage() {
  const st = useFees((s) => s);
  const studs = useStudents((s) => s.students);
  const [status, setStatus] = useState("Pending");
  const [view, setView] = useState<Payment | null>(null);
  if (view) return <FeesPage title="Receipt"><Receipt p={st.payments.find((p) => p.id === view.id) ?? view} onBack={() => setView(null)} /></FeesPage>;
  const rows = st.payments.filter((p) => !status || p.status === status);
  const pending = st.payments.filter((p) => p.status === "Pending");
  const approveAll = () => { pending.forEach((p) => fees.decidePayment(p.id, "Approved")); toast.success(`${pending.length} payments approved`); };
  const stu = (id: string) => studs.find((x) => x.id === id);
  return (
    <FeesPage title="Fees Approval" subtitle="Check each collection against the cash or bank record, then approve." action={<button onClick={approveAll} disabled={!pending.length} className="h-11 rounded-xl bg-brand px-5 text-sm font-semibold text-brand-foreground disabled:opacity-50">Approve Fees ({pending.length})</button>}>
      <Card title={`${rows.length} payments`}>
        <div className="mb-3"><FilterSelect value={status} onChange={setStatus} options={["Pending", "Approved", "Rejected"]} placeholder="Any status" /></div>
        <DataTable rowKey={(r) => r.id} rows={rows} empty="No payments waiting" cols={[
          { label: "Student ID", cell: (r) => <StudentIdLink id={r.studentId} /> },
          { label: "Student Name", cell: (r) => { const s = stu(r.studentId); return s ? fullName(s) : "—"; }, primary: true },
          { label: "Total Payable", cell: (r) => taka(r.total + studentDues(r.studentId, st).due) },
          { label: "Paid", cell: (r) => <b>{taka(r.total)}</b> },
          { label: "Mode", cell: (r) => r.reference ? `${r.mode} · ${r.reference}` : r.mode },
          { label: "Payment Date", cell: (r) => fmtDate(r.date) },
          { label: "Collected By", cell: (r) => r.collectedBy },
          { label: "Status", cell: (r) => <Pill tone={approvalTone(r.status)}>{r.status}</Pill> },
          { label: "Action", cell: (r) => <div className="flex gap-2"><GhostBtn onClick={() => setView(r)}>Receipt</GhostBtn>{r.status === "Pending" && <><GhostBtn tone="success" onClick={() => fees.decidePayment(r.id, "Approved")}>Approve</GhostBtn><GhostBtn tone="danger" onClick={() => fees.decidePayment(r.id, "Rejected")}>Reject</GhostBtn></>}</div> },
        ]} />
      </Card>
    </FeesPage>
  );
}
