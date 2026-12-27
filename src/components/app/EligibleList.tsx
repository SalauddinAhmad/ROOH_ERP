import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Card, Pill } from "./ui";
import { StudentsPage } from "./ModulePage";
import { DataTable, FilterSelect, SearchBar, matches } from "./forms";
import { CLASSES, SESSIONS, ageOf, fullName, useStudents } from "@/lib/student-store";
import { fmtDate } from "@/lib/portal-data";

/** Shared by Eligible Student and Admission Pending. */
export function EligibleList({
  title,
  subtitle,
  onlyPending,
}: {
  title: string;
  subtitle: string;
  onlyPending: boolean;
}) {
  const all = useStudents((s) => s.applicants);
  const [q, setQ] = useState(""),
    [session, setSession] = useState(""),
    [cls, setCls] = useState("");
  const rows = all.filter(
    (a) =>
      (onlyPending
        ? a.status === "Eligible"
        : a.status === "Eligible" || a.status === "Admitted") &&
      (!session || a.session === session) &&
      (!cls || (a.test?.approvedClass ?? a.classFor) === cls) &&
      matches(q, a.formNo, fullName(a), a.fatherPhone),
  );
  return (
    <StudentsPage title={title} subtitle={subtitle}>
      <Card title={`${rows.length} students`}>
        <div className="mb-3">
          <SearchBar value={q} onChange={setQ}>
            <FilterSelect
              value={session}
              onChange={setSession}
              options={SESSIONS}
              placeholder="All sessions"
            />
            <FilterSelect
              value={cls}
              onChange={setCls}
              options={CLASSES}
              placeholder="All classes"
            />
          </SearchBar>
        </div>
        <DataTable
          rowKey={(r) => r.formNo}
          rows={rows}
          empty={onlyPending ? "No admissions pending" : "No eligible students yet"}
          cols={[
            { label: "Form ID", cell: (r) => r.formNo },
            { label: "Student Name", cell: (r) => fullName(r), primary: true },
            { label: "Applying Class", cell: (r) => r.test?.approvedClass ?? r.classFor },
            { label: "Age", cell: (r) => ageOf(r.dob) },
            { label: "Gender", cell: (r) => r.gender },
            { label: "Nationality", cell: (r) => r.nationality },
            { label: "Religion", cell: (r) => r.religion },
            { label: "Father contact", cell: (r) => r.fatherPhone },
            { label: "Submission", cell: (r) => fmtDate(r.submittedOn) },
            {
              label: "",
              cell: (r) =>
                r.status === "Admitted" ? (
                  <Pill tone="info">Admitted</Pill>
                ) : (
                  <Link
                    to="/staff/students/admit"
                    search={{ form: r.formNo }}
                    className="inline-flex h-9 items-center rounded-xl bg-brand px-3 text-xs font-semibold text-brand-foreground"
                  >
                    Admit
                  </Link>
                ),
            },
          ]}
        />
      </Card>
    </StudentsPage>
  );
}
