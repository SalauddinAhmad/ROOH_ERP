import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Download } from "lucide-react";
import { Card, StatCard } from "@/components/app/ui";
import { FeeSyncNotice, FeesPage } from "@/components/app/fees-ui";
import { DataTable, FilterSelect, PrintBtn } from "@/components/app/forms";
import { DateField } from "@/components/app/DateField";
import { Banknote, Landmark, Wallet } from "lucide-react";
import { CLASSES, SECTIONS_LIST, fullName, useStudents } from "@/lib/student-store";
import {
  PAY_MODES,
  getFeeSync,
  monthLabel,
  refreshFees,
  subscribeFeeSync,
  useFees,
} from "@/lib/fee-store";
import { fmtDate, taka } from "@/lib/portal-data";
import { thisMonth, today } from "@/lib/dates";
import { downloadCsv } from "@/lib/download";

export const Route = createFileRoute("/staff/fees/collected")({
  head: () => ({
    meta: [{ title: "Collected Fees — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: CollectedPage,
});
const firstOfMonth = () => `${thisMonth()}-01`;
function CollectedPage() {
  const st = useFees((s) => s);
  const studs = useStudents((s) => s.students);
  const sync = useSyncExternalStore(subscribeFeeSync, getFeeSync, getFeeSync);
  // Approved collections are read from the server each time this page opens, never from the old copy alone.
  useEffect(() => {
    void refreshFees();
  }, []);
  const [from, setFrom] = useState(firstOfMonth()),
    [to, setTo] = useState(today());
  const [cls, setCls] = useState(""),
    [sec, setSec] = useState(""),
    [type, setType] = useState(""),
    [mode, setMode] = useState("");
  const types = [...new Set(st.invoices.map((i) => i.typeName))];
  // One row per collected fee line, only approved payments count as income.
  const rows = st.payments
    .filter(
      (p) =>
        p.status === "Approved" && p.date >= from && p.date <= to && (!mode || p.mode === mode),
    )
    .flatMap((p) =>
      p.lines.map((l) => {
        const inv = st.invoices.find((i) => i.id === l.invoiceId);
        const s = studs.find((x) => x.id === p.studentId);
        return { id: p.id + l.invoiceId, p, l, inv, s };
      }),
    )
    .filter(
      (r) =>
        (!cls || r.s?.className === cls) &&
        (!sec || r.s?.section === sec) &&
        (!type || r.inv?.typeName === type),
    );
  const total = rows.reduce((a, r) => a + r.l.amount, 0);
  const by = (m: string) => rows.filter((r) => r.p.mode === m).reduce((a, r) => a + r.l.amount, 0);

  const csv = () => {
    if (sync.error) return;
    downloadCsv(`collected-fees-${from}-to-${to}.csv`, [
      ["Receipt", "Date", "Student ID", "Student", "Class", "Fee", "Month", "Mode", "Amount"],
      ...rows.map((r) => [
        r.p.receiptNo,
        r.p.date,
        r.p.studentId,
        r.s ? fullName(r.s) : "",
        r.s ? `${r.s.className}-${r.s.section}` : "",
        r.inv?.typeName ?? "",
        r.inv?.month ?? "",
        r.p.mode,
        r.l.amount,
      ]),
    ]);
  };

  return (
    <FeesPage
      title="Collected Fees"
      subtitle="Approved collections for any period — print or download."
      action={
        <div className="flex gap-2">
          <button
            onClick={csv}
            className="flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold text-primary print:hidden"
          >
            <Download className="size-4" />
            CSV
          </button>
          <PrintBtn />
        </div>
      }
    >
      {sync.error ? (
        <FeeSyncNotice />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard
              icon={Wallet}
              label="Total collected"
              value={taka(total)}
              sub={`${fmtDate(from)} – ${fmtDate(to)}`}
              tone="brand"
            />
            <StatCard icon={Banknote} label="Cash" value={taka(by("Cash"))} />
            <StatCard icon={Landmark} label="Bank & mobile" value={taka(total - by("Cash"))} />
          </div>
          <Card title={`${rows.length} fee lines`}>
            <div className="mb-3 grid gap-3 print:hidden sm:grid-cols-2 lg:grid-cols-6">
              <DateField label="Start Date" value={from} onChange={setFrom} />
              <DateField label="End Date" value={to} min={from} onChange={setTo} />
              <div className="flex items-end">
                <FilterSelect
                  value={cls}
                  onChange={setCls}
                  options={CLASSES}
                  placeholder="All classes"
                />
              </div>
              <div className="flex items-end">
                <FilterSelect
                  value={sec}
                  onChange={setSec}
                  options={SECTIONS_LIST}
                  placeholder="All sections"
                />
              </div>
              <div className="flex items-end">
                <FilterSelect
                  value={type}
                  onChange={setType}
                  options={types}
                  placeholder="All fee types"
                />
              </div>
              <div className="flex items-end">
                <FilterSelect
                  value={mode}
                  onChange={setMode}
                  options={PAY_MODES}
                  placeholder="All modes"
                />
              </div>
            </div>
            <DataTable
              rowKey={(r) => r.id}
              rows={rows}
              empty="No approved collections in this period"
              cols={[
                { label: "Receipt", cell: (r) => r.p.receiptNo },
                { label: "Date", cell: (r) => fmtDate(r.p.date) },
                {
                  label: "Student",
                  cell: (r) => (r.s ? `${fullName(r.s)} (${r.s.id})` : r.p.studentId),
                  primary: true,
                },
                { label: "Class", cell: (r) => (r.s ? `${r.s.className}-${r.s.section}` : "—") },
                {
                  label: "Fee",
                  cell: (r) => (r.inv ? `${r.inv.typeName} · ${monthLabel(r.inv.month)}` : "—"),
                },
                { label: "Mode", cell: (r) => r.p.mode },
                { label: "Amount", cell: (r) => <b>{taka(r.l.amount)}</b> },
              ]}
            />
          </Card>
        </>
      )}
    </FeesPage>
  );
}
