// Shared UI for the HR Evaluation pages (360° forms and student feedback).
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { ClipboardCheck, Eye, Star, Trash2, Users } from "lucide-react";
import { Card, Pill, StatCard } from "./ui";
import { DataTable, FilterSelect, GhostBtn, inputCls } from "./forms";
import { DateField } from "./DateField";
import { EmpCell, HRPage, MonthSelect } from "./hr-ui";
import {
  btn,
  HRData,
  lbl,
  ratingTone,
  Sel,
  staffName,
  staffOptions,
  statusTone,
  useDepts,
  useSave,
} from "./talent-shared";
import { useEmployee } from "@/lib/session";
import { CLASSES } from "@/lib/student-store";
import { monthLabel } from "@/lib/fee-store";
import { fmtDate } from "@/lib/portal-data";
import { talent } from "@/lib/talent-client";
import {
  canDecideEvaluation,
  EVAL_FORMS,
  evalScore,
  FEEDBACK_SECTIONS,
  FEEDBACK_TERMS,
  FEEDBACK_TYPES,
  fileProblem,
  RATINGS,
  scoreBand,
  type EvalKind,
  type EvalLine,
  type Evaluation,
  type Rating,
  type TalentData,
} from "@/lib/talent-rules";
import { today } from "@/lib/dates";

function RatingRow({ line, onChange }: { line: EvalLine; onChange: (l: EvalLine) => void }) {
  return (
    <div className="space-y-2 rounded-2xl border p-3">
      <p className="text-sm font-semibold text-primary">{line.criterion}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {RATINGS.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={line.rating === r}
            onClick={() => onChange({ ...line, rating: r })}
            className={`min-h-11 rounded-xl border text-sm font-semibold transition ${line.rating === r ? "border-brand bg-brand text-brand-foreground" : "text-primary hover:bg-muted"}`}
          >
            {r}
          </button>
        ))}
      </div>
      <input
        value={line.comment}
        onChange={(e) => onChange({ ...line, comment: e.target.value.slice(0, 200) })}
        placeholder="Comment (optional)"
        aria-label={`${line.criterion} comment`}
        className={inputCls}
      />
    </div>
  );
}

function EvalView({
  e,
  name,
  onClose,
}: {
  e: Evaluation;
  name: ReturnType<typeof staffName>;
  onClose: () => void;
}) {
  const p = e.score;
  return (
    <Card
      title={`${e.id} · ${EVAL_FORMS[e.kind].label}`}
      action={<GhostBtn onClick={onClose}>Close</GhostBtn>}
    >
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <div>
          <p className="text-xs text-muted-foreground">Employee</p>
          <EmpCell e={name(e.targetId)} />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Evaluated by</p>
          <EmpCell e={name(e.byId)} />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Month</p>
          <b className="text-primary">{monthLabel(e.month)}</b>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Score</p>
          <b className="text-2xl text-brand">{p}%</b>{" "}
          <Pill tone={ratingTone(scoreBand(p))}>{scoreBand(p)}</Pill>
        </div>
      </div>
      <ul className="divide-y">
        {e.lines.map((l) => (
          <li key={l.criterion} className="flex items-start justify-between gap-3 py-2 text-sm">
            <span>
              {l.criterion}
              {l.comment && (
                <span className="block text-xs text-muted-foreground">{l.comment}</span>
              )}
            </span>
            <Pill tone={ratingTone(l.rating)}>{l.rating}</Pill>
          </li>
        ))}
      </ul>
      {e.comment && <p className="mt-3 rounded-xl bg-muted p-3 text-sm">{e.comment}</p>}
    </Card>
  );
}

export function EvaluationPage({ kind }: { kind: EvalKind }) {
  const cfg = EVAL_FORMS[kind];
  return (
    <HRPage
      title={cfg.label}
      subtitle={`${cfg.by} rates each ${cfg.target.toLowerCase()} on fixed criteria. Excellent 4 · Good 3 · Fair 2 · Poor 1.`}
    >
      <HRData>{(data) => <Evaluations kind={kind} data={data} />}</HRData>
    </HRPage>
  );
}

function Evaluations({ kind, data }: { kind: EvalKind; data: TalentData }) {
  const cfg = EVAL_FORMS[kind];
  const me = useEmployee();
  const { busy, save } = useSave();
  const list = useMemo(() => data.evaluations.filter((e) => e.kind === kind), [data, kind]);
  const name = staffName(data.staff);
  const targets = data.staff.filter((e) =>
    kind === "admin-hr" ? e.employeeType !== "Academic" : e.employeeType === "Academic",
  );
  const fresh = () =>
    cfg.criteria.map((c) => ({ criterion: c, rating: "Good" as Rating, comment: "" }));
  const [target, setTarget] = useState(""),
    [month, setMonth] = useState(today().slice(0, 7)),
    [share, setShare] = useState(today());
  const [lines, setLines] = useState<EvalLine[]>(fresh),
    [comment, setComment] = useState(""),
    [view, setView] = useState<Evaluation | null>(null),
    [q, setQ] = useState("");
  const live = evalScore(lines);
  const decide = (id: string, approval: "Approved" | "Rejected") =>
    void save(() => talent.decideEvaluation(id, approval), `Evaluation ${approval.toLowerCase()}`);
  const submit = async () => {
    if (!me) return;
    if (!target) return void toast.error("Choose the employee to evaluate");
    const saved = await save(
      () =>
        talent.submitEvaluation({
          kind,
          targetId: target,
          month,
          shareDate: share,
          lines,
          comment: comment.trim(),
        }),
      "Evaluation saved",
    );
    if (!saved) return;
    setTarget("");
    setLines(fresh());
    setComment("");
  };
  const rows = list.filter((e) =>
    `${e.id} ${e.targetId} ${name(e.targetId).name}`.toLowerCase().includes(q.toLowerCase()),
  );
  const avg = list.length ? Math.round(list.reduce((a, e) => a + e.score, 0) / list.length) : 0;
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={ClipboardCheck} label="Evaluations" value={String(list.length)} />
        <StatCard
          icon={Star}
          label="Average score"
          value={`${avg}%`}
          sub={list.length ? scoreBand(avg) : "—"}
          tone="brand"
        />
        <StatCard
          icon={Users}
          label="This month"
          value={String(list.filter((e) => e.month === today().slice(0, 7)).length)}
        />
      </div>
      {view && <EvalView e={view} name={name} onClose={() => setView(null)} />}
      <Card
        title="New evaluation"
        action={
          <span className="text-sm font-semibold text-muted-foreground">
            Live score <b className="text-lg text-brand">{live}%</b>
          </span>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Sel
              label={cfg.target}
              value={target}
              onChange={setTarget}
              options={staffOptions(targets)}
              placeholder={`Select ${cfg.target.toLowerCase()}`}
            />
            <div className="flex flex-col gap-1.5 text-xs font-semibold text-muted-foreground">
              Evaluation month
              <MonthSelect value={month} onChange={setMonth} />
            </div>
            <DateField label="Expected share date" value={share} onChange={setShare} />
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            {lines.map((l, i) => (
              <RatingRow
                key={l.criterion}
                line={l}
                onChange={(n) => setLines((x) => x.map((y, j) => (j === i ? n : y)))}
              />
            ))}
          </div>
          <label className={lbl}>
            Overall comment
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, 500))}
              rows={3}
              className={`${inputCls} h-auto py-2`}
            />
          </label>
          <button type="button" onClick={() => void submit()} disabled={busy} className={btn}>
            Submit evaluation
          </button>
        </div>
      </Card>
      <Card
        title={`Evaluations (${list.length})`}
        action={
          <input
            value={q}
            onChange={(e) => setQ(e.target.value.slice(0, 40))}
            placeholder="Search…"
            aria-label="Search evaluations"
            className={`${inputCls} w-48`}
          />
        }
      >
        <DataTable
          rowKey={(e) => e.id}
          rows={rows}
          empty="No evaluation yet"
          cols={[
            { label: "Form ID", cell: (e) => <span className="font-mono text-xs">{e.id}</span> },
            { label: "Employee", cell: (e) => <EmpCell e={name(e.targetId)} />, primary: true },
            {
              label: "Department",
              cell: (e) => data.staff.find((x) => x.id === e.targetId)?.department || "—",
            },
            { label: "Evaluation By", cell: (e) => name(e.byId).name },
            { label: "Month", cell: (e) => monthLabel(e.month) },
            {
              label: "Score",
              cell: (e) => (
                <Pill tone={ratingTone(scoreBand(e.score))}>
                  {e.score}% · {scoreBand(e.score)}
                </Pill>
              ),
            },
            ...(kind === "admin-hr"
              ? [
                  {
                    label: "Share date",
                    cell: (e: Evaluation) => (e.shareDate ? fmtDate(e.shareDate) : "—"),
                  },
                  {
                    label: "Principal Approval",
                    cell: (e: Evaluation) =>
                      e.approval === "Pending" &&
                      canDecideEvaluation(me?.role ?? "") &&
                      e.byId !== me?.id &&
                      e.targetId !== me?.id ? (
                        <span className="flex gap-1">
                          <GhostBtn tone="success" onClick={() => decide(e.id, "Approved")}>
                            Approve
                          </GhostBtn>
                          <GhostBtn tone="danger" onClick={() => decide(e.id, "Rejected")}>
                            Reject
                          </GhostBtn>
                        </span>
                      ) : (
                        <Pill tone={statusTone(e.approval)}>{e.approval}</Pill>
                      ),
                  },
                ]
              : []),
            {
              label: "Action",
              cell: (e) => (
                <span className="flex gap-1">
                  <button
                    type="button"
                    aria-label="View"
                    onClick={() => setView(e)}
                    className="grid size-10 place-items-center rounded-xl hover:bg-muted"
                  >
                    <Eye className="size-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete"
                    onClick={() => {
                      if (!confirm(`Delete evaluation ${e.id}?`)) return;
                      void save(() => talent.removeEvaluation(e.id), "Deleted");
                      setView(null);
                    }}
                    className="grid size-10 place-items-center rounded-xl text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </span>
              ),
            },
          ]}
        />
      </Card>
    </>
  );
}

export function StudentFeedbackPage() {
  return (
    <HRPage
      title="Teacher by Student"
      subtitle="Upload the students’ feedback sheet for a teacher, class and term."
    >
      <HRData>{(data) => <Feedback data={data} />}</HRData>
    </HRPage>
  );
}

function Feedback({ data }: { data: TalentData }) {
  const depts = useDepts(data.staff),
    name = staffName(data.staff),
    { busy, save } = useSave();
  const teachers = data.staff.filter((e) => e.employeeType === "Academic");
  const list = data.feedback;
  const [term, setTerm] = useState(""),
    [dept, setDept] = useState(""),
    [cls, setCls] = useState(""),
    [section, setSection] = useState("All Section"),
    [teacher, setTeacher] = useState(""),
    [sure, setSure] = useState(false);
  const [fTerm, setFTerm] = useState(""),
    [fDept, setFDept] = useState("");
  const submit = async (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const file = (form.elements.namedItem("file") as HTMLInputElement).files?.[0];
    if (!term || !dept || !cls || !teacher)
      return void toast.error("Choose term, department, class and teacher");
    if (!file) return void toast.error("Attach the student feedback file");
    const problem = fileProblem(file, FEEDBACK_TYPES);
    if (problem) return void toast.error(problem);
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    const saved = await save(
      () =>
        talent.addFeedback({
          term,
          department: dept,
          className: cls,
          section: section || "All Section",
          teacherId: teacher,
          file,
        }),
      "Student feedback saved",
    );
    if (!saved) return;
    form.reset();
    setSure(false);
    setTeacher("");
  };
  const download = async (id: string) => {
    const error = await talent.download("feedback", id);
    if (error) toast.error(error);
  };
  const rows = list.filter(
    (f) => (!fTerm || f.term === fTerm) && (!fDept || f.department === fDept),
  );
  return (
    <>
      <Card title="Upload feedback">
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Sel
              label="Term *"
              value={term}
              onChange={setTerm}
              options={FEEDBACK_TERMS}
              placeholder="Choose term"
            />
            <Sel
              label="Department *"
              value={dept}
              onChange={setDept}
              options={depts}
              placeholder="Choose department"
            />
            <Sel
              label="Class *"
              value={cls}
              onChange={setCls}
              options={CLASSES}
              placeholder="Choose class"
            />
            <Sel
              label="Section *"
              value={section}
              onChange={setSection}
              options={FEEDBACK_SECTIONS}
              placeholder="All Section"
            />
            <Sel
              label="Teacher *"
              value={teacher}
              onChange={setTeacher}
              options={staffOptions(teachers)}
              placeholder="Choose teacher"
            />
            <label className={lbl}>
              Attach file *
              <input
                name="file"
                type="file"
                accept=".pdf,.csv,.xlsx,image/jpeg,image/png"
                className={`${inputCls} py-2`}
              />
            </label>
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              checked={sure}
              onChange={(e) => setSure(e.target.checked)}
              className="size-5 accent-[var(--color-brand)]"
            />
            Are you sure to submit?
          </label>
          <button type="submit" disabled={busy} className={btn}>
            Submit
          </button>
        </form>
      </Card>
      <Card
        title={`Uploaded feedback (${rows.length})`}
        action={
          <div className="flex gap-2">
            <FilterSelect
              value={fTerm}
              onChange={setFTerm}
              options={FEEDBACK_TERMS}
              placeholder="All terms"
            />
            <FilterSelect
              value={fDept}
              onChange={setFDept}
              options={depts}
              placeholder="All departments"
            />
          </div>
        }
      >
        <DataTable
          rowKey={(f) => f.id}
          rows={rows}
          empty="No feedback uploaded"
          cols={[
            { label: "Teacher", cell: (f) => <EmpCell e={name(f.teacherId)} />, primary: true },
            { label: "Term", cell: (f) => f.term },
            { label: "Department", cell: (f) => f.department },
            { label: "Class", cell: (f) => `${f.className} · ${f.section}` },
            {
              label: "File",
              cell: (f) => (
                <button
                  type="button"
                  onClick={() => void download(f.id)}
                  className="min-h-11 text-left text-xs underline"
                >
                  {f.file.name}
                </button>
              ),
            },
            { label: "Uploaded", cell: (f) => `${fmtDate(f.date)} · ${name(f.byId).name}` },
            {
              label: "Action",
              cell: (f) => (
                <GhostBtn
                  tone="danger"
                  onClick={() =>
                    confirm("Delete this feedback?") &&
                    void save(() => talent.removeFeedback(f.id), "Deleted")
                  }
                >
                  Delete
                </GhostBtn>
              ),
            },
          ]}
        />
      </Card>
      <p className="text-xs text-muted-foreground">
        The file is kept on the school server and only HR can open it.
      </p>
    </>
  );
}
