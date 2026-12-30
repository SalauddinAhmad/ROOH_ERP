import { StudentIdLink } from "@/components/app/StudentId";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Card, Pill } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import {
  DataTable,
  FilterSelect,
  GhostBtn,
  SearchBar,
  SubmitBtn,
  matches,
  parseForm,
  useCampusName,
} from "@/components/app/forms";
import { ProfileView } from "@/components/app/AdmissionExtras";
import { StudentFields, readProfile, studentSchema, toRecord } from "@/components/app/StudentForm";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  CLASSES,
  SECTIONS_LIST,
  fullName,
  saveStudentOnServer,
  uploadLegacyRecords,
  useStudents,
  type StudentRec,
} from "@/lib/student-store";
import { fmtDate } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/students/list")({
  head: () => ({
    meta: [{ title: "Student Details — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: StudentListPage,
});

function StudentTable({ rows, onOpen }: { rows: StudentRec[]; onOpen: (s: StudentRec) => void }) {
  return (
    <DataTable
      rowKey={(r) => r.id}
      rows={rows}
      cols={[
        { label: "Student ID", cell: (r) => <StudentIdLink id={r.id} /> },
        { label: "Student Name", cell: (r) => fullName(r), primary: true },
        { label: "Class", cell: (r) => r.className },
        { label: "Section", cell: (r) => r.section },
        { label: "DOB", cell: (r) => fmtDate(r.dob) },
        { label: "Gender", cell: (r) => r.gender },
        { label: "Nationality", cell: (r) => r.nationality },
        { label: "Religion", cell: (r) => r.religion },
        { label: "Father contact", cell: (r) => r.fatherPhone },
        { label: "Mother contact", cell: (r) => r.motherPhone },
        { label: "", cell: (r) => <GhostBtn onClick={() => onOpen(r)}>View</GhostBtn> },
      ]}
    />
  );
}

function StudentListPage() {
  const all = useStudents((s) => s.students);
  const [uploading, setUploading] = useState(false);
  const sendOldRecords = async () => {
    if (uploading) return;
    if (
      !window.confirm(
        "Send student and application records that are saved only in this browser to the school server? Records the server already has are skipped, not overwritten.",
      )
    )
      return;
    setUploading(true);
    try {
      const r = await uploadLegacyRecords();
      if (typeof r === "string") return void toast.error(r);
      const failed = r.studentsFailed.length + r.applicantsFailed.length;
      const held = r.heldAdmitted.length;
      toast[failed ? "warning" : "success"](
        `Students sent ${r.studentsSent}, already on server ${r.studentsOnServer}. Applications sent ${r.applicantsSent}, already on server ${r.applicantsOnServer}. Failed ${failed}. Admitted applications kept aside ${held}.`,
      );
      if (failed)
        console.warn("Legacy upload failures", [...r.studentsFailed, ...r.applicantsFailed]);
    } finally {
      setUploading(false);
    }
  };
  const [q, setQ] = useState(""),
    [cls, setCls] = useState(""),
    [sec, setSec] = useState("");
  const [open, setOpen] = useState<StudentRec | null>(null);
  const [edit, setEdit] = useState(false);
  const campus = useCampusName();
  const rows = all.filter(
    (s) =>
      s.status === "Active" &&
      (!cls || s.className === cls) &&
      (!sec || s.section === sec) &&
      matches(q, s.id, fullName(s), s.fatherPhone),
  );

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!open) return;
    const d = parseForm(studentSchema, e.currentTarget);
    if (!d) return;
    const profile = readProfile(e.currentTarget, d.hand);
    if (typeof profile === "string") return void toast.error(profile);
    const rec = toRecord({ ...d, id: open.id }, { ...open, profile });
    const err = await saveStudentOnServer(rec, "update");
    if (err) return void toast.error(err);
    setOpen(rec);
    setEdit(false);
    toast.success("Student updated");
  };

  return (
    <StudentsPage title="Student Details" subtitle="Every active student across all branches.">
      <Card title={`${rows.length} students`}>
        <div className="mb-3 flex justify-end">
          <GhostBtn onClick={sendOldRecords}>
            {uploading ? "Sending…" : "Send browser-only records to server"}
          </GhostBtn>
        </div>
        <div className="mb-3">
          <SearchBar value={q} onChange={setQ} placeholder="Search student…">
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
        <StudentTable
          rows={rows}
          onOpen={(s) => {
            setOpen(s);
            setEdit(false);
          }}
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
                <div className="flex flex-wrap gap-2">
                  <Pill tone="info">{open.id}</Pill>
                  <Pill>
                    {open.className}-{open.section}
                  </Pill>
                  <Pill tone="brand">{campus(open.branchId, open.buildingId)}</Pill>
                </div>
                {edit ? (
                  <form onSubmit={save} className="space-y-4" noValidate>
                    <StudentFields d={open} idLocked />
                    <div className="flex gap-2">
                      <SubmitBtn>Save changes</SubmitBtn>
                      <GhostBtn onClick={() => setEdit(false)}>Cancel</GhostBtn>
                    </div>
                  </form>
                ) : (
                  <>
                    <dl className="grid grid-cols-2 gap-3 text-sm">
                      {(
                        [
                          ["Session", open.session],
                          ["House", open.house || "—"],
                          ["Hand", open.hand],
                          ["Date of birth", fmtDate(open.dob)],
                          ["Gender", open.gender],
                          ["Religion", open.religion],
                          ["Nationality", open.nationality],
                          ["Birth certificate", open.birthCert || "—"],
                          ["Father", `${open.fatherName} · ${open.fatherPhone}`],
                          ["Mother", `${open.motherName} · ${open.motherPhone}`],
                          ["Address", open.address],
                          ["Admitted", fmtDate(open.admittedOn)],
                        ] as const
                      ).map(([k, val]) => (
                        <div key={k}>
                          <dt className="text-xs text-muted-foreground">{k}</dt>
                          <dd className="font-medium break-words">{val}</dd>
                        </div>
                      ))}
                    </dl>
                    <ProfileView
                      e={open.profile?.extra}
                      flags={open.profile}
                      current={open.profile?.currentSchool}
                      previous={open.profile?.previousSchools ?? []}
                      placeOfBirth={open.profile?.placeOfBirth}
                      passport={open.profile?.passport}
                    />
                    <button
                      type="button"
                      onClick={() => setEdit(true)}
                      className="h-12 w-full rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground sm:w-auto"
                    >
                      Edit
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </StudentsPage>
  );
}
