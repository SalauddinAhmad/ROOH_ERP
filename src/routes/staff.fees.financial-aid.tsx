import { toast } from "sonner";
import { useEmployee } from "@/lib/session";
import { deletionCheck } from "@/lib/hr-store";
import { StudentIdLink } from "@/components/app/StudentId";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card, Pill } from "@/components/app/ui";
import { FeesPage, approvalTone } from "@/components/app/fees-ui";
import { DataTable, FilterSelect, GhostBtn, SearchBar, matches } from "@/components/app/forms";
import { CLASSES, fullName, useStudents } from "@/lib/student-store";
import { fees, useFees } from "@/lib/fee-store";
import { taka } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/fees/financial-aid")({
  head: () => ({
    meta: [
      { title: "Financial Aid — ROOH ERP" },
      { name: "description", content: "Financial Aid in the ROOH International School workspace." },
      { property: "og:title", content: "Financial Aid — ROOH ERP" },
      {
        property: "og:description",
        content: "Financial Aid in the ROOH International School workspace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: FinancialAidPage,
});

function FinancialAidPage() {
  const me = useEmployee();
  const removable = !!me && !deletionCheck(me.id);
  const all = useFees((s) => s.discounts);
  const dtypes = useFees((s) => s.discountTypes.map((d) => d.name));
  const studs = useStudents((s) => s.students);
  const [q, setQ] = useState(""),
    [cls, setCls] = useState(""),
    [type, setType] = useState("");
  const stu = (id: string) => studs.find((x) => x.id === id);
  const decide = async (id: string, status: "Approved" | "Rejected") => {
    const error = await fees.decideDiscount(id, status);
    if (error) toast.error(error);
    else toast.success(`Discount ${status.toLowerCase()}`);
  };
  const rows = all.filter((d) => {
    const s = stu(d.studentId);
    return (
      (!cls || s?.className === cls) &&
      (!type || d.typeName === type) &&
      matches(q, d.studentId, s && fullName(s))
    );
  });
  return (
    <FeesPage
      title="Financial Aid"
      subtitle="Every discount given to students. Only approved ones reduce fees."
    >
      <Card title={`${rows.length} discounts`}>
        <div className="mb-3">
          <SearchBar value={q} onChange={setQ}>
            <FilterSelect
              value={cls}
              onChange={setCls}
              options={CLASSES}
              placeholder="All classes"
            />
            <FilterSelect
              value={type}
              onChange={setType}
              options={dtypes}
              placeholder="All discount types"
            />
          </SearchBar>
        </div>
        <DataTable
          rowKey={(r) => r.id}
          rows={rows}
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
            { label: "Discount Type", cell: (r) => r.typeName },
            { label: "Applicable For", cell: (r) => r.applicableFor },
            { label: "Amount", cell: (r) => (r.mode === "%" ? `${r.value}%` : taka(r.value)) },
            { label: "Recommended by", cell: (r) => r.recommendedBy ?? "—" },
            { label: "Reason", cell: (r) => r.reason ?? "—" },
            { label: "Status", cell: (r) => <Pill tone={approvalTone(r.status)}>{r.status}</Pill> },
            {
              label: "Action",
              cell: (r) => (
                <div className="flex gap-2">
                  {r.status === "Pending" && me?.role === "super_admin" && (
                    <>
                      <GhostBtn tone="success" onClick={() => decide(r.id, "Approved")}>
                        Approve
                      </GhostBtn>
                      <GhostBtn tone="danger" onClick={() => decide(r.id, "Rejected")}>
                        Reject
                      </GhostBtn>
                    </>
                  )}
                  {removable && r.status !== "Approved" && (
                    <GhostBtn
                      tone="danger"
                      onClick={() => {
                        void fees.removeDiscount(r.id).then((error) => {
                          if (error) toast.error(error);
                        });
                      }}
                    >
                      Remove
                    </GhostBtn>
                  )}
                </div>
              ),
            },
          ]}
        />
      </Card>
    </FeesPage>
  );
}
