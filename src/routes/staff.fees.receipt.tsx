import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card, Pill } from "@/components/app/ui";
import { FeesPage, Receipt, approvalTone } from "@/components/app/fees-ui";
import { DataTable, GhostBtn, inputCls } from "@/components/app/forms";
import { DateField } from "@/components/app/DateField";
import { fullName, useStudents } from "@/lib/student-store";
import { useFees, type Payment } from "@/lib/fee-store";
import { fmtDate, taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/fees/receipt")({
  head: () => ({
    meta: [{ title: "Payment Receipt — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: ReceiptPage,
});

function ReceiptPage() {
  const payments = useFees((s) => s.payments);
  const studs = useStudents((s) => s.students);
  const [id, setId] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const [view, setView] = useState<Payment | null>(null);
  if (view)
    return (
      <FeesPage title="Payment Receipt">
        <Receipt p={view} onBack={() => setView(null)} />
      </FeesPage>
    );
  const t = id.trim().toLowerCase();
  const rows = payments.filter(
    (p) =>
      (!t || p.studentId.toLowerCase() === t || p.receiptNo.toLowerCase() === t) &&
      (!from || p.date >= from) &&
      (!to || p.date <= to),
  );
  const stu = (sid: string) => studs.find((x) => x.id === sid);
  return (
    <FeesPage
      title="Payment Receipt"
      subtitle="Find a receipt by student ID or receipt number and print it again."
    >
      <Card>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-muted-foreground">
              Student ID or receipt no.
            </span>
            <input
              value={id}
              maxLength={40}
              onChange={(e) => setId(e.target.value)}
              placeholder="RIS-2026-001"
              className={inputCls}
            />
          </label>
          <DateField label="Start Date" value={from} onChange={setFrom} />
          <DateField label="End Date" value={to} min={from} onChange={setTo} />
        </div>
      </Card>
      <Card title={`${rows.length} receipts`}>
        <DataTable
          rowKey={(r) => r.id}
          rows={rows}
          cols={[
            { label: "Receipt", cell: (r) => r.receiptNo, primary: true },
            {
              label: "Student",
              cell: (r) => {
                const s = stu(r.studentId);
                return s ? `${fullName(s)} (${r.studentId})` : r.studentId;
              },
            },
            { label: "Date", cell: (r) => fmtDate(r.date) },
            { label: "Mode", cell: (r) => r.mode },
            { label: "Amount", cell: (r) => <b>{taka(r.total)}</b> },
            { label: "Status", cell: (r) => <Pill tone={approvalTone(r.status)}>{r.status}</Pill> },
            {
              label: "",
              cell: (r) => <GhostBtn onClick={() => setView(r)}>Print Receipt</GhostBtn>,
            },
          ]}
        />
      </Card>
    </FeesPage>
  );
}
