// Shared building blocks for Exams & Results pages (same pattern as Academics).
import { useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Award, ClipboardCheck, Users } from "lucide-react";
import { ModulePage } from "./ModulePage";
import { Card, Pill, StatCard } from "./ui";
import { FilterSelect, inputCls } from "./forms";
import { StudentIdLink } from "./StudentId";
import { PickFirst, useClassPicker, useClassStudents } from "./academics-ui";
import { TERMS } from "@/lib/academic-store";
import { useAcademics } from "@/lib/academic-setup-client";
import { useClassTasks } from "@/lib/academic-tasks-client";
import { fullName, type StudentRec } from "@/lib/student-store";
import { blankedMarks, rKey, termResult, useExams, type CourseTask } from "@/lib/exam-store";

export function ExamsPage(props: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <ModulePage perm="module.exams" section="exams" sectionLabel="Exams & Results" {...props} />
  );
}

/** Subjects of a class that count in exams (approved + exam eligible in Class & Subject). */
export function useExamSubjects(cls: string) {
  const subs = useAcademics((s) => s.subjects);
  return useMemo(
    () =>
      subs.filter((x) => x.approved && x.examEligible && x.className === cls).map((x) => x.name),
    [subs, cls],
  );
}

/** Term + school type + class + section filter. */
export function useTermClass(withSubject = false) {
  const [term, setTerm] = useState<string>(TERMS[0]);
  const pick = useClassPicker();
  const subjects = useExamSubjects(pick.cls);
  const [subject, setSubject] = useState("");
  const sub = subjects.includes(subject) ? subject : "";
  const ui = (
    <Card>
      <div className="space-y-2">
        <div className="grid gap-2 sm:grid-cols-3">
          <FilterSelect value={term} onChange={setTerm} options={TERMS} placeholder="Select term" />
          {withSubject && (
            <FilterSelect
              value={sub}
              onChange={setSubject}
              options={subjects}
              placeholder="Select subject"
            />
          )}
        </div>
        {pick.ui}
      </div>
    </Card>
  );
  return {
    term,
    cls: pick.cls,
    sec: pick.sec,
    subject: sub,
    subjects,
    ui,
    ready: pick.ready && Boolean(term) && (!withSubject || Boolean(sub)),
  };
}

/** Number entry for every student of a class; validates 0…outOf before saving. */
export function MarkEntry({
  title,
  outOf,
  cls,
  sec,
  initial,
  onSave,
}: {
  title: string;
  outOf: number;
  cls: string;
  sec: string;
  initial: Record<string, number>;
  /** Returns an error message to show, or null when saved. */
  onSave: (m: Record<string, number>) => string | null | Promise<string | null>;
}) {
  const students = useClassStudents(cls, sec);
  const [marks, setMarks] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(initial).map(([k, n]) => [k, String(n)])),
  );
  // Student IDs that have a mark on the server, including ones saved since this sheet opened.
  const saved = useRef(new Set(Object.keys(initial)));
  const vals = Object.values(marks)
    .filter((x) => x.trim() !== "")
    .map(Number)
    .filter(Number.isFinite);
  const avg = vals.length
    ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10
    : 0;
  const save = async () => {
    const blank = blankedMarks(saved.current, marks);
    if (blank.length)
      return void toast.error(`A saved mark cannot be left empty: ${blank.join(", ")}`);
    const out: Record<string, number> = {};
    for (const [id, raw] of Object.entries(marks)) {
      if (raw.trim() === "") continue;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0 || n > outOf)
        return void toast.error(`Marks must be between 0 and ${outOf}`);
      out[id] = Math.round(n * 10) / 10;
    }
    const error = await onSave(out);
    if (error) return void toast.error(error);
    for (const id of Object.keys(out)) saved.current.add(id);
    toast.success("Marks saved");
  };
  if (!students.length) return <PickFirst what="a class with active students" />;
  return (
    <Card title={`${title} (out of ${outOf})`}>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <StatCard icon={Users} label="Students" value={String(students.length)} />
        <StatCard
          icon={ClipboardCheck}
          label="Entered"
          value={`${vals.length}/${students.length}`}
          tone="success"
        />
        <StatCard icon={Award} label="Class average" value={String(avg)} tone="brand" />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {students.map((s) => (
          <label
            key={s.id}
            className="flex items-center justify-between gap-3 rounded-2xl border px-3 py-2 text-sm"
          >
            <span className="min-w-0">
              <span className="block truncate font-semibold text-primary">{fullName(s)}</span>
              <span className="text-xs text-muted-foreground">{s.id}</span>
            </span>
            <input
              inputMode="decimal"
              value={marks[s.id] ?? ""}
              onChange={(e) => setMarks((m) => ({ ...m, [s.id]: e.target.value.slice(0, 5) }))}
              aria-label={`Marks for ${fullName(s)}`}
              className={`${inputCls} w-24 text-center`}
            />
          </label>
        ))}
      </div>
      <div className="mt-4">
        <button
          type="button"
          onClick={save}
          className="h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground"
        >
          Save marks
        </button>
      </div>
    </Card>
  );
}

const fmt = (n: number | null) => (n === null ? "—" : String(Math.round(n * 10) / 10));

/** Report card of a class the student has since left, with that class's own coursework. */
export function PastReportCard({ student, term }: { student: StudentRec; term: string }) {
  const tasks = useClassTasks(student.className, student.section, true);
  return <ReportCard student={student} term={term} tasks={tasks} />;
}

/** Printable term report card for one student (used by Term Report and the student record). */
export function ReportCard({
  student,
  term,
  tasks,
}: {
  student: StudentRec;
  term: string;
  tasks: readonly CourseTask[];
}) {
  const subs = useExamSubjects(student.className);
  const ex = useExams((s) => s);
  const r = termResult(term, student.id, student.className, student.section, subs, tasks, ex);
  const beh = ex.behaviour[rKey(term, student.className, student.section)]?.[student.id];
  const published = ex.published[rKey(term, student.className, student.section)];
  return (
    <div className="report-card break-inside-avoid overflow-hidden rounded-3xl border bg-card print:break-after-page">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-primary px-5 py-4 text-primary-foreground">
        <div>
          <p className="text-xs font-semibold tracking-widest uppercase opacity-80">
            ROOH International School
          </p>
          <p className="text-lg font-bold">{term} Report Card</p>
        </div>
        <Pill tone={published ? "success" : "neutral"}>{published ? "Published" : "Draft"}</Pill>
      </div>
      <div className="grid gap-1 px-5 py-4 text-sm sm:grid-cols-2">
        <p>
          <span className="text-muted-foreground">Student ID: </span>
          <StudentIdLink id={student.id} />
        </p>
        <p>
          <span className="text-muted-foreground">Name: </span>
          <b className="text-primary">{fullName(student)}</b>
        </p>
        <p>
          <span className="text-muted-foreground">Class: </span>
          {student.className} - {student.section}
        </p>
        <p>
          <span className="text-muted-foreground">Session: </span>
          {student.session}
        </p>
      </div>
      <div className="overflow-x-auto px-5">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2">Subject</th>
              <th>Term exam</th>
              <th>CT %</th>
              <th>CW %</th>
              <th>HW %</th>
              <th>Total</th>
              <th>Grade</th>
              <th>Point</th>
            </tr>
          </thead>
          <tbody>
            {r.rows.map((x) => (
              <tr key={x.subject} className="border-b last:border-0">
                <td className="py-2 font-semibold text-primary">{x.subject}</td>
                <td>{fmt(x.exam)}</td>
                <td>{fmt(x.ct)}</td>
                <td>{fmt(x.cw)}</td>
                <td>{fmt(x.hw)}</td>
                <td className="font-semibold">{x.complete ? x.total : "—"}</td>
                <td>
                  {x.complete ? (
                    <Pill tone={x.point === 0 ? "danger" : "brand"}>{x.grade}</Pill>
                  ) : (
                    "—"
                  )}
                </td>
                <td>{x.complete ? x.point : "—"}</td>
              </tr>
            ))}
            {!r.rows.length && (
              <tr>
                <td colSpan={8} className="py-6 text-center text-muted-foreground">
                  No exam subjects set for this class.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 p-5 sm:grid-cols-3">
        <div className="rounded-2xl bg-muted p-3">
          <p className="text-xs text-muted-foreground">Average</p>
          <p className="text-xl font-bold text-primary">{r.avg}%</p>
        </div>
        <div className="rounded-2xl bg-muted p-3">
          <p className="text-xs text-muted-foreground">GPA</p>
          <p className="text-xl font-bold text-primary">{r.gpa.toFixed(2)}</p>
        </div>
        <div className="rounded-2xl bg-brand/10 p-3">
          <p className="text-xs text-muted-foreground">Overall grade</p>
          <p className="text-xl font-bold text-brand">
            {r.grade}
            {!r.complete && (
              <span className="ml-2 text-xs font-medium text-muted-foreground">
                (marks pending)
              </span>
            )}
          </p>
        </div>
      </div>
      {beh && (
        <div className="grid gap-1 border-t px-5 py-4 text-sm sm:grid-cols-4">
          {(["punctuality", "behavior", "cleanliness", "handwriting"] as const).map((k) => (
            <p key={k}>
              <span className="text-muted-foreground capitalize">
                {k === "behavior" ? "Class behaviour" : k}:{" "}
              </span>
              {beh[k] || "—"}
            </p>
          ))}
          {beh.comments && (
            <p className="sm:col-span-4">
              <span className="text-muted-foreground">Teacher's comment: </span>
              {beh.comments}
            </p>
          )}
        </div>
      )}
      <div className="hidden justify-between px-5 pt-10 pb-5 text-xs print:flex">
        <span>Class Teacher</span>
        <span>Co-ordinator</span>
        <span>Principal</span>
      </div>
    </div>
  );
}
