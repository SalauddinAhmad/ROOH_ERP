import { createFileRoute } from "@tanstack/react-router";
import { refreshStaffExams } from "@/lib/exam-snapshot-client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, Pill } from "@/components/app/ui";
import { ExamsPage, useExamSubjects } from "@/components/app/exams-ui";
import { examSubjectsProblem } from "@/lib/academic-setup-rules";
import {
  PickFirst,
  StudentChips,
  useClassPicker,
  useClassStudents,
} from "@/components/app/academics-ui";
import { FilterSelect } from "@/components/app/forms";
import { CLASSES, SECTIONS_LIST, SESSIONS } from "@/lib/student-store";
import { TERMS } from "@/lib/academic-store";
import { PROMOTION_TYPES, termResult, useExams } from "@/lib/exam-store";
import { promoteStudents } from "@/lib/exam-config-client";
import { useClassTasks } from "@/lib/academic-tasks-client";

export const Route = createFileRoute("/staff/exams/promotion")({
  ssr: false,
  loader: () => refreshStaffExams(),
  head: () => ({
    meta: [{ title: "Student Promotion — ROOH ERP" }, { name: "robots", content: "noindex" }],
  }),
  component: Promotion,
});

function Promotion() {
  const pick = useClassPicker();
  const students = useClassStudents(pick.cls, pick.sec);
  const subs = useExamSubjects(pick.cls);
  const ex = useExams((s) => s);
  const tasks = useClassTasks(pick.cls, pick.sec, pick.ready);
  const next = CLASSES[CLASSES.indexOf(pick.cls as (typeof CLASSES)[number]) + 1] ?? "";
  const [toSession, setToSession] = useState(""),
    [toClass, setToClass] = useState(""),
    [toSec, setToSec] = useState(""),
    [type, setType] = useState<string>("Passed");
  const [sel, setSel] = useState<string[]>([]),
    [sure, setSure] = useState(false);
  // A selection belongs to one class and section only.
  useEffect(() => {
    setSel([]);
    setSure(false);
  }, [pick.cls, pick.sec]);
  const final = TERMS[TERMS.length - 1]!;
  const selectPassed = () => {
    const problem = examSubjectsProblem(subs);
    if (problem) return void toast.error(problem);
    setSel(
      students
        .filter((s) => {
          const r = termResult(final, s.id, pick.cls, pick.sec, subs, tasks, ex);
          return r.complete && !r.failed;
        })
        .map((s) => s.id),
    );
  };
  const submit = async () => {
    if (!sel.length) return void toast.error("Select at least one student");
    const cls = type === "Failed" ? pick.cls : toClass || next;
    const sec = type === "Failed" ? pick.sec : toSec || pick.sec;
    if (!toSession || !cls || !sec)
      return void toast.error("Choose the session, class and section to promote to");
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    const r = await promoteStudents({
      studentIds: sel,
      toSession,
      toClass: cls,
      toSection: sec,
      promotionType: type as "Passed" | "Failed" | "Conditional",
    });
    if (!r.ok) return void toast.error(r.message);
    const n = r.moved ?? 0;
    if (r.skipped)
      toast.warning(
        `${r.skipped} skipped: already in ${toSession} or a later session, or already promoted`,
      );
    if (!n) return;
    toast.success(`${n} student${n === 1 ? "" : "s"} moved to ${cls} - ${sec} (${toSession})`);
    setSel([]);
    setSure(false);
  };
  return (
    <ExamsPage
      title="Student Promotion"
      subtitle="Move students to the next session and class. Each move is kept on the Student ID's record."
    >
      <Card title="From">{pick.ui}</Card>
      {!pick.ready ? (
        <PickFirst />
      ) : (
        <>
          <Card title="Promote to">
            <div className="grid gap-2 sm:grid-cols-4">
              <FilterSelect
                value={toSession}
                onChange={setToSession}
                options={SESSIONS}
                placeholder="Session"
              />
              <FilterSelect
                value={toClass}
                onChange={setToClass}
                options={CLASSES}
                placeholder={next ? `Class (${next})` : "Class"}
              />
              <FilterSelect
                value={toSec}
                onChange={setToSec}
                options={SECTIONS_LIST}
                placeholder={`Section (${pick.sec})`}
              />
              <FilterSelect
                value={type}
                onChange={setType}
                options={PROMOTION_TYPES}
                placeholder="Promotion type"
              />
            </div>
            {type === "Failed" && (
              <p className="mt-2 text-xs text-muted-foreground">
                Failed students stay in {pick.cls} - {pick.sec} for the new session.
              </p>
            )}
          </Card>
          <Card
            title={`Students (${sel.length}/${students.length} selected)`}
            action={
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={selectPassed}
                  className="h-9 rounded-xl border px-3 text-xs font-semibold text-primary"
                >
                  Select passed in {final}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSel(sel.length === students.length ? [] : students.map((s) => s.id))
                  }
                  className="h-9 rounded-xl border px-3 text-xs font-semibold text-primary"
                >
                  {sel.length === students.length ? "Clear" : "Select all"}
                </button>
              </div>
            }
          >
            <StudentChips
              students={students}
              selected={sel}
              onToggle={(id) =>
                setSel((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]))
              }
            />
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={sure}
                  onChange={(e) => setSure(e.target.checked)}
                  className="size-4 accent-brand"
                />{" "}
                Are you sure to submit?
              </label>
              <button
                type="button"
                onClick={submit}
                className="h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground"
              >
                Promote
              </button>
              <Pill tone="neutral">{type}</Pill>
            </div>
          </Card>
        </>
      )}
    </ExamsPage>
  );
}
