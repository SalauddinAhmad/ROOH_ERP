import { StudentIdLink } from "@/components/app/StudentId";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import { DataTable, SearchBar, matches } from "@/components/app/forms";
import { fullName, useStudents } from "@/lib/student-store";
import { fmtDate } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/students/alumni")({
  head: () => ({
    meta: [{ title: "Alumni Student — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: AlumniPage,
});

function AlumniPage() {
  const all = useStudents((s) => s.students);
  const exits = useStudents((s) => s.exits);
  const [q, setQ] = useState("");
  const rows = all.filter(
    (s) => s.status === "Alumni" && matches(q, s.id, fullName(s), s.fatherPhone),
  );
  return (
    <StudentsPage title="Alumni Student" subtitle="Former students of the school.">
      <Card title={`${rows.length} alumni`}>
        <div className="mb-3">
          <SearchBar value={q} onChange={setQ} placeholder="Search student…" />
        </div>
        <DataTable
          rowKey={(r) => r.id}
          rows={rows}
          cols={[
            { label: "Student ID", cell: (r) => <StudentIdLink id={r.id} /> },
            { label: "Student Name", cell: (r) => fullName(r), primary: true },
            { label: "Last class", cell: (r) => `${r.className}-${r.section}` },
            { label: "DOB", cell: (r) => fmtDate(r.dob) },
            { label: "Gender", cell: (r) => r.gender },
            { label: "Nationality", cell: (r) => r.nationality },
            { label: "Religion", cell: (r) => r.religion },
            { label: "Father contact", cell: (r) => r.fatherPhone },
            {
              label: "Left on",
              cell: (r) => {
                const x = exits.find((e) => e.studentId === r.id && e.status === "Approved");
                return x ? fmtDate(x.exitDate) : "—";
              },
            },
          ]}
        />
      </Card>
    </StudentsPage>
  );
}
