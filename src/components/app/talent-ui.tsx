// Shared UI for HR Evaluation, Recruitment and Daily Task pages.
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Eye, Trash2 } from "lucide-react";
import { Card, PageHeader, Pill, StatCard } from "./ui";
import { DataTable, FilterSelect, GhostBtn, inputCls } from "./forms";
import { DateField } from "./DateField";
import { EmpCell, HRPage, MonthSelect, empOptions } from "./hr-ui";
import { useEmployee } from "@/lib/session";
import { useHR } from "@/lib/hr-store";
import { usePayroll } from "@/lib/payroll-store";
import { CLASSES } from "@/lib/student-store";
import { isFinalApprover } from "@/lib/finance-store";
import { monthLabel } from "@/lib/fee-store";
import { fmtDate } from "@/lib/portal-data";
import {
  APPLICANT_STATUS,
  APPLY_TYPES,
  EVAL_KINDS,
  INTERVIEW_CRITERIA,
  RATINGS,
  REC_TYPES,
  TASK_STATUS,
  applicantScore,
  evalScore,
  scoreBand,
  talent,
  useTalent,
  type Applicant,
  type ApplicantStatus,
  type EvalKind,
  type EvalLine,
  type Evaluation,
  type Rating,
  type Task,
} from "@/lib/talent-store";
import { ClipboardCheck, ListChecks, Star, Users } from "lucide-react";
import { today } from "@/lib/dates";

const lbl = "block space-y-1.5 text-xs font-semibold text-muted-foreground";
const btn =
  "h-12 rounded-xl bg-brand px-6 text-sm font-semibold text-brand-foreground transition hover:opacity-90";
function useDepts() {
  const emps = useHR((s) => s.employees);
  const d = usePayroll((s) => s.departments).map((x) => x.name);
  return [...new Set([...d, ...emps.map((e) => e.department)])];
}
function useEmpName() {
  const emps = useHR((s) => s.employees);
  return (id: string) => emps.find((e) => e.id === id) ?? { id, name: id || "—" };
}
const ratingTone = (r: string) =>
  (r === "Excellent" ? "success" : r === "Good" ? "info" : r === "Fair" ? "brand" : "danger") as
    "success" | "info" | "brand" | "danger";
const statusTone = (s: string) =>
  (["Approved", "Recruited", "Done", "Filled"].includes(s)
    ? "success"
    : ["Rejected", "Not Recruited"].includes(s)
      ? "danger"
      : ["Call for Interview", "Interview Done", "In progress"].includes(s)
        ? "info"
        : "neutral") as "success" | "danger" | "info" | "neutral";

function Sel({
  label,
  value,
  onChange,
  options,
  placeholder = "Select",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly (string | { value: string; label: string })[];
  placeholder?: string;
}) {
  return (
    <label className={lbl}>
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputCls}
        aria-label={label}
      >
        <option value="">{placeholder}</option>
        {options.map((o) =>
          typeof o === "string" ? (
            <option key={o}>{o}</option>
          ) : (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ),
        )}
      </select>
    </label>
  );
}
function Txt({
  label,
  value,
  onChange,
  max = 120,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max?: number;
  type?: string;
}) {
  return (
    <label className={lbl}>
      {label}
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, max))}
        className={inputCls}
      />
    </label>
  );
}

// ===================== Evaluation =====================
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

function EvalView({ e, onClose }: { e: Evaluation; onClose: () => void }) {
  const name = useEmpName(),
    p = evalScore(e);
  return (
    <Card
      title={`${e.id} · ${EVAL_KINDS[e.kind].label}`}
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
  const cfg = EVAL_KINDS[kind];
  const me = useEmployee();
  const emps = useHR((s) => s.employees);
  const all = useTalent((s) => s.evaluations);
  const list = useMemo(() => all.filter((e) => e.kind === kind), [all, kind]);
  const name = useEmpName();
  const targets = emps.filter((e) =>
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
  const live = evalScore({ lines });
  const decide = (id: string, approval: "Approved" | "Rejected") => {
    if (!me) return;
    const error = talent.decideEvaluation(id, approval, me.id);
    if (error) toast.error(error);
    else toast.success(`Evaluation ${approval.toLowerCase()}`);
  };
  const submit = () => {
    if (!me) return;
    if (!target) return void toast.error("Choose the employee to evaluate");
    const r = talent.addEvaluation({
      kind,
      targetId: target,
      byId: me.id,
      month,
      shareDate: share,
      lines,
      comment: comment.trim(),
    });
    if (!r.ok) return void toast.error(r.error);
    toast.success("Evaluation saved");
    setTarget("");
    setLines(fresh());
    setComment("");
  };
  const rows = list.filter((e) =>
    `${e.id} ${e.targetId} ${name(e.targetId).name}`.toLowerCase().includes(q.toLowerCase()),
  );
  const avg = list.length
    ? Math.round(list.reduce((a, e) => a + evalScore(e), 0) / list.length)
    : 0;
  return (
    <HRPage
      title={cfg.label}
      subtitle={`${cfg.by} rates each ${cfg.target.toLowerCase()} on fixed criteria. Excellent 4 · Good 3 · Fair 2 · Poor 1.`}
    >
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
      {view && <EvalView e={view} onClose={() => setView(null)} />}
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
              options={empOptions(targets)}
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
          <button type="button" onClick={submit} className={btn}>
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
              cell: (e) => emps.find((x) => x.id === e.targetId)?.department ?? "—",
            },
            { label: "Evaluation By", cell: (e) => name(e.byId).name },
            { label: "Month", cell: (e) => monthLabel(e.month) },
            {
              label: "Score",
              cell: (e) => (
                <Pill tone={ratingTone(scoreBand(evalScore(e)))}>
                  {evalScore(e)}% · {scoreBand(evalScore(e))}
                </Pill>
              ),
            },
            ...(kind === "admin-hr"
              ? [
                  { label: "Share date", cell: (e: Evaluation) => fmtDate(e.shareDate) },
                  {
                    label: "Principal Approval",
                    cell: (e: Evaluation) =>
                      e.approval === "Pending" && isFinalApprover(me?.role) ? (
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
                      talent.removeEvaluation(e.id);
                      toast.success("Deleted");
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
    </HRPage>
  );
}

export function StudentFeedbackPage() {
  const me = useEmployee(),
    depts = useDepts(),
    name = useEmpName();
  const emps = useHR((s) => s.employees).filter((e) => e.employeeType === "Academic");
  const list = useTalent((s) => s.feedback);
  const [term, setTerm] = useState(""),
    [dept, setDept] = useState(""),
    [cls, setCls] = useState(""),
    [section, setSection] = useState("All Section"),
    [teacher, setTeacher] = useState(""),
    [sure, setSure] = useState(false);
  const [fTerm, setFTerm] = useState(""),
    [fDept, setFDept] = useState("");
  const submit = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (!me) return;
    const input = ev.currentTarget.elements.namedItem("file") as HTMLInputElement;
    const file = input.files?.[0];
    if (!term || !dept || !cls || !teacher)
      return void toast.error("Choose term, department, class and teacher");
    if (!file) return void toast.error("Attach the student feedback file");
    if (
      ![
        "application/pdf",
        "image/jpeg",
        "image/png",
        "text/csv",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ].includes(file.type)
    )
      return void toast.error("Only PDF, image, CSV or Excel files");
    if (file.size > 5 * 1024 * 1024) return void toast.error("File is larger than 5 MB");
    if (!sure) return void toast.error("Please tick “Are you sure to submit?”");
    talent.addFeedback({
      term,
      department: dept,
      className: cls,
      section,
      teacherId: teacher,
      file: { name: file.name.slice(0, 120), size: file.size, type: file.type },
      byId: me.id,
    });
    toast.success("Student feedback saved");
    ev.currentTarget.reset();
    setSure(false);
    setTeacher("");
  };
  const rows = list.filter(
    (f) => (!fTerm || f.term === fTerm) && (!fDept || f.department === fDept),
  );
  return (
    <HRPage
      title="Teacher by Student"
      subtitle="Upload the students’ feedback sheet for a teacher, class and term."
    >
      <Card title="Upload feedback">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Sel
              label="Term *"
              value={term}
              onChange={setTerm}
              options={["Mid Term", "Final Term"]}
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
              options={["All Section", "A", "B", "C"]}
              placeholder="All Section"
            />
            <Sel
              label="Teacher *"
              value={teacher}
              onChange={setTeacher}
              options={empOptions(emps)}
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
          <button type="submit" className={btn}>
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
              options={["Mid Term", "Final Term"]}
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
            { label: "File", cell: (f) => <span className="text-xs">{f.file.name}</span> },
            { label: "Uploaded", cell: (f) => `${fmtDate(f.date)} · ${name(f.byId).name}` },
            {
              label: "Action",
              cell: (f) => (
                <GhostBtn
                  tone="danger"
                  onClick={() => confirm("Delete this feedback?") && talent.removeFeedback(f.id)}
                >
                  Delete
                </GhostBtn>
              ),
            },
          ]}
        />
      </Card>
      <p className="text-xs text-muted-foreground">
        Demo keeps only the file name; the school server must store the actual file privately.
      </p>
    </HRPage>
  );
}

// ===================== Recruitment =====================
export function RecruitmentRequestPage() {
  const me = useEmployee(),
    depts = useDepts();
  const list = useTalent((s) => s.requests);
  const [requester, setReq] = useState(""),
    [designation, setDes] = useState(""),
    [type, setType] = useState(""),
    [dept, setDept] = useState(""),
    [count, setCount] = useState("1"),
    [deadline, setDeadline] = useState(today());
  const submit = () => {
    const n = Number(count);
    if (!requester.trim() || !designation.trim() || !type || !dept)
      return void toast.error("Fill requester, designation, employee type and department");
    if (!Number.isInteger(n) || n < 1 || n > 50)
      return void toast.error("Number of employees must be 1–50");
    if (deadline < today()) return void toast.error("Deadline cannot be in the past");
    talent.addRequest({
      requester: requester.trim(),
      designation: designation.trim(),
      type: type as (typeof REC_TYPES)[number],
      department: dept,
      count: n,
      deadline,
    });
    toast.success("Recruitment request submitted");
    setReq("");
    setDes("");
    setCount("1");
  };
  const admin = me?.role === "super_admin" || me?.role === "hr_admin";
  return (
    <HRPage
      title="Recruitment Request"
      subtitle="A department asks HR for new people; HR approves and marks it filled."
    >
      <Card title="New request">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Txt label="Requester name *" value={requester} onChange={setReq} />
            <Txt label="Designation *" value={designation} onChange={setDes} />
            <Sel label="Employee type *" value={type} onChange={setType} options={REC_TYPES} />
            <Sel label="Department *" value={dept} onChange={setDept} options={depts} />
            <Txt
              label="Number of employees *"
              type="number"
              value={count}
              onChange={setCount}
              max={2}
            />
            <DateField label="Deadline *" value={deadline} onChange={setDeadline} />
          </div>
          <button type="button" onClick={submit} className={btn}>
            Submit
          </button>
        </div>
      </Card>
      <Card title={`Requests (${list.length})`}>
        <DataTable
          rowKey={(r) => r.id}
          rows={list}
          cols={[
            {
              label: "Department",
              cell: (r) => (
                <span>
                  <b className="text-primary">{r.department}</b>
                  <span className="block text-xs text-muted-foreground">
                    {r.designation} · by {r.requester}
                  </span>
                </span>
              ),
              primary: true,
            },
            { label: "Employee Type", cell: (r) => r.type },
            { label: "Employees", cell: (r) => r.count },
            { label: "Deadline", cell: (r) => fmtDate(r.deadline) },
            { label: "Status", cell: (r) => <Pill tone={statusTone(r.status)}>{r.status}</Pill> },
            {
              label: "Action",
              cell: (r) =>
                !admin ? (
                  "—"
                ) : r.status === "Pending" ? (
                  <span className="flex gap-1">
                    <GhostBtn tone="success" onClick={() => talent.setRequest(r.id, "Approved")}>
                      Approve
                    </GhostBtn>
                    <GhostBtn tone="danger" onClick={() => talent.setRequest(r.id, "Rejected")}>
                      Reject
                    </GhostBtn>
                  </span>
                ) : r.status === "Approved" ? (
                  <GhostBtn onClick={() => talent.setRequest(r.id, "Filled")}>Mark filled</GhostBtn>
                ) : (
                  "—"
                ),
            },
          ]}
        />
      </Card>
    </HRPage>
  );
}

function useApplicantFilter() {
  const all = useTalent((s) => s.applicants),
    depts = useDepts();
  const [dept, setDept] = useState(""),
    [status, setStatus] = useState(""),
    [q, setQ] = useState("");
  const list = all.filter(
    (a) =>
      (!dept || a.department === dept) &&
      (!status || a.status === status) &&
      `${a.name} ${a.applyFor} ${a.careOf}`.toLowerCase().includes(q.toLowerCase()),
  );
  const ui = (
    <div className="grid gap-2 sm:grid-cols-3">
      <FilterSelect value={dept} onChange={setDept} options={depts} placeholder="All departments" />
      <FilterSelect
        value={status}
        onChange={setStatus}
        options={APPLICANT_STATUS}
        placeholder="All status"
      />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value.slice(0, 60))}
        placeholder="Search…"
        aria-label="Search applicants"
        className={inputCls}
      />
    </div>
  );
  return { list, ui, all };
}
const cvCell = (a: Applicant) =>
  a.cv ? (
    <span className="text-xs">{a.cv.name}</span>
  ) : (
    <span className="text-xs text-muted-foreground">No CV</span>
  );

export function CvBankPage() {
  const me = useEmployee(),
    depts = useDepts(),
    name = useEmpName();
  const { list, ui } = useApplicantFilter();
  const [n, setN] = useState(""),
    [applyFor, setFor] = useState(""),
    [dept, setDept] = useState(""),
    [type, setType] = useState(""),
    [date, setDate] = useState(today()),
    [careOf, setCare] = useState("");
  const submit = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (!me) return;
    if (!n.trim() || !applyFor.trim() || !dept || !type)
      return void toast.error("Fill name, apply for, department and type");
    const file = (ev.currentTarget.elements.namedItem("cv") as HTMLInputElement).files?.[0];
    if (file && (file.type !== "application/pdf" || file.size > 5 * 1024 * 1024))
      return void toast.error("CV must be a PDF under 5 MB");
    talent.addApplicant({
      name: n.trim(),
      applyFor: applyFor.trim(),
      department: dept,
      type: type as (typeof APPLY_TYPES)[number],
      date,
      careOf: careOf.trim(),
      addedBy: me.id,
      cv: file ? { name: file.name.slice(0, 120), size: file.size, type: file.type } : undefined,
    });
    toast.success("CV added to the bank");
    ev.currentTarget.reset();
    setN("");
    setFor("");
    setCare("");
  };
  return (
    <HRPage
      title="CV Bank"
      subtitle="Every CV received is stored here and moves to the applicant list."
    >
      <Card title="Add CV">
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Txt label="Applicant name *" value={n} onChange={setN} />
            <Txt label="Apply for *" value={applyFor} onChange={setFor} />
            <Sel label="Department *" value={dept} onChange={setDept} options={depts} />
            <Sel label="Recruitment type *" value={type} onChange={setType} options={APPLY_TYPES} />
            <label className={lbl}>
              Applicant CV (PDF)
              <input
                name="cv"
                type="file"
                accept="application/pdf"
                className={`${inputCls} py-2`}
              />
            </label>
            <DateField label="Date" value={date} onChange={setDate} />
            <Txt label="Care of" value={careOf} onChange={setCare} />
          </div>
          <button type="submit" className={btn}>
            Submit
          </button>
        </form>
      </Card>
      <Card title={`CVs (${list.length})`}>
        <div className="mb-3">{ui}</div>
        <DataTable
          rowKey={(a) => a.id}
          rows={list}
          cols={[
            {
              label: "Applicant Name",
              cell: (a) => <b className="text-primary">{a.name}</b>,
              primary: true,
            },
            { label: "Apply For", cell: (a) => a.applyFor },
            { label: "Type", cell: (a) => a.type },
            { label: "Department", cell: (a) => a.department },
            { label: "CV", cell: cvCell },
            { label: "Date", cell: (a) => fmtDate(a.date) },
            { label: "Care of", cell: (a) => a.careOf || "—" },
            { label: "Added by", cell: (a) => name(a.addedBy).name },
          ]}
        />
      </Card>
    </HRPage>
  );
}

export function ApplicantListPage() {
  const emps = useHR((s) => s.employees),
    name = useEmpName();
  const { list, ui, all } = useApplicantFilter();
  const count = (s: ApplicantStatus) => all.filter((a) => a.status === s).length;
  return (
    <HRPage
      title="Recruitment Applicant List"
      subtitle="Move applicants through interview, assign an evaluator and record feedback."
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {APPLICANT_STATUS.map((s) => (
          <div key={s} className="rounded-2xl border bg-card p-3">
            <p className="text-xs text-muted-foreground">{s}</p>
            <b className="text-2xl text-primary">{count(s)}</b>
          </div>
        ))}
      </div>
      <Card title={`Applicants (${list.length})`}>
        <div className="mb-3">{ui}</div>
        <DataTable
          rowKey={(a) => a.id}
          rows={list}
          cols={[
            {
              label: "Applicant",
              cell: (a) => (
                <span>
                  <b className="text-primary">{a.name}</b>
                  <span className="block text-xs text-muted-foreground">
                    {a.applyFor} · {a.type}
                  </span>
                </span>
              ),
              primary: true,
            },
            { label: "Department", cell: (a) => a.department },
            { label: "CV", cell: cvCell },
            { label: "Date", cell: (a) => fmtDate(a.date) },
            { label: "Added By", cell: (a) => name(a.addedBy).name },
            { label: "Care of", cell: (a) => a.careOf || "—" },
            {
              label: "Status",
              cell: (a) => (
                <select
                  value={a.status}
                  aria-label={`Status of ${a.name}`}
                  onChange={(e) => {
                    talent.updateApplicant(a.id, { status: e.target.value as ApplicantStatus });
                    toast.success("Status updated");
                  }}
                  className={`${inputCls} w-44`}
                >
                  {APPLICANT_STATUS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              ),
            },
            {
              label: "Feedback",
              cell: (a) => (
                <input
                  defaultValue={a.feedback}
                  aria-label={`Feedback for ${a.name}`}
                  onBlur={(e) =>
                    e.target.value !== a.feedback &&
                    talent.updateApplicant(a.id, { feedback: e.target.value.slice(0, 200) })
                  }
                  className={`${inputCls} w-48`}
                />
              ),
            },
            {
              label: "Evaluated By",
              cell: (a) => (
                <select
                  value={a.evaluatorId}
                  aria-label={`Evaluator for ${a.name}`}
                  onChange={(e) => talent.updateApplicant(a.id, { evaluatorId: e.target.value })}
                  className={`${inputCls} w-44`}
                >
                  <option value="">Select employee</option>
                  {empOptions(emps).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ),
            },
            {
              label: "Evaluation",
              cell: (a) => {
                const s = applicantScore(a);
                return s === null ? (
                  <Pill>Not yet</Pill>
                ) : (
                  <Pill
                    tone={
                      a.evaluation?.recommendation === "Recruit"
                        ? "success"
                        : a.evaluation?.recommendation === "Reject"
                          ? "danger"
                          : "info"
                    }
                  >
                    {s}% · {a.evaluation?.recommendation}
                  </Pill>
                );
              },
            },
            {
              label: "Action",
              cell: (a) => (
                <button
                  type="button"
                  aria-label="Delete"
                  onClick={() =>
                    confirm(`Delete applicant ${a.id}?`) && talent.removeApplicant(a.id)
                  }
                  className="grid size-10 place-items-center rounded-xl text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="size-4" />
                </button>
              ),
            },
          ]}
        />
      </Card>
    </HRPage>
  );
}

export function ApplicantEvaluationPage() {
  const me = useEmployee(),
    name = useEmpName();
  const { list, ui } = useApplicantFilter();
  const [sel, setSel] = useState<Applicant | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({}),
    [interview, setInterview] = useState(today()),
    [demo, setDemo] = useState(today());
  const [salary, setSalary] = useState(""),
    [notice, setNotice] = useState("30"),
    [rec, setRec] = useState<"Recruit" | "Hold" | "Reject" | "">(""),
    [strengths, setStr] = useState(""),
    [concerns, setCon] = useState("");
  const open = (a: Applicant) => {
    setSel(a);
    const e = a.evaluation;
    setScores(e?.scores ?? {});
    setInterview(e?.interviewDate ?? today());
    setDemo(e?.demoDate ?? today());
    setSalary(e ? String(e.expectedSalary) : "");
    setNotice(e ? String(e.noticeDays) : "30");
    setRec(e?.recommendation ?? "");
    setStr(e?.strengths ?? "");
    setCon(e?.concerns ?? "");
  };
  const save = () => {
    if (!sel || !me) return;
    if (INTERVIEW_CRITERIA.some((c) => !scores[c]))
      return void toast.error("Score every criterion (1–5)");
    if (!rec) return void toast.error("Choose a recommendation");
    const sal = Number(salary || 0),
      nd = Number(notice || 0);
    if (sal < 0 || nd < 0) return void toast.error("Salary and notice days cannot be negative");
    talent.evaluateApplicant(sel.id, {
      interviewDate: interview,
      demoDate: demo,
      scores,
      expectedSalary: sal,
      noticeDays: nd,
      recommendation: rec,
      strengths: strengths.slice(0, 500),
      concerns: concerns.slice(0, 500),
      byId: me.id,
    });
    toast.success("Applicant evaluation saved");
    setSel(null);
  };
  const total = INTERVIEW_CRITERIA.reduce((a, c) => a + (scores[c] ?? 0), 0);
  return (
    <HRPage
      title="Applicant Evaluation"
      subtitle="Interview score sheet: rate each area 1–5 and give a clear recommendation."
    >
      {sel && (
        <Card
          title={`Evaluate ${sel.name} — ${sel.applyFor}`}
          action={
            <span className="flex items-center gap-3">
              <b className="text-lg text-brand">
                {Math.round((total / (INTERVIEW_CRITERIA.length * 5)) * 100)}%
              </b>
              <GhostBtn onClick={() => setSel(null)}>Close</GhostBtn>
            </span>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <DateField label="Interview date" value={interview} onChange={setInterview} />
              <DateField label="Demo / practical date" value={demo} onChange={setDemo} />
              <Txt
                label="Expected salary (৳)"
                type="number"
                value={salary}
                onChange={setSalary}
                max={8}
              />
              <Txt
                label="Notice period (days)"
                type="number"
                value={notice}
                onChange={setNotice}
                max={3}
              />
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              {INTERVIEW_CRITERIA.map((c) => (
                <div
                  key={c}
                  className="flex items-center justify-between gap-3 rounded-2xl border p-3"
                >
                  <span className="text-sm font-semibold text-primary">{c}</span>
                  <span className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-label={`${c} ${n}`}
                        aria-pressed={scores[c] === n}
                        onClick={() => setScores((s) => ({ ...s, [c]: n }))}
                        className={`size-10 rounded-xl border text-sm font-bold ${(scores[c] ?? 0) >= n ? "border-brand bg-brand text-brand-foreground" : "text-primary"}`}
                      >
                        {n}
                      </button>
                    ))}
                  </span>
                </div>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={lbl}>
                Strengths
                <textarea
                  value={strengths}
                  onChange={(e) => setStr(e.target.value)}
                  rows={3}
                  className={`${inputCls} h-auto py-2`}
                />
              </label>
              <label className={lbl}>
                Concerns
                <textarea
                  value={concerns}
                  onChange={(e) => setCon(e.target.value)}
                  rows={3}
                  className={`${inputCls} h-auto py-2`}
                />
              </label>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold text-muted-foreground">Recommendation</p>
              <div className="flex flex-wrap gap-2">
                {(["Recruit", "Hold", "Reject"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={rec === r}
                    onClick={() => setRec(r)}
                    className={`min-h-11 rounded-xl border px-5 text-sm font-semibold ${rec === r ? "border-brand bg-brand text-brand-foreground" : "text-primary hover:bg-muted"}`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" onClick={save} className={btn}>
              Save evaluation
            </button>
          </div>
        </Card>
      )}
      <Card title={`Applicants (${list.length})`}>
        <div className="mb-3">{ui}</div>
        <DataTable
          rowKey={(a) => a.id}
          rows={list}
          cols={[
            {
              label: "Applicant Name",
              cell: (a) => <b className="text-primary">{a.name}</b>,
              primary: true,
            },
            { label: "Apply For", cell: (a) => a.applyFor },
            { label: "Type", cell: (a) => a.type },
            { label: "Department", cell: (a) => a.department },
            { label: "CV", cell: cvCell },
            { label: "Date", cell: (a) => fmtDate(a.date) },
            { label: "Added By", cell: (a) => name(a.addedBy).name },
            { label: "Status", cell: (a) => <Pill tone={statusTone(a.status)}>{a.status}</Pill> },
            {
              label: "Evaluation",
              cell: (a) => (
                <GhostBtn onClick={() => open(a)}>
                  {a.evaluation ? `${applicantScore(a)}% · Edit` : "Evaluate"}
                </GhostBtn>
              ),
            },
          ]}
        />
      </Card>
    </HRPage>
  );
}

// ===================== Daily Task =====================
function TaskTable({ rows, manage, extra }: { rows: Task[]; manage?: boolean; extra?: ReactNode }) {
  const name = useEmpName(),
    emps = useHR((s) => s.employees);
  return (
    <>
      {extra}
      <DataTable
        rowKey={(t) => t.id}
        rows={rows}
        empty="No task"
        cols={[
          {
            label: "Task",
            cell: (t) => (
              <span>
                <b className="text-primary">{t.task}</b>
                {t.remark && (
                  <span className="block text-xs text-muted-foreground">{t.remark}</span>
                )}
                {t.doneNote && <span className="block text-xs text-success">✓ {t.doneNote}</span>}
              </span>
            ),
            primary: true,
          },
          ...(manage
            ? [
                { label: "Employee", cell: (t: Task) => <EmpCell e={name(t.empId)} /> },
                {
                  label: "Designation",
                  cell: (t: Task) => emps.find((e) => e.id === t.empId)?.designation ?? "—",
                },
              ]
            : []),
          { label: "Given", cell: (t) => `${fmtDate(t.date)} · ${name(t.assignedBy).name}` },
          {
            label: "Due",
            cell: (t) => (
              <span
                className={
                  t.status !== "Done" && t.due < today() ? "font-semibold text-destructive" : ""
                }
              >
                {fmtDate(t.due)}
              </span>
            ),
          },
          {
            label: "Priority",
            cell: (t) => (
              <Pill tone={t.priority === "High" ? "danger" : "neutral"}>{t.priority}</Pill>
            ),
          },
          {
            label: "Status",
            cell: (t) => (
              <select
                value={t.status}
                aria-label="Task status"
                onChange={(e) => {
                  const s = e.target.value as Task["status"];
                  const note =
                    s === "Done" && !manage
                      ? (window.prompt("What was done? (optional)") ?? "").slice(0, 200)
                      : "";
                  talent.setTask(t.id, s, note);
                }}
                className={`${inputCls} w-36`}
              >
                {TASK_STATUS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            ),
          },
          ...(manage
            ? [
                {
                  label: "Action",
                  cell: (t: Task) => (
                    <button
                      type="button"
                      aria-label="Delete task"
                      onClick={() => confirm(`Delete task ${t.id}?`) && talent.removeTask(t.id)}
                      className="grid size-10 place-items-center rounded-xl text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  ),
                },
              ]
            : []),
        ]}
      />
    </>
  );
}

export function AddTaskPage() {
  const me = useEmployee(),
    emps = useHR((s) => s.employees),
    tasks = useTalent((s) => s.tasks);
  const [emp, setEmp] = useState(""),
    [date, setDate] = useState(today()),
    [due, setDue] = useState(today()),
    [task, setTask] = useState(""),
    [remark, setRemark] = useState(""),
    [prio, setPrio] = useState<"Normal" | "High">("Normal");
  const e = emps.find((x) => x.id === emp);
  const submit = () => {
    if (!me) return;
    if (!emp || !task.trim()) return void toast.error("Choose an employee and write the task");
    if (due < date) return void toast.error("Due date cannot be before the create date");
    talent.addTask({
      empId: emp,
      assignedBy: me.id,
      date,
      due,
      task: task.trim(),
      remark: remark.trim(),
      priority: prio,
    });
    toast.success(`Task given to ${e?.name}`);
    setTask("");
    setRemark("");
  };
  return (
    <HRPage
      title="Add Task"
      subtitle="Give a daily task to any staff member; they see it in Task View."
    >
      <Card title="New task">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Sel
              label="Name *"
              value={emp}
              onChange={setEmp}
              options={empOptions(emps)}
              placeholder="Select employee"
            />
            <label className={lbl}>
              Designation
              <input value={e?.designation ?? ""} readOnly className={`${inputCls} bg-muted`} />
            </label>
            <Sel
              label="Priority"
              value={prio}
              onChange={(v) => setPrio((v || "Normal") as "Normal" | "High")}
              options={["Normal", "High"]}
            />
            <DateField label="Create date" value={date} onChange={setDate} />
            <DateField label="Due date" value={due} onChange={setDue} />
          </div>
          <Txt label="Task *" value={task} onChange={setTask} max={200} />
          <Txt label="Remark" value={remark} onChange={setRemark} max={200} />
          <button type="button" onClick={submit} className={btn}>
            Add task
          </button>
        </div>
      </Card>
      <Card title="Recently given">
        <TaskTable rows={tasks.slice(0, 8)} manage />
      </Card>
    </HRPage>
  );
}

/** Every employee's own tasks, so it does not need the HR permission. */
export function TaskViewPage() {
  const me = useEmployee(),
    tasks = useTalent((s) => s.tasks);
  const mine = me ? tasks.filter((t) => t.empId === me.id) : [];
  const open = mine.filter((t) => t.status !== "Done");
  return (
    <div className="space-y-5">
      <PageHeader
        title="Task View"
        subtitle="Your tasks — update progress and mark done when finished."
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={ListChecks} label="Open tasks" value={String(open.length)} tone="brand" />
        <StatCard
          icon={ClipboardCheck}
          label="Done"
          value={String(mine.length - open.length)}
          tone="success"
        />
        <StatCard
          icon={Star}
          label="Overdue"
          value={String(open.filter((t) => t.due < today()).length)}
          tone="danger"
        />
      </div>
      <Card title="My tasks">
        <TaskTable rows={mine} />
      </Card>
    </div>
  );
}

export function TaskManagementPage() {
  const emps = useHR((s) => s.employees),
    tasks = useTalent((s) => s.tasks);
  const [emp, setEmp] = useState(""),
    [date, setDate] = useState(""),
    [status, setStatus] = useState("");
  const rows = tasks.filter(
    (t) =>
      (!emp || t.empId === emp) && (!date || t.date === date) && (!status || t.status === status),
  );
  const done = rows.filter((t) => t.status === "Done").length;
  return (
    <HRPage
      title="Task Management"
      subtitle="Filter tasks by employee and date to follow up on progress."
    >
      <Card>
        <div className="grid gap-3 sm:grid-cols-4">
          <Sel
            label="Employee"
            value={emp}
            onChange={setEmp}
            options={empOptions(emps)}
            placeholder="All employees"
          />
          <DateField label="Date" value={date} onChange={setDate} />
          <Sel
            label="Status"
            value={status}
            onChange={setStatus}
            options={TASK_STATUS}
            placeholder="All status"
          />
          <div className="flex items-end">
            <GhostBtn
              onClick={() => {
                setEmp("");
                setDate("");
                setStatus("");
              }}
            >
              Clear filter
            </GhostBtn>
          </div>
        </div>
      </Card>
      <Card
        title={`Tasks (${rows.length})`}
        action={
          <span className="text-sm text-muted-foreground">
            Completed{" "}
            <b className="text-brand">
              {rows.length ? Math.round((done / rows.length) * 100) : 0}%
            </b>
          </span>
        }
      >
        <TaskTable rows={rows} manage />
      </Card>
    </HRPage>
  );
}
