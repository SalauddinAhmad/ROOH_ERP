import { StudentIdLink } from "@/components/app/StudentId";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Card, Pill } from "@/components/app/ui";
import { FeeSyncNotice, FeesPage, Receipt, approvalTone } from "@/components/app/fees-ui";
import { DataTable, FilterSelect, GhostBtn } from "@/components/app/forms";
import { fullName, useStudents } from "@/lib/student-store";
import {
  fees,
  getFeeSync,
  refreshFees,
  studentDues,
  subscribeFeeSync,
  useFees,
  type Payment,
} from "@/lib/fee-store";
import { fmtDate, taka } from "@/lib/portal-data";
import { useEmployeeCtx } from "@/components/app/context";
import { useHR } from "@/lib/hr-store";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/staff/fees/approval")({
  head: () => ({
    meta: [
      { title: "Fees Approval — ROOH ERP" },
      {
        name: "description",
        content: "Review and independently approve ROOH school fee collections.",
      },
      { property: "og:title", content: "Fees Approval — ROOH ERP" },
      {
        property: "og:description",
        content: "Fee collection review and approval for ROOH School.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ApprovalPage,
});

function ApprovalPage() {
  const me = useEmployeeCtx();
  const st = useFees((s) => s);
  const studs = useStudents((s) => s.students);
  const [status, setStatus] = useState("Pending");
  const [view, setView] = useState<Payment | null>(null);
  const sync = useSyncExternalStore(subscribeFeeSync, getFeeSync, getFeeSync);
  // Pending decisions are read from the server each time this page opens.
  useEffect(() => {
    void refreshFees();
  }, []);
  // A second click on the same decision while the first is still with the server is ignored.
  // "*" marks a run of Approve Fees (all eligible), so single decisions wait for it to finish.
  const inFlight = useRef(new Set<string>());
  // The eligibility check below reads the limit, so redraw when the server figure arrives.
  useHR((h) => h.financeLimit);
  if (view)
    return (
      <FeesPage title="Receipt">
        <Receipt
          p={st.payments.find((p) => p.id === view.id) ?? view}
          onBack={() => setView(null)}
        />
      </FeesPage>
    );
  const rows = st.payments.filter((p) => !status || p.status === status);
  const pending = st.payments.filter((p) => p.status === "Pending");
  const eligible = pending.filter((p) => !fees.paymentDecisionCheck(p.id, me?.id ?? ""));
  const decide = async (id: string, next: "Approved" | "Rejected") => {
    if (sync.error) return;
    if (inFlight.current.has(id) || inFlight.current.has("*")) return;
    inFlight.current.add(id);
    try {
      const error = await fees.decidePayment(id, next, me?.id ?? "");
      if (error) toast.error(error);
      else toast.success(`Payment ${next.toLowerCase()}`);
    } finally {
      inFlight.current.delete(id);
    }
  };
  const approveAll = async () => {
    if (sync.error || inFlight.current.size) return;
    if (!confirm(`Approve ${eligible.length} eligible payments?`)) return;
    inFlight.current.add("*");
    let count = 0;
    const errors: string[] = [];
    try {
      for (const p of eligible) {
        const error = await fees.decidePayment(p.id, "Approved", me?.id ?? "");
        if (error) errors.push(error);
        else count++;
      }
    } finally {
      inFlight.current.delete("*");
    }
    if (count) toast.success(`${count} payments approved`);
    if (errors.length) toast.error(`${errors.length} not approved: ${errors[0]}`);
  };
  const stu = (id: string) => studs.find((x) => x.id === id);
  return (
    <FeesPage
      title="Fees Approval"
      subtitle="Check each collection against the cash or bank record, then approve."
      action={
        <Button
          onClick={approveAll}
          disabled={!eligible.length || !!sync.error}
          className="h-11 rounded-xl bg-brand px-5 text-sm font-semibold text-brand-foreground"
        >
          Approve Fees ({eligible.length})
        </Button>
      }
    >
      <FeeSyncNotice />
      <Card title={`${rows.length} payments`}>
        <div className="mb-3">
          <FilterSelect
            value={status}
            onChange={setStatus}
            options={["Pending", "Approved", "Rejected"]}
            placeholder="Any status"
          />
        </div>
        <DataTable
          rowKey={(r) => r.id}
          rows={rows}
          empty="No payments waiting"
          cols={[
            { label: "Student ID", cell: (r) => <StudentIdLink id={r.studentId} /> },
            {
              label: "Student Name",
              cell: (r) => {
                const s = stu(r.studentId);
                return s ? fullName(s) : "—";
              },
              primary: true,
            },
            { label: "Current Due", cell: (r) => taka(studentDues(r.studentId, st).due) },
            { label: "Collected", cell: (r) => <b>{taka(r.total)}</b> },
            { label: "Mode", cell: (r) => (r.reference ? `${r.mode} · ${r.reference}` : r.mode) },
            { label: "Payment Date", cell: (r) => fmtDate(r.date) },
            { label: "Collected By", cell: (r) => r.collectedBy },
            { label: "Status", cell: (r) => <Pill tone={approvalTone(r.status)}>{r.status}</Pill> },
            { label: "Decided By", cell: (r) => r.decidedBy ?? "—" },
            {
              label: "Action",
              cell: (r) => {
                const denied =
                  r.status !== "Pending"
                    ? null
                    : sync.error
                      ? "Not loaded from the server"
                      : fees.paymentDecisionCheck(r.id, me?.id ?? "");
                return (
                  <div className="flex flex-wrap gap-2">
                    <GhostBtn onClick={() => setView(r)}>Receipt</GhostBtn>
                    {r.status === "Pending" &&
                      (denied ? (
                        <span className="max-w-52 text-xs text-muted-foreground">{denied}</span>
                      ) : (
                        <>
                          <GhostBtn tone="success" onClick={() => decide(r.id, "Approved")}>
                            Approve
                          </GhostBtn>
                          <GhostBtn tone="danger" onClick={() => decide(r.id, "Rejected")}>
                            Reject
                          </GhostBtn>
                        </>
                      ))}
                  </div>
                );
              },
            },
          ]}
        />
      </Card>
    </FeesPage>
  );
}
