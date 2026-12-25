import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useState } from "react";
import { Brand } from "@/components/app/Brand";
import { Card, Pill } from "@/components/app/ui";
import { StudentsPage } from "@/components/app/ModulePage";
import {
  DataTable,
  FilterSelect,
  GhostBtn,
  PrintBtn,
  SearchBar,
  matches,
  useCampusName,
} from "@/components/app/forms";
import { ProfileView } from "@/components/app/AdmissionExtras";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  CLASSES,
  SESSIONS,
  ageOf,
  fullName,
  useStudents,
  statusTone,
  type Applicant,
} from "@/lib/student-store";
import { fmtDate } from "@/lib/portal-data";

export const Route = createFileRoute("/staff/students/applicants")({
  head: () => ({
    meta: [{ title: "Applicant List — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: ApplicantsPage,
});

function ApplicantsPage() {
  const all = useStudents((s) => s.applicants);
  const campus = useCampusName();
  const [q, setQ] = useState(""),
    [session, setSession] = useState(""),
    [cls, setCls] = useState(""),
    [status, setStatus] = useState("");
  const [cards, setCards] = useState<Applicant[] | null>(null);
  const [view, setView] = useState<Applicant | null>(null);
  const rows = all.filter(
    (a) =>
      (!session || a.session === session) &&
      (!cls || a.classFor === cls) &&
      (!status || a.status === status) &&
      matches(q, a.formNo, fullName(a), a.fatherPhone),
  );

  if (cards) {
    return (
      <StudentsPage
        title="Admit Cards"
        action={
          <div className="flex gap-2 print:hidden">
            <GhostBtn onClick={() => setCards(null)}>Back</GhostBtn>
            <PrintBtn />
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
          {cards.map((a) => (
            <div
              key={a.formNo}
              className="break-inside-avoid rounded-2xl border-2 border-primary bg-card p-5"
            >
              <div className="flex items-center justify-between gap-3 border-b pb-3">
                <Brand className="h-8" />
                <span className="text-xs font-bold tracking-widest text-primary uppercase">
                  Admit Card
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                {[
                  ["Form No", a.formNo],
                  ["Name", fullName(a)],
                  ["Class", a.classFor],
                  ["Session", a.session],
                  ["Campus", campus(a.branchId, a.buildingId)],
                  ["Test date", a.test ? fmtDate(a.test.date) : "To be announced"],
                ].map(([k, val]) => (
                  <Fragment key={k}>
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="font-medium">{val}</dd>
                  </Fragment>
                ))}
              </dl>
              <p className="mt-6 text-right text-xs text-muted-foreground">
                Admission Office signature
              </p>
            </div>
          ))}
        </div>
      </StudentsPage>
    );
  }

  return (
    <StudentsPage
      title="Applicant List"
      subtitle="All submitted applications and their eligibility."
      action={
        <button
          onClick={() => rows.length && setCards(rows)}
          disabled={!rows.length}
          className="h-11 rounded-xl bg-brand px-5 text-sm font-semibold text-brand-foreground disabled:opacity-50"
        >
          Generate Admit Card
        </button>
      }
    >
      <Card title={`Applicants (${rows.length})`}>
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
            <FilterSelect
              value={status}
              onChange={setStatus}
              options={["Pending", "Eligible", "Not Eligible", "Admitted"]}
              placeholder="Any eligibility"
            />
          </SearchBar>
        </div>
        <DataTable
          rowKey={(r) => r.formNo}
          rows={rows}
          cols={[
            { label: "Form ID", cell: (r) => r.formNo },
            { label: "Student Name", cell: (r) => fullName(r), primary: true },
            { label: "Class", cell: (r) => r.classFor },
            { label: "Age", cell: (r) => ageOf(r.dob) },
            { label: "Gender", cell: (r) => r.gender },
            { label: "Nationality", cell: (r) => r.nationality },
            { label: "Father Contact", cell: (r) => r.fatherPhone },
            { label: "Submission", cell: (r) => fmtDate(r.submittedOn) },
            {
              label: "Eligibility",
              cell: (r) => <Pill tone={statusTone(r.status)}>{r.status}</Pill>,
            },
            {
              label: "",
              cell: (r) => (
                <div className="flex gap-2">
                  <GhostBtn onClick={() => setView(r)}>View</GhostBtn>
                  <GhostBtn onClick={() => setCards([r])}>Admit card</GhostBtn>
                </div>
              ),
            },
          ]}
        />
      </Card>
      <Sheet open={!!view} onOpenChange={(o) => !o && setView(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          {view && (
            <>
              <SheetHeader>
                <SheetTitle className="text-primary">{fullName(view)}</SheetTitle>
              </SheetHeader>
              <div className="space-y-5 px-4 pb-8">
                <div className="flex flex-wrap gap-2">
                  <Pill tone="info">{view.formNo}</Pill>
                  <Pill>{view.classFor}</Pill>
                  <Pill tone={statusTone(view.status)}>{view.status}</Pill>
                  <Pill tone="brand">{campus(view.branchId, view.buildingId)}</Pill>
                </div>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  {(
                    [
                      ["Session", view.session],
                      ["Submitted", fmtDate(view.submittedOn)],
                      ["Date of birth", `${fmtDate(view.dob)} (${ageOf(view.dob)} yrs)`],
                      ["Gender", view.gender],
                      ["Religion", view.religion],
                      ["Nationality", view.nationality],
                      ["Birth certificate", view.birthCert || "—"],
                      ["Father", `${view.fatherName} · ${view.fatherPhone}`],
                      ["Mother", `${view.motherName} · ${view.motherPhone}`],
                      ["Address", view.address],
                      ["Photo", view.photo?.name ?? "—"],
                      [
                        "Test",
                        view.test
                          ? `${fmtDate(view.test.date)} · approved for ${view.test.approvedClass || "—"}`
                          : "Not taken",
                      ],
                    ] as const
                  ).map(([k, val]) => (
                    <div key={k}>
                      <dt className="text-xs text-muted-foreground">{k}</dt>
                      <dd className="font-medium break-words">{val}</dd>
                    </div>
                  ))}
                </dl>
                <ProfileView
                  e={view.extra}
                  flags={view}
                  current={view.currentSchool}
                  previous={
                    view.previousSchools ?? (view.previousSchool ? [view.previousSchool] : [])
                  }
                  placeOfBirth={view.placeOfBirth}
                  passport={view.passport}
                />
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </StudentsPage>
  );
}
