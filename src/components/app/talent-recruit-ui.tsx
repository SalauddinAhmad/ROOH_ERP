// Shared UI for the Recruitment pages (requests, CV bank, applicant list, interview score sheet).
import { useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Card, Pill } from "./ui";
import { DataTable, FilterSelect, GhostBtn, inputCls } from "./forms";
import { DateField } from "./DateField";
import { HRPage } from "./hr-ui";
import {
  btn,
  HRData,
  lbl,
  Sel,
  staffName,
  staffOptions,
  statusTone,
  Txt,
  useDepts,
  useSave,
} from "./talent-shared";
import { useEmployee } from "@/lib/session";
import { fmtDate } from "@/lib/portal-data";
import { talent } from "@/lib/talent-client";
import {
  APPLICANT_STATUS,
  APPLY_TYPES,
  applicantScore,
  canDecideRequests,
  INTERVIEW_CRITERIA,
  REC_TYPES,
  type Applicant,
  type ApplicantStatus,
  type TalentData,
} from "@/lib/talent-rules";
import { today } from "@/lib/dates";

export function RecruitmentRequestPage() {
  return (
    <HRPage
      title="Recruitment Request"
      subtitle="A department asks HR for new people; HR approves and marks it filled."
    >
      <HRData>{(data) => <Requests data={data} />}</HRData>
    </HRPage>
  );
}

function Requests({ data }: { data: TalentData }) {
  const me = useEmployee(),
    depts = useDepts(data.staff),
    { busy, save } = useSave();
  const list = data.requests;
  const [requester, setReq] = useState(""),
    [designation, setDes] = useState(""),
    [type, setType] = useState(""),
    [dept, setDept] = useState(""),
    [count, setCount] = useState("1"),
    [deadline, setDeadline] = useState(today());
  const submit = async () => {
    const saved = await save(
      () =>
        talent.addRequest({
          requester,
          designation,
          type,
          department: dept,
          count: Number(count),
          deadline,
        }),
      "Recruitment request submitted",
    );
    if (!saved) return;
    setReq("");
    setDes("");
    setCount("1");
  };
  const admin = canDecideRequests(me?.role ?? "");
  const move = (id: string, status: "Approved" | "Rejected" | "Filled") =>
    void save(() => talent.setRequest(id, status), `Request ${status.toLowerCase()}`);
  return (
    <>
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
          <button type="button" onClick={() => void submit()} disabled={busy} className={btn}>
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
                ) : r.status === "Pending" && r.requestedBy === me?.id ? (
                  <span className="text-xs text-muted-foreground">Your request</span>
                ) : r.status === "Pending" ? (
                  <span className="flex gap-1">
                    <GhostBtn tone="success" onClick={() => move(r.id, "Approved")}>
                      Approve
                    </GhostBtn>
                    <GhostBtn tone="danger" onClick={() => move(r.id, "Rejected")}>
                      Reject
                    </GhostBtn>
                  </span>
                ) : r.status === "Approved" ? (
                  <GhostBtn onClick={() => move(r.id, "Filled")}>Mark filled</GhostBtn>
                ) : (
                  "—"
                ),
            },
          ]}
        />
      </Card>
    </>
  );
}

function useApplicantFilter({ applicants: all, staff }: TalentData) {
  const depts = useDepts(staff);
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
    <button
      type="button"
      onClick={async () => {
        const error = await talent.download("cv", a.id);
        if (error) toast.error(error);
      }}
      className="min-h-11 text-left text-xs underline"
    >
      {a.cv.name}
    </button>
  ) : (
    <span className="text-xs text-muted-foreground">No CV</span>
  );

export function CvBankPage() {
  return (
    <HRPage
      title="CV Bank"
      subtitle="Every CV received is stored here and moves to the applicant list."
    >
      <HRData>{(data) => <CvBank data={data} />}</HRData>
    </HRPage>
  );
}

function CvBank({ data }: { data: TalentData }) {
  const depts = useDepts(data.staff),
    name = staffName(data.staff),
    { busy, save } = useSave();
  const { list, ui } = useApplicantFilter(data);
  const [n, setN] = useState(""),
    [applyFor, setFor] = useState(""),
    [dept, setDept] = useState(""),
    [type, setType] = useState(""),
    [date, setDate] = useState(today()),
    [careOf, setCare] = useState("");
  const submit = async (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const cv = (form.elements.namedItem("cv") as HTMLInputElement).files?.[0];
    const saved = await save(
      () =>
        talent.addApplicant({
          name: n,
          applyFor,
          department: dept,
          type,
          date,
          careOf,
          cv,
        }),
      "CV added to the bank",
    );
    if (!saved) return;
    form.reset();
    setN("");
    setFor("");
    setCare("");
  };
  return (
    <>
      <Card title="Add CV">
        <form onSubmit={(e) => void submit(e)} className="space-y-4">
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
          <button type="submit" disabled={busy} className={btn}>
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
    </>
  );
}

export function ApplicantListPage() {
  return (
    <HRPage
      title="Recruitment Applicant List"
      subtitle="Move applicants through interview, assign an evaluator and record feedback."
    >
      <HRData>{(data) => <ApplicantList data={data} />}</HRData>
    </HRPage>
  );
}

function ApplicantList({ data }: { data: TalentData }) {
  const name = staffName(data.staff),
    { save } = useSave();
  const { list, ui, all } = useApplicantFilter(data);
  const count = (s: ApplicantStatus) => all.filter((a) => a.status === s).length;
  return (
    <>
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
                    const status = e.target.value;
                    void save(() => talent.updateApplicant(a.id, { status }), "Status updated");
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
                  key={a.feedback}
                  defaultValue={a.feedback}
                  aria-label={`Feedback for ${a.name}`}
                  onBlur={(e) => {
                    const feedback = e.target.value.slice(0, 200);
                    if (feedback !== a.feedback)
                      void save(() => talent.updateApplicant(a.id, { feedback }), "Feedback saved");
                  }}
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
                  onChange={(e) => {
                    const evaluatorId = e.target.value;
                    void save(
                      () => talent.updateApplicant(a.id, { evaluatorId }),
                      "Evaluator updated",
                    );
                  }}
                  className={`${inputCls} w-44`}
                >
                  <option value="">Select employee</option>
                  {staffOptions(data.staff).map((o) => (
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
                const s = applicantScore(a.scores);
                return s === null ? (
                  <Pill>Not yet</Pill>
                ) : (
                  <Pill
                    tone={
                      a.recommendation === "Recruit"
                        ? "success"
                        : a.recommendation === "Reject"
                          ? "danger"
                          : "info"
                    }
                  >
                    {s}% · {a.recommendation}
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
                    confirm(`Delete applicant ${a.id}?`) &&
                    void save(() => talent.removeApplicant(a.id), "Deleted")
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
    </>
  );
}

export function ApplicantEvaluationPage() {
  return (
    <HRPage
      title="Applicant Evaluation"
      subtitle="Interview score sheet: rate each area 1–5 and give a clear recommendation."
    >
      <HRData>{(data) => <ApplicantEvaluations data={data} />}</HRData>
    </HRPage>
  );
}

function ApplicantEvaluations({ data }: { data: TalentData }) {
  const name = staffName(data.staff),
    { busy, save: run } = useSave();
  const { list, ui } = useApplicantFilter(data);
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
    setScores(a.scores);
    setInterview(e?.interviewDate ?? today());
    setDemo(e?.demoDate ?? today());
    setSalary(e ? String(e.expectedSalary) : "");
    setNotice(e ? String(e.noticeDays) : "30");
    setRec(a.recommendation as "Recruit" | "Hold" | "Reject" | "");
    setStr(e?.strengths ?? "");
    setCon(e?.concerns ?? "");
  };
  const save = async () => {
    if (!sel) return;
    const saved = await run(
      () =>
        talent.saveInterview({
          applicantId: sel.id,
          interviewDate: interview,
          demoDate: demo,
          scores,
          expectedSalary: Number(salary || 0),
          noticeDays: Number(notice || 0),
          recommendation: rec,
          strengths: strengths.slice(0, 500),
          concerns: concerns.slice(0, 500),
        }),
      "Applicant evaluation saved",
    );
    if (saved) setSel(null);
  };
  const total = INTERVIEW_CRITERIA.reduce((a, c) => a + (scores[c] ?? 0), 0);
  return (
    <>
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
            <button type="button" onClick={() => void save()} disabled={busy} className={btn}>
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
                  {a.evaluation ? `${applicantScore(a.scores)}% · Edit` : "Evaluate"}
                </GhostBtn>
              ),
            },
          ]}
        />
      </Card>
    </>
  );
}
