import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Card, Pill } from "@/components/app/ui";
import { ExamsPage, useTermClass } from "@/components/app/exams-ui";
import { PickFirst, useClassStudents } from "@/components/app/academics-ui";
import { PrintBtn, inputCls } from "@/components/app/forms";
import type { Term } from "@/lib/academic-rules";
import { fullName } from "@/lib/student-store";
import { fetchEligibility, fetchPasses } from "@/lib/exam-config-client";
import { today } from "@/lib/dates";
import { printPad } from "@/lib/print-pad";

const RULES = [
  "Bring this admit card to every exam.",
  "Reach the exam hall 15 minutes early.",
  "No mobile phone or notes in the hall.",
  "Any unfair means cancels the paper.",
];

export const Route = createFileRoute("/staff/exams/admit-card")({
  head: () => ({
    meta: [{ title: "Admit Card Generate — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: AdmitCards,
});

function AdmitCards() {
  const f = useTermClass();
  const [exam, setExam] = useState("");
  const [all, setAll] = useState(false);
  // Eligibility and temporary passes come from the server; the cache is not read here.
  const [access, setAccess] = useState<{
    term: string;
    eligible: Record<string, boolean>;
    passes: Record<string, boolean>;
  } | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([fetchEligibility(f.term as Term), fetchPasses()]).then(([elig, passes]) => {
      if (!live) return;
      const on = today();
      const eligible: Record<string, boolean> = {};
      for (const [id, st] of Object.entries(elig ?? {})) if (st === "Approved") eligible[id] = true;
      const pass: Record<string, boolean> = {};
      for (const p of passes ?? [])
        if (p.term === f.term && p.status === "Approved" && p.startDate <= on && on <= p.endDate)
          pass[p.studentId] = true;
      setAccess({ term: f.term, eligible, passes: pass });
    });
    return () => {
      live = false;
    };
  }, [f.term]);
  const canSitNow = (id: string): "Eligible" | "Temporary pass" | null => {
    if (!access || access.term !== f.term) return null;
    if (access.eligible[id]) return "Eligible";
    if (access.passes[id]) return "Temporary pass";
    return null;
  };
  const students = useClassStudents(f.cls, f.sec);
  const rows = students.map((s) => ({ s, ok: canSitNow(s.id) })).filter((x) => all || x.ok);
  return (
    <ExamsPage
      title="Admit Card Generate"
      subtitle="Printable admit cards for eligible students or those with a temporary pass."
      action={<PrintBtn label="Print cards" />}
    >
      {rows.length > 0 && (
        <div className="flex justify-end print:hidden">
          <button
            type="button"
            className="rounded-full border px-4 py-2 text-sm font-semibold"
            onClick={() =>
              printPad({
                title: `Admit Card — ${exam || f.term}`,
                subtitle: `${f.cls} ${f.sec} · ${rows.length} students`,
                tables: [
                  [
                    ["Student ID", "Name", "Class", "Session", "Status"],
                    ...rows.map(({ s, ok }) => [
                      s.id,
                      fullName(s),
                      `${s.className} - ${s.section}`,
                      s.session,
                      ok ? "Eligible" : "Not eligible",
                    ]),
                  ],
                  [["Exam rules"], ...RULES.map((r) => [r])],
                ],
                signatures: ["Class Teacher", "Exam Controller", "Principal"],
              })
            }
          >
            Print on school pad
          </button>
        </div>
      )}
      {f.ui}
      <Card>
        <div className="flex flex-wrap items-center gap-3 print:hidden">
          <input
            value={exam}
            onChange={(e) => setExam(e.target.value.slice(0, 80))}
            placeholder={`Examination name (e.g. ${f.term} 2026)`}
            className={`${inputCls} sm:w-80`}
            aria-label="Examination name"
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={all}
              onChange={(e) => setAll(e.target.checked)}
              className="size-4 accent-brand"
            />{" "}
            Include students not yet eligible
          </label>
        </div>
      </Card>
      {!f.ready ? (
        <PickFirst />
      ) : !rows.length ? (
        <PickFirst what="students approved in Exam Eligibility" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 print:grid-cols-2">
          {rows.map(({ s, ok }) => (
            <div
              key={s.id}
              className="break-inside-avoid overflow-hidden rounded-3xl border bg-card"
            >
              <div className="bg-primary px-4 py-3 text-primary-foreground">
                <p className="text-[10px] font-semibold tracking-widest uppercase opacity-80">
                  ROOH International School
                </p>
                <p className="font-bold">Admit Card · {exam || f.term}</p>
              </div>
              <div className="space-y-1 p-4 text-sm">
                <p className="font-mono text-lg font-bold text-brand">{s.id}</p>
                <p>
                  <b className="text-primary">{fullName(s)}</b>
                </p>
                <p className="text-muted-foreground">
                  {s.className} - {s.section} · Session {s.session}
                </p>
                <div className="flex items-center justify-between pt-6 text-xs">
                  <Pill tone={ok ? "success" : "danger"}>{ok ?? "Not eligible"}</Pill>
                  <span className="border-t px-4 pt-1">Principal</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </ExamsPage>
  );
}
