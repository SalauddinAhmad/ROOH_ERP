import { createFileRoute } from "@tanstack/react-router";
import { refreshStaffExams } from "@/lib/exam-snapshot-client";
import { useState } from "react";
import { Card, Pill } from "@/components/app/ui";
import { ExamsPage } from "@/components/app/exams-ui";
import { DataTable, PrintBtn, SearchBar, matches } from "@/components/app/forms";
import { StudentIdLink } from "@/components/app/StudentId";
import { fullName, useStudents } from "@/lib/student-store";
import { useExams } from "@/lib/exam-store";
import { fmtDate } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/exams/promoted-list")({
  ssr: false,
  loader: () => refreshStaffExams(),
  head: () => ({
    meta: [{ title: "Promoted Student List — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: PromotedList,
});

function PromotedList() {
  const [q, setQ] = useState("");
  const list = useExams((s) => s.promotions);
  const studs = useStudents((s) => s.students);
  const name = (id: string) => {
    const s = studs.find((x) => x.id === id);
    return s ? fullName(s) : "—";
  };
  const rows = list.filter((p) =>
    matches(q, p.studentId, name(p.studentId), p.from.className, p.to.className, p.to.session),
  );
  return (
    <ExamsPage
      title="Promoted Student List"
      subtitle="Every promotion made, by Student ID."
      action={<PrintBtn />}
    >
      <Card>
        <div className="mb-4">
          <SearchBar
            value={q}
            onChange={setQ}
            placeholder="Search by ID, name, class or session…"
          />
        </div>
        <DataTable
          rowKey={(p) => p.id}
          rows={rows}
          empty="No promotions yet"
          cols={[
            { label: "Date", cell: (p) => fmtDate(p.date) },
            { label: "Student ID", cell: (p) => <StudentIdLink id={p.studentId} /> },
            { label: "Name", cell: (p) => name(p.studentId), primary: true },
            {
              label: "From",
              cell: (p) => `${p.from.className} - ${p.from.section} (${p.from.session})`,
            },
            { label: "To", cell: (p) => `${p.to.className} - ${p.to.section} (${p.to.session})` },
            {
              label: "Type",
              cell: (p) => (
                <Pill
                  tone={p.type === "Failed" ? "danger" : p.type === "Passed" ? "success" : "brand"}
                >
                  {p.type}
                </Pill>
              ),
            },
          ]}
        />
      </Card>
    </ExamsPage>
  );
}
