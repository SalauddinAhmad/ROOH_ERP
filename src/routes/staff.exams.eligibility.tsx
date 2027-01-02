import { createFileRoute } from "@tanstack/react-router";
import { refreshStaffExams } from "@/lib/exam-snapshot-client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, Pill } from "@/components/app/ui";
import { ExamsPage, useTermClass } from "@/components/app/exams-ui";
import { PickFirst, useClassStudents } from "@/components/app/academics-ui";
import { DataTable, GhostBtn, SearchBar, matches } from "@/components/app/forms";
import { StudentIdLink } from "@/components/app/StudentId";
import { fullName } from "@/lib/student-store";
import type { Approval } from "@/lib/exam-store";
import {
  fetchDueFlags,
  fetchEligibility,
  setEligibility,
  type DueFlags,
} from "@/lib/exam-config-client";
import type { Term } from "@/lib/academic-rules";

export const Route = createFileRoute("/staff/exams/eligibility")({
  ssr: false,
  loader: () => refreshStaffExams(),
  head: () => ({
    meta: [{ title: "Exam Eligibility — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: Eligibility,
});

function Eligibility() {
  const f = useTermClass();
  const [q, setQ] = useState("");
  // Decisions come from the server; the list shows nothing as decided until they arrive.
  const [el, setEl] = useState<{ term: string; map: Record<string, Approval> | null } | null>(null);
  useEffect(() => {
    if (!f.ready) return;
    let alive = true;
    void fetchEligibility(f.term as Term).then((m) => {
      if (alive) setEl({ term: f.term, map: m as Record<string, Approval> | null });
    });
    return () => {
      alive = false;
    };
  }, [f.ready, f.term]);
  const failed = el?.term === f.term && !el.map;
  const decisions = (el?.term === f.term ? el.map : null) ?? {};
  const roster = useClassStudents(f.cls, f.sec);
  const students = roster.filter((s) => matches(q, s.id, fullName(s)));
  // Clear or due comes from the server without amounts. Until it answers, nobody counts as clear.
  const idList = roster.map((s) => s.id).join("\n");
  const [due, setDue] = useState<{ ids: string; flags: DueFlags | null } | null>(null);
  useEffect(() => {
    if (!idList) return;
    let alive = true;
    void fetchDueFlags(idList.split("\n")).then((flags) => {
      if (alive) setDue({ ids: idList, flags });
    });
    return () => {
      alive = false;
    };
  }, [idList]);
  const flags = due?.ids === idList ? due.flags : null;
  const duesFailed = due?.ids === idList && !due.flags;
  const clear = students.filter((s) => flags?.[s.id] === "clear").map((s) => s.id);
  const decide = async (ids: string[], status: "Approved" | "Rejected") => {
    if (!ids.length) return void toast.error("Nobody to update");
    const r = await setEligibility(f.term as Term, ids, status);
    if (!r.ok) return void toast.error(r.message);
    setEl((cur) => ({
      term: f.term,
      map: {
        ...(cur?.term === f.term ? cur.map : null),
        ...Object.fromEntries(ids.map((id) => [id, status])),
      },
    }));
    toast.success(`${ids.length} updated`);
  };
  return (
    <ExamsPage
      title="Exam Eligibility"
      subtitle="Approve who can sit the exam. Fee dues are shown to help decide; a temporary pass can override."
    >
      {f.ui}
      {!f.ready ? (
        <PickFirst />
      ) : (
        <Card
          title={`${f.term} · ${f.cls} - ${f.sec}`}
          action={
            <button
              type="button"
              onClick={() => decide(clear, "Approved")}
              disabled={!flags}
              className="h-10 rounded-xl bg-brand px-4 text-xs font-semibold text-brand-foreground disabled:opacity-50"
            >
              Approve all with no dues ({flags ? clear.length : "—"})
            </button>
          }
        >
          {failed && (
            <p className="mb-4 text-sm text-destructive">
              Could not load the saved decisions. Check your connection and reload the page.
            </p>
          )}
          {duesFailed && (
            <p className="mb-4 text-sm text-destructive">
              Could not check fee dues. Nobody is shown as clear. Reload the page to try again.
            </p>
          )}
          <div className="mb-4">
            <SearchBar value={q} onChange={setQ} placeholder="Search student…" />
          </div>
          <DataTable
            rowKey={(s) => s.id}
            rows={students}
            empty="No active students"
            cols={[
              { label: "Student ID", cell: (s) => <StudentIdLink id={s.id} /> },
              { label: "Name", cell: (s) => fullName(s), primary: true },
              {
                label: "Fee due",
                cell: (s) => {
                  const flag = flags?.[s.id];
                  if (!flag)
                    return <Pill tone="neutral">{!flags && !duesFailed ? "Checking…" : "—"}</Pill>;
                  return (
                    <Pill tone={flag === "due" ? "danger" : "success"}>
                      {flag === "due" ? "Due" : "Clear"}
                    </Pill>
                  );
                },
              },
              {
                label: "Status",
                cell: (s) => {
                  const e = decisions[s.id] ? { status: decisions[s.id] } : undefined;
                  return (
                    <Pill
                      tone={
                        e?.status === "Approved"
                          ? "success"
                          : e?.status === "Rejected"
                            ? "danger"
                            : "neutral"
                      }
                    >
                      {e?.status ?? (failed ? "—" : "Not decided")}
                    </Pill>
                  );
                },
              },
              {
                label: "Action",
                cell: (s) => (
                  <div className="flex gap-1">
                    <GhostBtn tone="success" onClick={() => decide([s.id], "Approved")}>
                      Approve
                    </GhostBtn>
                    <GhostBtn tone="danger" onClick={() => decide([s.id], "Rejected")}>
                      Reject
                    </GhostBtn>
                  </div>
                ),
              },
            ]}
          />
        </Card>
      )}
    </ExamsPage>
  );
}
