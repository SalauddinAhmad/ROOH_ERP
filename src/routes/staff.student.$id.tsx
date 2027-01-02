import { createFileRoute, Link } from "@tanstack/react-router";
import { refreshStaffExams } from "@/lib/exam-snapshot-client";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  BookOpen,
  CalendarCheck,
  ChevronLeft,
  Printer,
  ShieldAlert,
  Sparkles,
  Wallet,
} from "lucide-react";
import { Card, Pill, StatCard } from "@/components/app/ui";
import { RequirePerm } from "@/components/app/RequirePerm";
import { Button } from "@/components/ui/button";
import { StudentPhoto } from "@/components/app/StudentPhoto";
import { FeeSyncNotice, Receipt } from "@/components/app/fees-ui";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { dateOf } from "@/lib/dates";
import { permsOf, useHR } from "@/lib/hr-store";
import { useEmployeeCtx } from "@/components/app/context";
import { ProfileView, SchoolList } from "@/components/app/AdmissionExtras";
import { DataTable, useCampusName } from "@/components/app/forms";
import {
  ageOf,
  fullName,
  getStudentSync,
  recordTabs,
  refreshApplicants,
  refreshStudentDesk,
  refreshStudents,
  studentRecordAccess,
  subscribeStudentSync,
  useStudents,
} from "@/lib/student-store";
import { ServerState } from "@/components/app/settings-ui";
import { useStudentIncome } from "@/lib/student-income-client";
import {
  getFeeSync,
  monthLabel,
  refreshFees,
  studentDues,
  subscribeFeeSync,
  useFees,
  type Payment,
} from "@/lib/fee-store";
import { useOps } from "@/lib/ops-store";
import { useStudentLead } from "@/lib/lead-client";
import { DAYS, TERMS, classKey } from "@/lib/academic-store";
import { useStudentAttendance } from "@/lib/academic-records-client";
import { useAcademics } from "@/lib/academic-setup-client";
import { useClassTasks } from "@/lib/academic-tasks-client";
import { useStudentSpr } from "@/lib/spr-client";
import { EMPTY_SPR } from "@/lib/spr-rules";
import { fmtDate, taka } from "@/lib/portal-data";
import { PastReportCard, ReportCard } from "@/components/app/exams-ui";
import { pastResults, useExams } from "@/lib/exam-store";
import { useStudentDiary } from "@/lib/academic-class-work-client";
import { CanteenStudentRecord } from "@/components/app/canteen-ui";

export const Route = createFileRoute("/staff/student/$id")({
  ssr: false,
  loader: () => refreshStaffExams(),
  head: ({ params }) => ({
    meta: [
      { title: `${params.id} — Student Record — ROOH ERP` },
      {
        name: "description",
        content:
          "Student identity, admission history, fees and learning records at ROOH International School.",
      },
      { property: "og:title", content: `${params.id} — ROOH Student Record` },
      {
        property: "og:description",
        content: "A unified student record from admission through completion of studies.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StudentRecordPage,
});

const TABS = [
  "Overview",
  "Admission",
  "Fees",
  "Canteen",
  "Attendance",
  "Academics",
  "Exams & Results",
  "Hifz & Arabic",
  "Clubs & Library",
  "Records",
] as const;
type Tab = (typeof TABS)[number];

/** Reads the student lists again; the record shows what the server answers. */
function reloadStudentLists() {
  void refreshStudents();
  void refreshStudentDesk();
  void refreshApplicants();
}

function StudentRecordPage() {
  const { id } = Route.useParams();
  const sst = useStudents((s) => s);
  const fst = useFees((s) => s);
  const feeSync = useSyncExternalStore(subscribeFeeSync, getFeeSync, getFeeSync);
  const ast = useAcademics((s) => s);
  const attendance = useStudentAttendance(id);
  const studentDiary = useStudentDiary(id);
  const studentSpr = useStudentSpr(id);
  const pst = studentSpr ?? EMPTY_SPR;
  // Until the server answers, nothing here may read as "this student has none".
  const sprEmpty = (none: string) => (studentSpr ? none : "Not loaded from the school server");
  const est = useExams((s) => s);
  const [tab, setTab] = useState<Tab>("Overview");
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const campus = useCampusName();
  const hr = useHR((state) => state);
  const teacherName = (teacherId: string) =>
    hr.employees.find((e) => e.id === teacherId)?.name || "Not assigned";
  const s = sst.students.find((x) => x.id === id);
  const classTasks = useClassTasks(s?.className ?? "", s?.section ?? "", !!s);
  // Record access: full (module.students) or class-only for a teacher; money hidden from class access.
  const emp = useEmployeeCtx();
  const perms = permsOf(emp, hr);
  const access = s ? studentRecordAccess(emp, perms, s) : "none";
  const money = access === "full";
  const cash = (n: number) => (money ? taka(n) : "—");
  const tabs = recordTabs(TABS, access);
  const sync = useSyncExternalStore(subscribeStudentSync, getStudentSync, getStudentSync);
  useEffect(() => reloadStudentLists(), [id]);
  useEffect(() => {
    if (money) void refreshFees();
  }, [id, money]);
  const loadFailed = [sync.students, sync.desk, sync.applicants].includes("failed");
  // Exits, TCs, incidents and sold forms: an empty list means "none" only after the server answered.
  const deskNote =
    sync.desk === "ready"
      ? null
      : sync.desk === "denied"
        ? "Not available to your login."
        : "Not loaded from the school server.";

  if (!s && sync.students !== "ready")
    return (
      <Card>
        <ServerState failed={sync.students !== "loading"} onRetry={reloadStudentLists} />
      </Card>
    );

  if (!s)
    return (
      <RequirePerm allow={perms.includes("module.students")}>
        <Card>
          <p className="py-10 text-center text-sm text-muted-foreground">
            No student found with ID <b className="text-primary">{id}</b>.
          </p>
        </Card>
      </RequirePerm>
    );

  // Everything below is looked up by the one Student ID.
  const dues = studentDues(id, fst);
  // An empty cache is not "nothing due": wait for the server.
  const feesKnown = !feeSync.loading && !feeSync.error;
  const pays = fst.payments
    .filter((p) => p.studentId === id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const discounts = fst.discounts.filter((d) => d.studentId === id);
  // Historical attendance follows the ID, even after a class/section change.
  const att = attendance ?? [];
  const present = att.filter((a) => a.mark !== "A").length;
  const marks = classTasks
    .filter((t) => t.marks[id] !== undefined)
    .map((t) => ({ t, got: t.marks[id] ?? 0 }))
    .sort((a, b) => b.t.date.localeCompare(a.t.date));
  // Notes for this student and whole-class notes, from the server (see academic-class-work.server.ts).
  const diary = studentDiary?.diary ?? [];
  const halaqas = pst.halaqas.filter((h) => h.students.includes(id));
  const daily = pst.daily.filter((d) => d.rows[id]).sort((a, b) => b.date.localeCompare(a.date));
  const clubs = pst.members
    .filter((m) => m.studentId === id)
    .map((m) => ({ ...m, name: pst.clubs.find((c) => c.id === m.clubId)?.name ?? "—" }));
  const loans = pst.issues.filter((i) => i.kind === "Student" && i.personId === id);
  const buys = pst.sales.filter((x) => x.buyerId === id);
  const incidents = sst.incidents.filter((x) => x.studentId === id);
  const exits = sst.exits.filter((x) => x.studentId === id),
    tcs = sst.tcRequests.filter((x) => x.studentId === id);
  const siblings = sst.students.filter(
    (x) =>
      x.id !== id &&
      ((!!s.fatherPhone && x.fatherPhone === s.fatherPhone) ||
        (!!s.motherPhone && x.motherPhone === s.motherPhone)),
  );
  const item = (iid: string) => pst.items.find((i) => i.id === iid)?.title ?? iid;
  const applicant = s.fromForm ? sst.applicants.find((a) => a.formNo === s.fromForm) : undefined;
  const soldForm = s.fromForm ? sst.soldForms.find((f) => f.formNo === s.fromForm) : undefined;
  const profile = s.profile;
  const extra = profile?.extra ?? applicant?.extra;
  const previous =
    profile?.previousSchools ??
    applicant?.previousSchools ??
    (applicant?.previousSchool ? [applicant.previousSchool] : []);
  const currentSchool = profile?.currentSchool ?? applicant?.currentSchool;
  const flags = profile ?? applicant;
  const groups = studentDiary?.groups ?? [];
  const extras = ast.extras.filter((e) => e.students.includes(id));
  const assignments = classTasks.filter(
    (t) => t.marks[id] !== undefined || (t.className === s.className && t.section === s.section),
  );
  const targets = pst.targets.filter((t) => t.studentId === id);
  const facilityMembers = fst.members.filter((m) => m.studentId === id);
  const weekly = ast.weekly.filter((w) => w.className === s.className && w.section === s.section);
  const routine = ast.routine[classKey(s.className, s.section)];
  const lifecycle = [
    ...(soldForm
      ? [
          {
            key: "form",
            date: soldForm.soldDate,
            title: "Admission form purchased",
            detail: `${soldForm.formNo} · ${cash(soldForm.price)} · ${soldForm.paymentMode}`,
          },
        ]
      : []),
    ...(applicant
      ? [
          {
            key: "application",
            date: applicant.submittedOn,
            title: "Application submitted",
            detail: `${applicant.formNo} · ${applicant.classFor}`,
          },
        ]
      : []),
    ...(applicant?.test
      ? [
          {
            key: "test",
            date: applicant.test.date,
            title: "Admission assessment",
            detail: `Approved class: ${applicant.test.approvedClass || "Not recorded"}`,
          },
        ]
      : []),
    { key: "admission", date: s.admittedOn, title: "Student admitted", detail: s.id },
    ...exits.map((x) => ({
      key: x.id,
      date: x.exitDate,
      title: `Exit · ${x.status}`,
      detail: x.reason,
    })),
    ...tcs.map((x) => ({
      key: x.id,
      date: x.requestedOn,
      title: `Transfer certificate · ${x.status}`,
      detail: x.certNo || x.reason,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <RequirePerm allow={access !== "none"}>
      <div className="space-y-5">
        <Link
          to="/staff/students/list"
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand print:hidden"
        >
          <ChevronLeft className="size-4" /> Student Details
        </Link>

        <section className="student-record-header overflow-hidden rounded-[2rem] bg-primary p-6 text-primary-foreground shadow-soft sm:p-8">
          <div className="flex flex-col items-center gap-8 md:flex-row">
            <StudentPhoto
              key={s.id}
              student={{ ...s, photo: s.photo ?? applicant?.photo }}
              editable={access === "full"}
            />
            <div className="min-w-0 flex-1 text-center md:text-left">
              <p className="mb-2 text-xs font-semibold text-brand">Student ID</p>
              <h1 className="break-all font-mono text-3xl font-bold sm:text-4xl">{s.id}</h1>
              <h2 className="mt-1 text-xl font-semibold">{fullName(s)}</h2>
              <p className="mt-2 text-sm text-primary-foreground/70">
                {s.className} · Section {s.section} · Session {s.session} · House{" "}
                {s.house || "Not assigned"}
              </p>
            </div>
            <div className="flex shrink-0 flex-row items-center gap-3 md:flex-col md:items-stretch">
              <Pill tone={s.status === "Active" ? "success" : "neutral"}>{s.status}</Pill>
              <Button
                type="button"
                variant="secondary"
                onClick={() => window.print()}
                className="h-11 rounded-xl border border-primary-foreground/20 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 print:hidden"
              >
                <Printer className="text-brand" /> Print record
              </Button>
            </div>
          </div>
        </section>

        {loadFailed && <ServerState failed onRetry={reloadStudentLists} />}
        {sync.students === "ready" && !sync.serverIds.has(id) && (
          <p
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            This record is saved only in this browser. It is not on the school server yet.
          </p>
        )}
        {money && <FeeSyncNotice />}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {money && (
            <StatCard
              icon={Wallet}
              label="Fees due"
              value={feesKnown ? cash(dues.due) : "—"}
              sub={
                !feesKnown
                  ? "Not loaded from the school server"
                  : dues.months.length
                    ? dues.months.map(monthLabel).join(", ")
                    : "All clear"
              }
              tone={dues.due ? "danger" : "success"}
            />
          )}
          <StatCard
            icon={CalendarCheck}
            label="Attendance"
            value={att.length ? `${Math.round((present / att.length) * 100)}%` : "—"}
            sub={attendance ? `${att.length} days recorded` : "—"}
            tone="brand"
          />
          <StatCard
            icon={BookOpen}
            label="Marks recorded"
            value={String(marks.length)}
            sub="HW · CW · CT · Projects"
          />
          <StatCard
            icon={Sparkles}
            label="Halaqa & clubs"
            value={studentSpr ? String(halaqas.length + clubs.length) : "—"}
          />
        </div>

        <div
          className="flex gap-1 overflow-x-auto rounded-2xl border bg-card p-1.5 shadow-soft print:hidden"
          role="tablist"
          aria-label="Student record sections"
        >
          {tabs.map((t) => (
            <Button
              type="button"
              key={t}
              role="tab"
              id={`student-tab-${t}`}
              aria-controls="student-record-content"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              variant={tab === t ? "default" : "ghost"}
              className="h-11 shrink-0 rounded-xl px-5"
            >
              {t}
            </Button>
          ))}
        </div>
        <div
          id="student-record-content"
          role="tabpanel"
          aria-labelledby={`student-tab-${tab}`}
          className="space-y-5"
        >
          {tab === "Canteen" && <CanteenStudentRecord id={id} />}
          {tab === "Overview" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card title="Student & Guardian Profile" className="p-6 sm:p-8">
                <KV
                  rows={[
                    ["Student ID", s.id],
                    ["Date of birth", fmtDate(s.dob)],
                    ["Age", `${ageOf(s.dob)} years`],
                    ["Gender / religion", `${s.gender} / ${s.religion}`],
                    ["Nationality", s.nationality],
                    ["Blood group", extra?.bloodGroup || "Not recorded"],
                    ["Hand category", s.hand],
                    ["Father", s.fatherName],
                    ["Father contact", s.fatherPhone],
                    ["Mother", s.motherName],
                    ["Mother contact", s.motherPhone],
                    ["Residential address", s.address],
                  ]}
                />
              </Card>
              <Card title="Admission & History" className="p-6 sm:p-8">
                <KV
                  rows={[
                    ["Admitted on", fmtDate(s.admittedOn)],
                    ["Student status", s.status],
                    ["Campus", campus(s.branchId, s.buildingId)],
                    ["Form number", s.fromForm || "Not recorded"],
                    [
                      "Special needs",
                      flags
                        ? flags.specialNeeds
                          ? `Yes — ${extra?.specialNeedsNote || "Details not recorded"}`
                          : "No"
                        : "Not recorded",
                    ],
                    [
                      "Medical / allergy",
                      flags
                        ? flags.medicalCondition
                          ? `Yes — ${extra?.medicalNote || "Details not recorded"}`
                          : "No"
                        : "Not recorded",
                    ],
                    ["Siblings at ROOH", String(siblings.length)],
                  ]}
                />
                <h3 className="mt-6 mb-3 text-xs font-bold text-accent-foreground">
                  Previous schooling
                </h3>
                <SchoolList current={currentSchool} previous={previous} />
                <h3 className="mt-6 mb-3 text-xs font-bold text-accent-foreground">
                  Admission to exit
                </h3>
                <Journey rows={lifecycle} />
              </Card>
            </div>
          )}
          {tab === "Admission" && (
            <div className="grid gap-5 lg:grid-cols-2">
              <Card title="Admission registry">
                <KV
                  rows={[
                    ["Student ID", s.id],
                    ["Form number", s.fromForm || "Not recorded"],
                    ["Session", s.session],
                    ["Branch / building", campus(s.branchId, s.buildingId)],
                    ["Birth certificate", s.birthCert || "Not recorded"],
                    [
                      "Application date",
                      applicant ? fmtDate(applicant.submittedOn) : "Not recorded",
                    ],
                    ["Application status", applicant?.status || "Not recorded"],
                    ["Class applied for", applicant?.classFor || "Not recorded"],
                    ["Form purchased", soldForm ? fmtDate(soldForm.soldDate) : "Not recorded"],
                    ["Form price", soldForm ? cash(soldForm.price) : "Not recorded"],
                    ["Form payment mode", soldForm?.paymentMode || "Not recorded"],
                  ]}
                />
              </Card>
              <Card title="Personal, family & school details">
                <ProfileView
                  e={extra}
                  flags={flags}
                  current={currentSchool}
                  previous={previous}
                  placeOfBirth={profile?.placeOfBirth ?? applicant?.placeOfBirth}
                  passport={profile?.passport ?? applicant?.passport}
                />
              </Card>
              <Card title="Admission assessment" className="lg:col-span-2">
                {applicant?.test ? (
                  <div className="space-y-4">
                    <KV
                      rows={[
                        ["Assessment date", fmtDate(applicant.test.date)],
                        ["Approved class", applicant.test.approvedClass],
                        ["Coordinator comment", applicant.test.coordComment || "Not recorded"],
                        ["Arabic comment", applicant.test.arabicComment || "Not recorded"],
                        ["Supervisor comment", applicant.test.supervisorComment || "Not recorded"],
                        ["Test sheet (image)", applicant.test.sheet?.name || "Not recorded"],
                        ["Test sheet (PDF)", applicant.test.sheetPdf?.name || "Not recorded"],
                      ]}
                    />
                    <DataTable
                      rows={applicant.test.subjects}
                      rowKey={(r) => r.name}
                      cols={[
                        { label: "Subject", cell: (r) => r.name, primary: true },
                        { label: "Obtained", cell: (r) => r.obtained },
                        { label: "Full marks", cell: (r) => r.total },
                      ]}
                    />
                  </div>
                ) : (
                  <Empty />
                )}
              </Card>
            </div>
          )}

          {tab === "Fees" && (
            <div className="space-y-5">
              <Card title="Forwarded fees">
                <DataTable
                  rowKey={(r) => r.inv.id}
                  rows={dues.rows}
                  empty={feesKnown ? "No fees forwarded yet" : "Not loaded from the school server"}
                  cols={[
                    { label: "Month", cell: (r) => monthLabel(r.inv.month) },
                    {
                      label: "Fee",
                      cell: (r) => <b className="text-primary">{r.inv.typeName}</b>,
                      primary: true,
                    },
                    {
                      label: "Invoice / due date",
                      cell: (r) => (
                        <span>
                          {r.inv.id}
                          <span className="block text-xs text-muted-foreground">
                            {fmtDate(r.inv.dueDate)} · {r.inv.kind}
                          </span>
                        </span>
                      ),
                    },
                    { label: "Amount", cell: (r) => taka(r.inv.amount) },
                    { label: "Discount", cell: (r) => (r.discount ? taka(r.discount) : "—") },
                    { label: "Paid", cell: (r) => taka(r.paid) },
                    {
                      label: "Due",
                      cell: (r) => (
                        <Pill tone={r.due ? "danger" : "success"}>
                          {r.due ? taka(r.due) : "Paid"}
                        </Pill>
                      ),
                    },
                  ]}
                />
              </Card>
              <div className="grid gap-5 lg:grid-cols-2">
                <Card title={`Payments (${pays.length})`}>
                  <DataTable
                    rowKey={(p) => p.id}
                    rows={pays}
                    empty={feesKnown ? "No payments yet" : "Not loaded from the school server"}
                    cols={[
                      {
                        label: "Receipt",
                        cell: (p) => (
                          <Button
                            variant="link"
                            onClick={() => setReceipt(p)}
                            className="h-auto p-0 text-xs"
                          >
                            {p.receiptNo}
                          </Button>
                        ),
                        primary: true,
                      },
                      { label: "Date", cell: (p) => fmtDate(p.date) },
                      { label: "Mode", cell: (p) => p.mode },
                      { label: "Amount", cell: (p) => taka(p.total) },
                      {
                        label: "Status",
                        cell: (p) => (
                          <Pill
                            tone={
                              p.status === "Approved"
                                ? "success"
                                : p.status === "Rejected"
                                  ? "danger"
                                  : "brand"
                            }
                          >
                            {p.status}
                          </Pill>
                        ),
                      },
                    ]}
                  />
                </Card>
                <Card title={`Discounts & aid (${discounts.length})`}>
                  <DataTable
                    rowKey={(d) => d.id}
                    rows={discounts}
                    empty={feesKnown ? "No discounts" : "Not loaded from the school server"}
                    cols={[
                      {
                        label: "Type",
                        cell: (d) => <b className="text-primary">{d.typeName}</b>,
                        primary: true,
                      },
                      { label: "On", cell: (d) => d.applicableFor },
                      {
                        label: "Value",
                        cell: (d) => (d.mode === "%" ? `${d.value}%` : taka(d.value)),
                      },
                      { label: "Recommended by", cell: (d) => d.recommendedBy ?? "—" },
                      { label: "Reason", cell: (d) => d.reason ?? "—" },
                      {
                        label: "Status",
                        cell: (d) => (
                          <Pill tone={d.status === "Approved" ? "success" : "brand"}>
                            {d.status}
                          </Pill>
                        ),
                      },
                    ]}
                  />
                </Card>
              </div>
            </div>
          )}

          {tab === "Attendance" && (
            <Card title="Attendance history">
              <DataTable
                rows={att}
                rowKey={(a) => a.date}
                empty={attendance ? "No attendance recorded" : "Not loaded from the school server"}
                cols={[
                  { label: "Date", cell: (a) => fmtDate(a.date), primary: true },
                  {
                    label: "Class / section at entry",
                    cell: (a) => (a.className ? `${a.className} · ${a.section}` : "—"),
                  },
                  {
                    label: "Status",
                    cell: (a) => (
                      <Pill tone={a.mark === "A" ? "danger" : a.mark === "L" ? "brand" : "success"}>
                        {a.mark === "P" ? "Present" : a.mark === "L" ? "Late" : "Absent"}
                      </Pill>
                    ),
                  },
                ]}
              />
            </Card>
          )}

          {tab === "Academics" && (
            <div className="grid gap-5 lg:grid-cols-5">
              <Card title="Marks" className="lg:col-span-3">
                <DataTable
                  rowKey={(m) => m.t.id}
                  rows={marks}
                  empty="No marks yet"
                  cols={[
                    { label: "Date", cell: (m) => fmtDate(m.t.date) },
                    {
                      label: "Work",
                      cell: (m) => (
                        <span>
                          <b className="text-primary">{m.t.title}</b>
                          <span className="block text-xs text-muted-foreground">
                            {m.t.kind} · {m.t.subject} · {m.t.term}
                          </span>
                        </span>
                      ),
                      primary: true,
                    },
                    {
                      label: "Marks",
                      cell: (m) => (
                        <Pill tone={m.got / m.t.fullMarks >= 0.6 ? "success" : "danger"}>
                          {m.got}/{m.t.fullMarks}
                        </Pill>
                      ),
                    },
                  ]}
                />
              </Card>
              <Card title="Diary" className="lg:col-span-2">
                {!studentDiary ? (
                  <p className="text-sm text-muted-foreground">Not loaded from the school server</p>
                ) : !diary.length ? (
                  <Empty />
                ) : (
                  <ul className="space-y-2">
                    {diary.map((d) => (
                      <li
                        key={d.id}
                        className="rounded-2xl border-l-4 border-brand bg-muted/40 px-3 py-2 text-sm"
                      >
                        <span className="text-xs text-muted-foreground">
                          {fmtDate(d.date)} · {d.subject}
                        </span>
                        <p>{d.note}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          )}

          {tab === "Hifz & Arabic" && (
            <Card
              title={`Halaqa: ${halaqas.map((h) => `${h.program} ${h.number}`).join(", ") || (studentSpr ? "not assigned" : "—")}`}
            >
              <DataTable
                rowKey={(d) => `${d.program}|${d.halaqaId}|${d.date}`}
                rows={daily}
                empty={sprEmpty("No daily progress yet")}
                cols={[
                  { label: "Date", cell: (d) => fmtDate(d.date), primary: true },
                  { label: "Program", cell: (d) => <Pill tone="brand">{d.program}</Pill> },
                  { label: "Daily", cell: (d) => d.rows[id]?.daily || "—" },
                  { label: "Previous", cell: (d) => d.rows[id]?.previous || "—" },
                  { label: "Old", cell: (d) => d.rows[id]?.old || "—" },
                  { label: "Shobina", cell: (d) => d.rows[id]?.shobina || "—" },
                  { label: "Note", cell: (d) => d.rows[id]?.note || "—" },
                ]}
              />
            </Card>
          )}

          {tab === "Clubs & Library" && (
            <div className="grid gap-5 lg:grid-cols-2">
              <Card title="Clubs">
                {clubs.length ? (
                  <div className="flex flex-wrap gap-2">
                    {clubs.map((c) => (
                      <Pill key={c.clubId} tone={c.active ? "brand" : "neutral"}>
                        {c.name} · since {fmtDate(c.since)}
                      </Pill>
                    ))}
                  </div>
                ) : studentSpr ? (
                  <Empty />
                ) : (
                  <p className="text-sm text-muted-foreground">{sprEmpty("")}</p>
                )}
              </Card>
              <Card title="Library loans & returns">
                <DataTable
                  rowKey={(i) => i.id}
                  rows={loans}
                  empty={sprEmpty("No books borrowed")}
                  cols={[
                    {
                      label: "Item",
                      cell: (i) => <b className="text-primary">{item(i.itemId)}</b>,
                      primary: true,
                    },
                    { label: "Quantity", cell: (i) => i.qty },
                    { label: "Issued", cell: (i) => fmtDate(i.issueDate) },
                    {
                      label: "Return date",
                      cell: (i) => (i.returnedOn ? fmtDate(i.returnedOn) : "Not returned"),
                    },
                    {
                      label: "Status",
                      cell: (i) =>
                        i.returnedOn ? (
                          <Pill tone="success">
                            Returned{i.fine ? ` · fine ${cash(i.fine)}` : ""}
                          </Pill>
                        ) : (
                          <Pill tone="danger">Due {fmtDate(i.dueDate)}</Pill>
                        ),
                    },
                  ]}
                />
                {buys.length > 0 && (
                  <p className="mt-3 text-sm text-muted-foreground">
                    Bought {buys.length} item(s) · {cash(buys.reduce((a, b) => a + b.amount, 0))}
                  </p>
                )}
              </Card>
            </div>
          )}

          {tab === "Records" && (
            <div className="grid gap-5 lg:grid-cols-2">
              <Card title={deskNote ? "Incidents" : `Incidents (${incidents.length})`}>
                {deskNote ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">{deskNote}</p>
                ) : !incidents.length ? (
                  <Empty />
                ) : (
                  <ul className="space-y-2">
                    {incidents.map((x) => (
                      <li key={x.id} className="flex gap-3 rounded-2xl border p-3 text-sm">
                        <ShieldAlert className="size-5 shrink-0 text-destructive" />
                        <span>
                          <b className="text-primary">{x.title}</b> · {fmtDate(x.date)}
                          <span className="block text-muted-foreground">{x.description}</span>
                          {x.action && <span className="block text-xs">Action: {x.action}</span>}
                          {x.file && (
                            <span className="block text-xs">Attachment: {x.file.name}</span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card title="Exit & TC">
                {deskNote ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">{deskNote}</p>
                ) : !exits.length && !tcs.length ? (
                  <Empty />
                ) : (
                  <ul className="space-y-2 text-sm">
                    {exits.map((x) => (
                      <li key={x.id} className="rounded-2xl border p-3">
                        Exit {fmtDate(x.exitDate)} · <Pill>{x.status}</Pill>
                        <span className="block text-muted-foreground">{x.reason}</span>
                        {x.feedback && <span className="block">Feedback: {x.feedback}</span>}
                      </li>
                    ))}
                    {tcs.map((x) => (
                      <li key={x.id} className="rounded-2xl border p-3">
                        TC request {fmtDate(x.requestedOn)} · <Pill>{x.status}</Pill>
                        <span className="block text-muted-foreground">{x.reason}</span>
                        {x.certNo && <span className="block text-xs">Certificate {x.certNo}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <StudentLeadCard id={id} allowed={perms.includes("module.front-office")} />
            </div>
          )}
          {tab === "Fees" && perms.includes("module.finance") && <StudentIncomeCard id={id} />}
          {tab === "Fees" && <StudentTransportCard id={id} />}
          {tab === "Fees" && (
            <Card title="Facility enrolments">
              <DataTable
                rows={facilityMembers}
                rowKey={(m) => m.facilityId}
                cols={[
                  {
                    label: "Facility",
                    cell: (m) =>
                      fst.facilities.find((f) => f.id === m.facilityId)?.name || m.facilityId,
                    primary: true,
                  },
                  { label: "Since", cell: (m) => monthLabel(m.since) },
                  {
                    label: "Fee",
                    cell: (m) =>
                      taka(fst.facilities.find((f) => f.id === m.facilityId)?.amount || 0),
                  },
                ]}
              />
            </Card>
          )}
          {tab === "Academics" && (
            <>
              <Card title="Assignments & coursework">
                <DataTable
                  rows={assignments}
                  rowKey={(t) => t.id}
                  cols={[
                    { label: "Date", cell: (t) => fmtDate(t.date) },
                    {
                      label: "Title",
                      cell: (t) => (
                        <span>
                          {t.title}
                          <span className="block text-xs text-muted-foreground">
                            {t.kind} · {t.subject} · {t.className}-{t.section}
                          </span>
                        </span>
                      ),
                      primary: true,
                    },
                    { label: "Details", cell: (t) => t.details },
                    {
                      label: "Marks",
                      cell: (t) =>
                        t.marks[id] === undefined ? "Not marked" : `${t.marks[id]}/${t.fullMarks}`,
                    },
                  ]}
                />
              </Card>
              <div className="grid gap-5 lg:grid-cols-2">
                <Card title="Project & study groups">
                  <DataTable
                    rows={groups}
                    rowKey={(g) => g.id}
                    cols={[
                      { label: "Group", cell: (g) => g.name, primary: true },
                      { label: "Subject", cell: (g) => g.subject },
                      { label: "Topic", cell: (g) => g.topic },
                    ]}
                  />
                </Card>
                <Card title="Extra classes">
                  <DataTable
                    rows={extras}
                    rowKey={(e) => e.id}
                    cols={[
                      { label: "Date", cell: (e) => `${fmtDate(e.date)} · ${e.time}` },
                      { label: "Subject", cell: (e) => e.subject, primary: true },
                      { label: "Note", cell: (e) => e.note },
                    ]}
                  />
                </Card>
              </div>
              <Card title={`Current class routine · ${s.className}-${s.section}`}>
                <DataTable
                  rows={DAYS.flatMap((day) =>
                    (routine?.[day] ?? []).map((slot, index) => ({ day, slot, index })),
                  )}
                  rowKey={(r) => `${r.day}-${r.index}`}
                  cols={[
                    { label: "Day", cell: (r) => r.day },
                    { label: "Period", cell: (r) => r.index + 1 },
                    {
                      label: "Time",
                      cell: (r) => {
                        const p = ast.periods[r.index];
                        return p ? `${p.start}–${p.end}` : "—";
                      },
                    },
                    { label: "Subject", cell: (r) => r.slot.subject, primary: true },
                    { label: "Teacher", cell: (r) => teacherName(r.slot.teacherId) },
                  ]}
                />
              </Card>
              <Card title="Current class weekly plans">
                {weekly.length ? (
                  weekly.map((w) => (
                    <div key={w.id} className="mb-5">
                      <h3 className="mb-2 font-semibold text-primary">
                        {monthLabel(w.month)} · {w.week} · {w.term}
                      </h3>
                      <DataTable
                        rows={w.rows}
                        rowKey={(r) => `${r.day}-${r.subject}`}
                        cols={[
                          {
                            label: "Day / subject",
                            cell: (r) => `${r.day} · ${r.subject}`,
                            primary: true,
                          },
                          {
                            label: "Books / notebooks",
                            cell: (r) => `${r.books} · ${r.notebooks}`,
                          },
                          { label: "Classwork", cell: (r) => r.classwork },
                          { label: "Homework", cell: (r) => r.homework },
                        ]}
                      />
                    </div>
                  ))
                ) : (
                  <Empty />
                )}
              </Card>
            </>
          )}
          {tab === "Exams & Results" && (
            <>
              {TERMS.map((t) => (
                <ReportCard key={t} student={s} term={t} tasks={classTasks} />
              ))}
              {pastResults(id, s.className, s.section, est).map((r) => (
                <PastReportCard
                  key={`${r.term}|${r.className}|${r.section}`}
                  student={{ ...s, ...r }}
                  term={r.term}
                />
              ))}
              <div className="grid gap-5 lg:grid-cols-2">
                <Card title="Promotions">
                  <DataTable
                    rows={est.promotions.filter((p) => p.studentId === id)}
                    rowKey={(p) => p.id}
                    empty="No promotion yet"
                    cols={[
                      { label: "Date", cell: (p) => fmtDate(p.date) },
                      {
                        label: "From → To",
                        cell: (p) =>
                          `${p.from.className}-${p.from.section} (${p.from.session}) → ${p.to.className}-${p.to.section} (${p.to.session})`,
                        primary: true,
                      },
                      {
                        label: "Type",
                        cell: (p) => (
                          <Pill tone={p.type === "Failed" ? "danger" : "success"}>{p.type}</Pill>
                        ),
                      },
                    ]}
                  />
                </Card>
                <Card title="Exam eligibility & passes">
                  <DataTable
                    rows={[
                      ...TERMS.flatMap((t) => {
                        const e = est.eligibility[`${t}|${id}`];
                        return e
                          ? [
                              {
                                k: `e-${t}`,
                                what: `${t} eligibility`,
                                status: e.status,
                                when: e.date,
                              },
                            ]
                          : [];
                      }),
                      ...est.passes
                        .filter((p) => p.studentId === id)
                        .map((p) => ({
                          k: p.id,
                          what: `Temporary pass · ${p.exam} (${fmtDate(p.start)}–${fmtDate(p.end)})`,
                          status: p.status,
                          when: p.start,
                        })),
                    ]}
                    rowKey={(r) => r.k}
                    empty="Nothing recorded"
                    cols={[
                      { label: "Record", cell: (r) => r.what, primary: true },
                      {
                        label: "Status",
                        cell: (r) => (
                          <Pill
                            tone={
                              r.status === "Approved"
                                ? "success"
                                : r.status === "Rejected"
                                  ? "danger"
                                  : "neutral"
                            }
                          >
                            {r.status}
                          </Pill>
                        ),
                      },
                      { label: "Date", cell: (r) => fmtDate(r.when) },
                    ]}
                  />
                </Card>
              </div>
            </>
          )}
          {tab === "Hifz & Arabic" && (
            <Card title="Term & monthly targets">
              <DataTable
                rows={targets}
                rowKey={(t) => `${t.program}-${t.halaqaId}-${t.period}`}
                empty={sprEmpty("No records found")}
                cols={[
                  { label: "Program", cell: (t) => t.program },
                  {
                    label: "Halaqa",
                    cell: (t) => pst.halaqas.find((h) => h.id === t.halaqaId)?.number || t.halaqaId,
                  },
                  {
                    label: "Period",
                    cell: (t) => t.period.replace("term:", "").replace("month:", ""),
                  },
                  { label: "Target", cell: (t) => t.target, primary: true },
                ]}
              />
            </Card>
          )}
          {tab === "Clubs & Library" && (
            <Card title="Library purchases">
              <DataTable
                rows={buys}
                rowKey={(b) => b.id}
                empty={sprEmpty("No records found")}
                cols={[
                  { label: "Date", cell: (b) => fmtDate(b.date) },
                  { label: "Item", cell: (b) => item(b.itemId), primary: true },
                  { label: "Quantity", cell: (b) => b.qty },
                  { label: "Amount", cell: (b) => cash(b.amount) },
                ]}
              />
            </Card>
          )}
          {tab === "Records" && (
            <Card title="Admission-to-exit timeline">
              <Journey rows={lifecycle} />
            </Card>
          )}
        </div>
        {tab === "Overview" && (
          <Card title={`Siblings in school (${siblings.length})`}>
            {siblings.length ? (
              <ul className="divide-y">
                {siblings.map((x) => (
                  <li key={x.id} className="py-3">
                    <Link
                      to="/staff/student/$id"
                      params={{ id: x.id }}
                      className="flex flex-wrap items-center gap-3 text-sm"
                    >
                      <b className="font-mono text-primary">{x.id}</b>
                      <span>
                        {fullName(x)} · {x.className}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty />
            )}
          </Card>
        )}
        <Sheet
          open={!!receipt}
          onOpenChange={(open) => {
            if (!open) setReceipt(null);
          }}
        >
          <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
            <SheetHeader>
              <SheetTitle>Student payment receipt</SheetTitle>
            </SheetHeader>
            {receipt && <Receipt p={receipt} />}
          </SheetContent>
        </Sheet>
      </div>
    </RequirePerm>
  );
}

function KV({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="divide-y text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 py-3">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="min-w-0 font-semibold break-words text-primary">{v || "Not recorded"}</dd>
        </div>
      ))}
    </dl>
  );
}
function Journey({
  rows,
}: {
  rows: { key: string; date: string; title: string; detail: string }[];
}) {
  return (
    <ol className="space-y-4 border-l-2 border-brand/30 pl-4">
      {rows.map((r) => (
        <li key={r.key}>
          <p className="text-xs text-muted-foreground">{fmtDate(r.date)}</p>
          <h4 className="text-sm font-semibold text-primary">{r.title}</h4>
          <p className="text-xs break-words text-muted-foreground">{r.detail}</p>
        </li>
      ))}
    </ol>
  );
}
function Empty() {
  return <p className="py-6 text-center text-sm text-muted-foreground">Nothing recorded yet.</p>;
}

function StudentIncomeCard({ id }: { id: string }) {
  const { rows, failed, retry } = useStudentIncome(id);
  if (!rows)
    return (
      <Card title="Items bought — Student Income">
        <ServerState failed={failed} onRetry={retry} />
      </Card>
    );
  return (
    <Card title={`Items bought — Student Income (${rows.length})`}>
      <DataTable
        rows={rows}
        rowKey={(i) => i.id}
        empty="No items bought"
        cols={[
          { label: "Item", cell: (i) => <b className="text-primary">{i.head}</b>, primary: true },
          { label: "Date", cell: (i) => fmtDate(i.date) },
          { label: "Qty", cell: (i) => i.qty },
          { label: "Amount", cell: (i) => taka(i.amount) },
          {
            label: "Status",
            cell: (i) => (
              <Pill
                tone={
                  i.status === "Approved" ? "success" : i.status === "Rejected" ? "danger" : "brand"
                }
              >
                {i.status}
              </Pill>
            ),
          },
        ]}
      />
    </Card>
  );
}

function StudentTransportCard({ id }: { id: string }) {
  const m = useOps((s) => s.members.find((x) => x.kind === "Student" && x.personId === id));
  const r = useOps((s) => s.routes.find((x) => x.id === m?.routeId));
  return (
    <Card title="Transport route">
      {m && r ? (
        <KV
          rows={[
            ["Route", r.name],
            ["Checkpoint", m.checkpoint || "—"],
            ["Pick-up / drop-off", `${r.pickup} / ${r.drop}`],
            ["Since", fmtDate(m.since)],
          ]}
        />
      ) : (
        <Empty />
      )}
      <BrowserOnly />
    </Card>
  );
}

/** For the two lists that are not on the school server yet. */
function BrowserOnly() {
  return (
    <p className="mt-3 text-xs text-muted-foreground">
      Read from this browser only; not on the school server yet.
    </p>
  );
}

function StudentLeadCard({ id, allowed }: { id: string; allowed: boolean }) {
  return (
    <Card title="Admission enquiry (lead)">
      {allowed ? (
        <LeadSummary id={id} />
      ) : (
        <p className="text-sm text-muted-foreground">Only Front Office staff can see this.</p>
      )}
    </Card>
  );
}

function LeadSummary({ id }: { id: string }) {
  const { data, failed, retry } = useStudentLead(id);
  if (!data) return <ServerState failed={failed} onRetry={retry} />;
  const lead = data.lead;
  return (
    <>
      {lead ? (
        <>
          <KV
            rows={[
              ["Lead", lead.id],
              ["Source", `${lead.source}${lead.campaign ? ` · ${lead.campaign}` : ""}`],
              ["First contact", fmtDate(dateOf(lead.createdAt))],
              ["Calls & messages", String(lead.contacts)],
            ]}
          />
        </>
      ) : (
        <Empty />
      )}
    </>
  );
}
