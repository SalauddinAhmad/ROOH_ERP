import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, Eye, ShieldAlert, ThumbsDown, ThumbsUp, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader, Pill, StatCard } from "./ui";
import { useEmployeeCtx } from "./context";
import { useAcademics } from "@/lib/academic-store";
import { useHR } from "@/lib/hr-store";
import { fmtDate } from "@/lib/portal-data";
import {
  acknowledge, blockTask, canSee, canSeeTask, chairmanView, createRequest, decide, executionStats, generateTasks, isOverdue,
  markSeen, reviewQueue, reviewTask, roleName, rolesOf, startTask, submitTask, useWorkflow, workingDaysSince,
  type Request, type RequestType, type Task,
} from "@/lib/workflow-store";

const today = () => new Date().toISOString().slice(0, 10);
const inp = "w-full rounded-xl border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring";
const btn = "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition disabled:opacity-50";
const ok = (r: string | null, msg: string) => (r ? toast.error(r) : toast.success(msg));

const STATUS_TONE: Record<string, "neutral" | "brand" | "success" | "danger"> = {
  open: "neutral", in_progress: "brand", blocked: "danger", submitted: "brand", returned: "danger", verified: "success", cancelled: "neutral",
  pending: "brand", seen: "neutral", acknowledged: "success", approved: "success", rejected: "danger", returned_for_change: "danger",
};
export function StatusPill({ label, value }: { label: string; value: string }) {
  return <Pill tone={STATUS_TONE[value] ?? "neutral"}>{label}: {value.replace(/_/g, " ")}</Pill>;
}

/** Generate today's tasks once per visit; attendance tasks complete from the attendance module. */
function useScheduler() {
  const att = useAcademics((s) => s.attendance);
  const taken = Object.keys(att).some((k) => k.endsWith(`|${today()}`));
  useEffect(() => { generateTasks(today(), { attendanceTaken: taken }); }, [taken]);
}

function TaskRow({ t }: { t: Task }) {
  const e = useEmployeeCtx();
  const [open, setOpen] = useState(false);
  const [val, setVal] = useState("");
  const [reason, setReason] = useState("");
  const [told, setTold] = useState("");
  const [mode, setMode] = useState<"submit" | "block">("submit");
  const closed = ["submitted", "verified", "cancelled"].includes(t.status);
  const mine = t.assignee === e.id;
  return (
    <li className="py-3">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 text-left">
        <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border ${closed ? "border-success bg-success/15 text-success" : "border-muted-foreground/30"}`}>
          {closed && <CheckCircle2 className="size-4" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{t.title}</span>
          <span className="mt-1 flex flex-wrap gap-1.5">
            <StatusPill label="Task" value={t.status} />
            {isOverdue(t) && <Pill tone="danger">Overdue</Pill>}
            {t.priority !== "routine" && <Pill tone={t.priority === "urgent" ? "danger" : "brand"}>{t.priority}</Pill>}
            {t.source === "auto" && <Pill tone="success">Auto from ERP</Pill>}
          </span>
        </span>
        <span className="shrink-0 text-xs text-muted-foreground">{fmtDate(t.dueAt)}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-3 rounded-2xl bg-muted/40 p-3 text-sm">
          <p><span className="text-muted-foreground">Expected:</span> {t.expected}</p>
          <p className="text-xs text-muted-foreground">Role: {roleName(t.role)} · Evidence: {t.evidenceType.replace("_", " ")}{t.evidenceRequired ? " (required)" : " (optional)"}{t.reviewerRole ? ` · Reviewer: ${roleName(t.reviewerRole)}` : " · No review needed"}</p>
          {t.blockedReason && <p className="text-destructive">Blocked: {t.blockedReason} · informed {t.blockedTold}</p>}
          {t.reviewComment && <p className="text-destructive">Reviewer: {t.reviewComment}</p>}
          {t.evidence.map((ev, i) => <p key={i} className="text-xs">Evidence: {ev.value} · {fmtDate(ev.at)}</p>)}
          {mine && !closed && (
            <>
              <div className="flex gap-1 rounded-full border bg-card p-1 text-xs w-fit">
                {(["submit", "block"] as const).map((m) => <button key={m} type="button" onClick={() => setMode(m)} className={`rounded-full px-3 py-1 font-semibold ${mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{m === "submit" ? "Update" : "Blocked"}</button>)}
              </div>
              {mode === "submit" ? (
                <div className="flex flex-col gap-2 sm:flex-row">
                  {t.evidenceType !== "none" && <input className={inp} inputMode={t.evidenceType === "number" ? "numeric" : "text"} placeholder={t.evidenceType === "number" ? "Number" : "Evidence / note"} value={val} onChange={(x) => setVal(x.target.value)} />}
                  <div className="flex gap-2">
                    {t.status === "open" && <button type="button" className={`${btn} border`} onClick={() => ok(startTask(t.id, e.id), "Marked in progress")}>Start</button>}
                    <button type="button" className={`${btn} bg-primary text-primary-foreground`} onClick={() => ok(submitTask(t.id, e.id, { value: val }), t.reviewerRole ? "Submitted for review" : "Done")}>{t.reviewerRole ? "Submit" : "Done"}</button>
                  </div>
                </div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  <input className={inp} placeholder="Why is it blocked?" value={reason} onChange={(x) => setReason(x.target.value)} />
                  <input className={inp} placeholder="Who did you inform?" value={told} onChange={(x) => setTold(x.target.value)} />
                  <button type="button" className={`${btn} bg-destructive text-destructive-foreground`} onClick={() => ok(blockTask(t.id, e.id, reason, told), "Line manager notified")}>Mark blocked</button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </li>
  );
}

export function ConcernButton() {
  const e = useEmployeeCtx();
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState("");
  const [accused, setAccused] = useState("");
  return (
    <div className="rounded-3xl border border-destructive/30 bg-destructive/5 p-4">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 text-left">
        <ShieldAlert className="size-5 text-destructive" />
        <span className="flex-1"><span className="block text-sm font-bold text-destructive">Report a concern</span><span className="text-xs text-muted-foreground">Child safety · goes straight to the DSL and Chairman</span></span>
      </button>
      {open && (
        <div className="mt-3 space-y-2">
          <textarea className={inp} rows={3} placeholder="What happened? Who, where, when." value={details} onChange={(x) => setDetails(x.target.value)} />
          <input className={inp} placeholder="Staff ID involved (optional, kept hidden from them)" value={accused} onChange={(x) => setAccused(x.target.value)} />
          <button type="button" className={`${btn} bg-destructive text-destructive-foreground`} onClick={() => {
            const r = createRequest("incident", e.id, { details, accusedId: accused });
            ok(r, "Reported. The DSL and Chairman have been alerted.");
            if (!r) { setDetails(""); setAccused(""); setOpen(false); }
          }}>Send report</button>
        </div>
      )}
    </div>
  );
}

export function MyDayPage() {
  useScheduler();
  const e = useEmployeeCtx();
  const s = useWorkflow((x) => x);
  const d = today();
  const mine = s.tasks.filter((t) => t.assignee === e.id && canSeeTask(s, e.id, t));
  const todays = mine.filter((t) => t.dueAt === d);
  const overdue = mine.filter((t) => isOverdue(t));
  const reviews = reviewQueue(s, e.id);
  const waiting = mine.filter((t) => t.status === "submitted" && t.reviewerRole);
  const roles = rolesOf(s, e.id);
  return (
    <div className="space-y-5">
      <PageHeader title="My Day" subtitle={roles.length ? roles.map(roleName).join(" · ") : "No post assigned yet — ask the Principal"} />
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard icon={CheckCircle2} label="Today" value={`${todays.filter((t) => ["submitted", "verified"].includes(t.status)).length}/${todays.length}`} sub="tasks done" />
        <StatCard icon={AlertTriangle} label="Overdue" value={String(overdue.length)} tone={overdue.length ? "danger" : "success"} />
        <StatCard icon={Eye} label="To review" value={String(reviews.length)} tone={reviews.length ? "brand" : "default"} />
        <StatCard icon={Undo2} label="Waiting on others" value={String(waiting.length)} />
      </section>
      <ConcernButton />
      {overdue.length > 0 && <Card title="Overdue"><ul className="divide-y">{overdue.map((t) => <TaskRow key={t.id} t={t} />)}</ul></Card>}
      <Card title="Today's tasks">
        {todays.length ? <ul className="divide-y">{todays.map((t) => <TaskRow key={t.id} t={t} />)}</ul> : <p className="py-6 text-center text-sm text-muted-foreground">No tasks for today</p>}
      </Card>
      {reviews.length > 0 && <Card title="My reviews" link="/staff/workflow/review"><p className="text-sm">{reviews.length} task{reviews.length > 1 ? "s" : ""} waiting for your review.</p></Card>}
    </div>
  );
}

export function ReviewQueuePage() {
  useScheduler();
  const e = useEmployeeCtx();
  const s = useWorkflow((x) => x);
  const emps = useHR((x) => x.employees);
  const q = reviewQueue(s, e.id);
  const [comment, setComment] = useState<Record<string, string>>({});
  return (
    <div className="space-y-5">
      <PageHeader title="Review Queue" subtitle="Accept in one tap; returning needs a comment" />
      <Card>
        {q.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">Nothing to review</p> : (
          <ul className="divide-y">
            {q.map((t) => (
              <li key={t.id} className="space-y-2 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{t.title}</p>
                  <span className="text-xs text-muted-foreground">{emps.find((x) => x.id === t.assignee)?.name ?? t.assignee} · {fmtDate(t.dueAt)}</span>
                </div>
                {t.evidence.map((ev, i) => <p key={i} className="text-xs">Evidence: {ev.value}</p>)}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input className={inp} placeholder="Comment (required to return)" value={comment[t.id] ?? ""} onChange={(x) => setComment({ ...comment, [t.id]: x.target.value })} />
                  <div className="flex gap-2">
                    <button type="button" className={`${btn} bg-success text-success-foreground`} onClick={() => ok(reviewTask(t.id, e.id, "accepted", comment[t.id] ?? ""), "Verified")}>Accept</button>
                    <button type="button" className={`${btn} border`} onClick={() => ok(reviewTask(t.id, e.id, "returned", comment[t.id] ?? ""), "Returned")}>Return</button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

const REQ_FORMS: Record<Exclude<RequestType, "incident">, { label: string; fields: { k: string; label: string; type?: string }[] }> = {
  leave: { label: "Staff leave", fields: [{ k: "from", label: "From", type: "date" }, { k: "days", label: "Days", type: "number" }, { k: "reason", label: "Reason" }, { k: "handover", label: "Handover to" }] },
  absence: { label: "Teacher absence", fields: [{ k: "date", label: "Date", type: "date" }, { k: "periods", label: "Periods" }, { k: "reason", label: "Reason" }] },
  purchase: { label: "Routine purchase", fields: [{ k: "item", label: "Item" }, { k: "qty", label: "Quantity" }, { k: "amount", label: "Amount (৳)", type: "number" }, { k: "reason", label: "Why needed" }] },
  complaint: { label: "Parent complaint", fields: [{ k: "studentId", label: "Student ID" }, { k: "parent", label: "Parent name" }, { k: "details", label: "Complaint" }] },
};

export function RequestsPage() {
  const e = useEmployeeCtx();
  const s = useWorkflow((x) => x);
  const [type, setType] = useState<keyof typeof REQ_FORMS>("leave");
  const [form, setForm] = useState<Record<string, string>>({});
  const list = s.requests.filter((r) => r.requester === e.id && canSee(s, e.id, r));
  return (
    <div className="space-y-5">
      <PageHeader title="Requests" subtitle="Leave, absence, purchase and complaints — one path, one decision" />
      <Card title="New request">
        <div className="mb-3 flex flex-wrap gap-1">
          {(Object.keys(REQ_FORMS) as (keyof typeof REQ_FORMS)[]).map((k) => (
            <button key={k} type="button" onClick={() => { setType(k); setForm({}); }} className={`${btn} ${type === k ? "bg-primary text-primary-foreground" : "border text-muted-foreground"}`}>{REQ_FORMS[k].label}</button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {REQ_FORMS[type].fields.map((f) => (
            <label key={f.k} className="text-xs font-medium text-muted-foreground">{f.label}
              <input type={f.type ?? "text"} className={`${inp} mt-1`} value={form[f.k] ?? ""} onChange={(x) => setForm({ ...form, [f.k]: x.target.value })} />
            </label>
          ))}
        </div>
        <button type="button" className={`${btn} mt-3 bg-primary text-primary-foreground`} onClick={() => {
          const r = createRequest(type, e.id, form); ok(r, "Request sent"); if (!r) setForm({});
        }}>Send request</button>
      </Card>
      <Card title="My requests">
        {list.length === 0 ? <p className="py-4 text-center text-sm text-muted-foreground">No requests yet</p> : (
          <ul className="divide-y">{list.map((r) => <RequestLine key={r.id} r={r} />)}</ul>
        )}
      </Card>
    </div>
  );
}

function RequestLine({ r }: { r: Request }) {
  return (
    <li className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
      <span className="min-w-0 flex-1 truncate font-medium">{r.title}</span>
      {r.approval && <StatusPill label="Approval" value={r.approval.status} />}
      {r.ack && <StatusPill label="Ack" value={r.ack.status} />}
      <span className="text-xs text-muted-foreground">{fmtDate(r.createdAt)}</span>
    </li>
  );
}

export function AuditLogPage() {
  const e = useEmployeeCtx();
  const s = useWorkflow((x) => x);
  const roles = rolesOf(s, e.id);
  const allowed = roles.includes("CHAIRMAN") || roles.includes("PRINCIPAL") || roles.includes("QUALITY_REVIEWER");
  const rows = useMemo(() => [...s.audit].reverse().filter((a) => {
    if (roles.includes("CHAIRMAN")) return true;
    const r = s.requests.find((x) => x.id === a.entityId);
    return !r || r.confidentiality === "normal";
  }), [s, roles]);
  if (!allowed) return <Card><p className="py-6 text-center text-sm text-muted-foreground">Only the Chairman, Principal and Quality Reviewer can view the audit log.</p></Card>;
  return (
    <div className="space-y-5">
      <PageHeader title="Audit Log" subtitle="Append-only: every status change, decision and restricted view" />
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-2">When</th><th>Who</th><th>Record</th><th>Field</th><th>Before → After</th><th>Reason</th></tr></thead>
            <tbody className="divide-y">
              {rows.map((a) => <tr key={a.id}><td className="py-2">{new Date(a.at).toLocaleString("en-GB")}</td><td>{a.by}</td><td>{a.entity} {a.entityId}</td><td>{a.field}</td><td>{a.oldValue || "—"} → {a.newValue}</td><td>{a.reason ?? ""}</td></tr>)}
              {rows.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-muted-foreground">No entries yet</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/** Chairman dashboard additions: urgent, decisions, acknowledgements, weekly execution summary. */
export function ChairmanPanels() {
  useScheduler();
  const e = useEmployeeCtx();
  const s = useWorkflow((x) => x);
  const emps = useHR((x) => x.employees);
  const { urgent, decisions, acks } = chairmanView(s, e.id);
  const [comment, setComment] = useState<Record<string, string>>({});
  const d = new Date();
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  const wk = executionStats(s, iso(new Date(d.getTime() - 6 * 864e5)), iso(d));
  const prev = executionStats(s, iso(new Date(d.getTime() - 13 * 864e5)), iso(new Date(d.getTime() - 7 * 864e5)));
  const incidents = s.requests.filter((r) => r.type === "incident" && !r.closed).length;
  const complaints = s.requests.filter((r) => r.type === "complaint" && !r.closed);
  const name = (id: string) => emps.find((x) => x.id === id)?.name ?? id;

  return (
    <div className="space-y-4">
      <Card title="1 · Urgent exceptions">
        {urgent.length === 0 ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><CheckCircle2 className="size-4 text-success" /> No urgent issues</p> : (
          <ul className="divide-y">{urgent.map((u) => <li key={u.id} className="flex items-center gap-2 py-2 text-sm"><ShieldAlert className="size-4 shrink-0 text-destructive" /><span className="flex-1">{u.text}</span><span className="text-xs text-muted-foreground">{fmtDate(u.at)}</span></li>)}</ul>
        )}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`2 · Your decision needed (${decisions.length})`}>
          {decisions.length === 0 ? <p className="py-3 text-sm text-muted-foreground">Nothing waiting for approval</p> : (
            <ul className="divide-y">
              {decisions.map((r) => {
                const days = workingDaysSince(r.createdAt);
                return (
                  <li key={r.id} className="space-y-2 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold">{r.title}</p>
                      <span className="text-xs text-muted-foreground">{name(r.requester)} · {days} working day{days === 1 ? "" : "s"}{days >= 3 ? " · overdue" : ""}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{Object.entries(r.payload).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>
                    <input className={inp} placeholder="Comment (required to reject or return)" value={comment[r.id] ?? ""} onChange={(x) => setComment({ ...comment, [r.id]: x.target.value })} />
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={`${btn} bg-success text-success-foreground`} onClick={() => ok(decide(r.id, e.id, "approved", comment[r.id]), "Approved")}><ThumbsUp className="size-3.5" />Approve</button>
                      <button type="button" className={`${btn} bg-destructive text-destructive-foreground`} onClick={() => ok(decide(r.id, e.id, "rejected", comment[r.id]), "Rejected")}><ThumbsDown className="size-3.5" />Reject</button>
                      <button type="button" className={`${btn} border`} onClick={() => ok(decide(r.id, e.id, "returned_for_change", comment[r.id]), "Returned for change")}><Undo2 className="size-3.5" />Return</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card title={`3 · Your acknowledgement needed (${acks.length})`}>
          {acks.length === 0 ? <p className="py-3 text-sm text-muted-foreground">Nothing to acknowledge</p> : (
            <ul className="divide-y">
              {acks.map((r) => (
                <li key={r.id} className="space-y-2 py-3" onMouseEnter={() => markSeen(r.id, e.id)} onFocus={() => markSeen(r.id, e.id)}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{r.title}</p>
                    <StatusPill label="Ack" value={r.ack!.status} />
                  </div>
                  {r.confidentiality === "restricted_safety" ? <p className="text-xs text-muted-foreground">Restricted record — details only in the DSL file.</p> : <p className="text-xs text-muted-foreground">{r.payload["details"]}</p>}
                  <div className="flex gap-2">
                    <input className={inp} placeholder="Optional comment" value={comment[r.id] ?? ""} onChange={(x) => setComment({ ...comment, [r.id]: x.target.value })} />
                    <button type="button" className={`${btn} bg-primary text-primary-foreground`} onClick={() => ok(acknowledge(r.id, e.id, comment[r.id]), "Acknowledged")}>Acknowledge</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Card title="4 · This week's summary" link="/staff/workflow/audit">
        <ul className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <Metric label="Tasks done on time" value={`${wk.pct}%`} prev={`${prev.pct}%`} />
          <Metric label="Overdue / blocked" value={`${wk.overdue} / ${wk.blocked}`} prev={`${prev.overdue} / ${prev.blocked}`} />
          <Metric label="Open parent complaints" value={String(complaints.length)} prev={complaints.length ? `oldest ${Math.max(...complaints.map((c) => workingDaysSince(c.createdAt)))}d` : "—"} />
          <Metric label="Open safety incidents" value={String(incidents)} prev="count only" />
        </ul>
        <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">Nothing is ever auto-approved — items past their time only show as overdue. <Link to="/staff/workflow/my-day" className="font-semibold text-primary">Open My Day</Link></p>
      </Card>
    </div>
  );
}
function Metric({ label, value, prev }: { label: string; value: string; prev: string }) {
  return <li className="rounded-2xl bg-muted/40 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-bold text-primary">{value}</p><p className="text-[11px] text-muted-foreground">Last week: {prev}</p></li>;
}
