import { useEmployee } from "@/lib/session";
import { deletionCheck } from "@/lib/hr-store";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Card, Pill } from "@/components/app/ui";
import { FeesPage } from "@/components/app/fees-ui";
import {
  DataTable,
  FilterSelect,
  GhostBtn,
  SearchBar,
  inputCls,
  matches,
} from "@/components/app/forms";
import { CLASSES, fullName, useStudents } from "@/lib/student-store";
import { balanceOf, fees, monthLabel, useFees } from "@/lib/fee-store";
import { fmtDate, taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/fees/forwarded")({
  head: () => ({
    meta: [
      { title: "Forwarded Fees — ROOH ERP" },
      {
        name: "description",
        content: "Forwarded Fees in the ROOH International School workspace.",
      },
      { property: "og:title", content: "Forwarded Fees — ROOH ERP" },
      {
        property: "og:description",
        content: "Forwarded Fees in the ROOH International School workspace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ForwardedPage,
});

function ForwardedPage() {
  const me = useEmployee();
  const removable = !!me && !deletionCheck(me.id);
  const st = useFees((s) => s);
  const studs = useStudents((s) => s.students);
  const [q, setQ] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [cls, setCls] = useState(""),
    [type, setType] = useState(""),
    [kind, setKind] = useState("");
  const types = [...new Set(st.invoices.map((i) => i.typeName))];
  const stu = (id: string) => studs.find((x) => x.id === id);
  const rows = st.invoices
    .filter((i) => {
      const s = stu(i.studentId);
      return (
        (!from || i.month >= from) &&
        (!to || i.month <= to) &&
        (!cls || s?.className === cls) &&
        (!type || i.typeName === type) &&
        (!kind || i.kind === kind) &&
        matches(q, i.studentId, s && fullName(s))
      );
    })
    .sort((a, b) => b.month.localeCompare(a.month));
  const total = rows.reduce((a, i) => a + i.amount, 0);
  return (
    <FeesPage title="Forwarded Fees" subtitle="Every fee sent to students, with what is still due.">
      <Card title={`${rows.length} fees · ${taka(total)}`}>
        <div className="mb-3 space-y-2">
          <SearchBar value={q} onChange={setQ} placeholder="Search student ID or name…">
            <FilterSelect
              value={cls}
              onChange={setCls}
              options={CLASSES}
              placeholder="All classes"
            />
            <FilterSelect
              value={type}
              onChange={setType}
              options={types}
              placeholder="All fee types"
            />
            <FilterSelect
              value={kind}
              onChange={setKind}
              options={["Regular", "Dues", "Extra"]}
              placeholder="All kinds"
            />
          </SearchBar>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <span className="text-xs font-semibold text-muted-foreground">From month</span>
            <input
              type="month"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={`${inputCls} sm:w-44`}
            />
            <span className="text-xs font-semibold text-muted-foreground">to</span>
            <input
              type="month"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className={`${inputCls} sm:w-44`}
            />
          </div>
        </div>
        <DataTable
          rowKey={(r) => r.id}
          rows={rows}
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
            { label: "Month", cell: (r) => monthLabel(r.month) },
            {
              label: "Fee",
              cell: (r) => (
                <span>
                  {r.typeName} {r.kind !== "Regular" && <Pill tone="info">{r.kind}</Pill>}
                </span>
              ),
            },
            { label: "Amount", cell: (r) => taka(r.amount) },
            { label: "Due date", cell: (r) => fmtDate(r.dueDate) },
            {
              label: "Still due",
              cell: (r) => {
                const b = balanceOf(r, st);
                return b.due ? (
                  <b className="text-destructive">{taka(b.due)}</b>
                ) : (
                  <Pill tone="success">Paid</Pill>
                );
              },
            },
            {
              label: "Action",
              cell: (r) =>
                removable ? (
                  <GhostBtn
                    tone="danger"
                    onClick={() => {
                      void fees.removeInvoice(r.id).then((e) => {
                        if (e) toast.error(e);
                        else toast.success("Fee removed");
                      });
                    }}
                  >
                    Remove
                  </GhostBtn>
                ) : null,
            },
          ]}
        />
      </Card>
    </FeesPage>
  );
}
