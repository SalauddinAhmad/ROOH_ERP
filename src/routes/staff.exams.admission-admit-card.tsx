import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Card, Pill } from "@/components/app/ui";
import { ExamsPage } from "@/components/app/exams-ui";
import { PickFirst } from "@/components/app/academics-ui";
import { FilterSelect, PrintBtn, inputCls } from "@/components/app/forms";
import { CLASSES, CURRENT_SESSION, SESSIONS, fullName, useStudents } from "@/lib/student-store";

export const Route = createFileRoute("/staff/exams/admission-admit-card")({
  head: () => ({
    meta: [{ title: "Admission Admit Card — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: AdmissionAdmit,
});

function AdmissionAdmit() {
  const [session, setSession] = useState<string>(CURRENT_SESSION),
    [cls, setCls] = useState(""),
    [when, setWhen] = useState("");
  const apps = useStudents((s) => s.applicants).filter(
    (a) => a.session === session && (!cls || a.classFor === cls) && a.status === "Pending",
  );
  return (
    <ExamsPage
      title="Admission Admit Card"
      subtitle="Admit cards for applicants sitting the admission test."
      action={<PrintBtn label="Print cards" />}
    >
      <Card>
        <div className="grid gap-2 sm:grid-cols-3 print:hidden">
          <FilterSelect
            value={session}
            onChange={setSession}
            options={SESSIONS}
            placeholder="Session"
          />
          <FilterSelect value={cls} onChange={setCls} options={CLASSES} placeholder="All classes" />
          <input
            value={when}
            onChange={(e) => setWhen(e.target.value.slice(0, 60))}
            placeholder="Examination time & date"
            className={inputCls}
            aria-label="Examination time and date"
          />
        </div>
      </Card>
      {!apps.length ? (
        <PickFirst what="a session with pending applicants" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
          {apps.map((a) => (
            <div
              key={a.formNo}
              className="break-inside-avoid overflow-hidden rounded-3xl border bg-card"
            >
              <div className="bg-brand px-4 py-3 text-brand-foreground">
                <p className="text-[10px] font-semibold tracking-widest uppercase opacity-80">
                  ROOH International School
                </p>
                <p className="font-bold">Admission Test Admit Card</p>
              </div>
              <div className="space-y-1 p-4 text-sm">
                <p className="font-mono text-lg font-bold text-primary">Form {a.formNo}</p>
                <p>
                  <b className="text-primary">{fullName(a)}</b>
                </p>
                <p className="text-muted-foreground">
                  Applying for {a.classFor} · {a.session}
                </p>
                <p>
                  Exam: <b>{when || "To be announced"}</b>
                </p>
                <div className="flex items-center justify-between pt-6 text-xs">
                  <Pill tone="brand">Applicant</Pill>
                  <span className="border-t px-4 pt-1">Admission Office</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </ExamsPage>
  );
}
