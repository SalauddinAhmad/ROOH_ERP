import { StudentIdLink } from "@/components/app/StudentId";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card, Pill } from "@/components/app/ui";
import { CollectPanel, FeesPage, StudentFeeRow } from "@/components/app/fees-ui";
import { DataTable, FilterSelect, GhostBtn, SearchBar, matches } from "@/components/app/forms";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  CLASSES,
  SECTIONS_LIST,
  fullName,
  useStudents,
  type StudentRec,
} from "@/lib/student-store";

export const Route = createFileRoute("/staff/fees/collect")({
  head: () => ({
    meta: [{ title: "Collect Fees — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: CollectPage,
});

function CollectPage() {
  const all = useStudents((s) => s.students.filter((x) => x.status === "Active"));
  const [q, setQ] = useState(""),
    [cls, setCls] = useState(""),
    [sec, setSec] = useState("");
  const [open, setOpen] = useState<StudentRec | null>(null);
  const rows = all.filter(
    (s) =>
      (!cls || s.className === cls) &&
      (!sec || s.section === sec) &&
      matches(q, s.id, fullName(s), s.fatherPhone),
  );
  return (
    <FeesPage
      title="Collect Fees"
      subtitle="Find a student, then collect any or all of their dues."
    >
      <Card title={`${rows.length} students`}>
        <div className="mb-3">
          <SearchBar value={q} onChange={setQ} placeholder="Search name, ID or phone…">
            <FilterSelect
              value={cls}
              onChange={setCls}
              options={CLASSES}
              placeholder="All classes"
            />
            <FilterSelect
              value={sec}
              onChange={setSec}
              options={SECTIONS_LIST}
              placeholder="All sections"
            />
          </SearchBar>
        </div>
        <DataTable
          rowKey={(r) => r.id}
          rows={rows}
          cols={[
            { label: "Serial", cell: (r) => rows.indexOf(r) + 1 },
            { label: "Student Name", cell: (r) => fullName(r), primary: true },
            { label: "Student ID", cell: (r) => <StudentIdLink id={r.id} /> },
            { label: "Class", cell: (r) => `${r.className}-${r.section}` },
            { label: "Gender", cell: (r) => r.gender },
            { label: "Nationality", cell: (r) => r.nationality },
            { label: "Religion", cell: (r) => r.religion },
            { label: "Father Contact", cell: (r) => r.fatherPhone },
            { label: "Due", cell: (r) => <StudentFeeRow s={r} /> },
            {
              label: "",
              cell: (r) => (
                <GhostBtn tone="success" onClick={() => setOpen(r)}>
                  Collect
                </GhostBtn>
              ),
            },
          ]}
        />
      </Card>
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          {open && (
            <>
              <SheetHeader>
                <SheetTitle className="text-primary">{fullName(open)}</SheetTitle>
              </SheetHeader>
              <div className="space-y-4 px-4 pb-8">
                <div className="flex flex-wrap gap-2 print:hidden">
                  <Pill tone="info">{open.id}</Pill>
                  <Pill>
                    {open.className}-{open.section}
                  </Pill>
                </div>
                <CollectPanel key={open.id} student={open} />
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </FeesPage>
  );
}
