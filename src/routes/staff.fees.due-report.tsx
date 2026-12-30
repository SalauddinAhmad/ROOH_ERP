import { StudentIdLink } from "@/components/app/StudentId";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, MessageSquare, Users } from "lucide-react";
import { Card, StatCard } from "@/components/app/ui";
import { FeesPage } from "@/components/app/fees-ui";
import { DataTable, FilterSelect, PrintBtn, inputCls } from "@/components/app/forms";
import { CLASSES, SECTIONS_LIST, fullName, useStudents } from "@/lib/student-store";
import { balanceOf, monthLabel, useFees } from "@/lib/fee-store";
import { getSmsStatusFn, sendDueRemindersFn } from "@/lib/sms-otp.functions";
import { fmtDate, taka } from "@/lib/portal-data";
import { today } from "@/lib/dates";

export const Route = createFileRoute("/staff/fees/due-report")({
  head: () => ({
    meta: [{ title: "Fees Due Report — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: DueReportPage,
});

function DueReportPage() {
  const st = useFees((s) => s);
  const studs = useStudents((s) => s.students.filter((x) => x.status === "Active"));
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [cls, setCls] = useState(""),
    [sec, setSec] = useState("");
  const rows = studs
    .filter((s) => (!cls || s.className === cls) && (!sec || s.section === sec))
    .map((s) => {
      const open = st.invoices
        .filter((i) => i.studentId === s.id && (!from || i.month >= from) && (!to || i.month <= to))
        .map((i) => ({ i, due: balanceOf(i, st).due }))
        .filter((x) => x.due > 0);
      const last = st.payments
        .filter((p) => p.studentId === s.id && p.status !== "Rejected")
        .sort((a, b) => b.date.localeCompare(a.date))[0];
      return {
        s,
        open,
        due: open.reduce((a, x) => a + x.due, 0),
        months: [...new Set(open.map((x) => x.i.month))].sort(),
        last,
      };
    })
    .filter((r) => r.due > 0)
    .sort((a, b) => b.due - a.due);
  const total = rows.reduce((a, r) => a + r.due, 0);
  const [sending, setSending] = useState(false);
  const notify = async () => {
    if (sending) return;
    const status = await getSmsStatusFn().catch(() => null);
    if (!status || status.provider === "Not connected")
      return void toast.warning(
        "SMS service not connected yet. Choose a gateway in Guardian login code (SMS) on this page.",
      );
    if (
      !window.confirm(
        `Send one due reminder SMS to ${rows.length} guardian(s) now? Amounts are worked out on the server.`,
      )
    )
      return;
    setSending(true);
    try {
      const r = await sendDueRemindersFn({
        data: { studentIds: rows.map((x) => x.s.id), template: st.settings.dueTemplate },
      });
      if (!r.ok) return void toast.error(r.message);
      toast.success(
        `Sent ${r.sent}. Failed ${r.failed}. No guardian phone ${r.noPhone}. Nothing due ${r.noDue}.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send. Please try again.");
    } finally {
      setSending(false);
    }
  };
  return (
    <FeesPage
      title="Fees Due Report"
      subtitle="Who still owes money, for which months."
      action={
        <div className="flex gap-2">
          <button
            onClick={notify}
            disabled={!rows.length || sending}
            className="flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold text-primary disabled:opacity-50 print:hidden"
          >
            <MessageSquare className="size-4" />
            Send SMS
          </button>
          <PrintBtn />
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={AlertTriangle} label="Total due" value={taka(total)} tone="danger" />
        <StatCard icon={Users} label="Students with dues" value={String(rows.length)} />
        <StatCard
          icon={AlertTriangle}
          label="Overdue (past due date)"
          value={String(rows.filter((r) => r.open.some((x) => x.i.dueDate < today())).length)}
          tone="brand"
        />
      </div>
      <Card title={`${rows.length} students`}>
        <div className="mb-3 flex flex-col gap-2 print:hidden sm:flex-row sm:items-center">
          <span className="text-xs font-semibold text-muted-foreground">Start month</span>
          <input
            type="month"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className={`${inputCls} sm:w-44`}
          />
          <span className="text-xs font-semibold text-muted-foreground">End month</span>
          <input
            type="month"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className={`${inputCls} sm:w-44`}
          />
          <FilterSelect value={cls} onChange={setCls} options={CLASSES} placeholder="All classes" />
          <FilterSelect
            value={sec}
            onChange={setSec}
            options={SECTIONS_LIST}
            placeholder="All sections"
          />
        </div>
        <DataTable
          rowKey={(r) => r.s.id}
          rows={rows}
          empty="No dues — every student is paid up"
          cols={[
            { label: "Student ID", cell: (r) => <StudentIdLink id={r.s.id} /> },
            { label: "Student Name", cell: (r) => fullName(r.s), primary: true },
            { label: "Class", cell: (r) => r.s.className },
            { label: "Section", cell: (r) => r.s.section },
            { label: "Fees Months", cell: (r) => r.months.map(monthLabel).join(", ") },
            {
              label: "Fees",
              cell: (r) => [...new Set(r.open.map((x) => x.i.typeName))].join(", "),
            },
            { label: "Last Payment", cell: (r) => (r.last ? taka(r.last.total) : "—") },
            { label: "Last Payment Date", cell: (r) => (r.last ? fmtDate(r.last.date) : "—") },
            { label: "Due amount", cell: (r) => <b className="text-destructive">{taka(r.due)}</b> },
          ]}
        />
      </Card>
    </FeesPage>
  );
}
