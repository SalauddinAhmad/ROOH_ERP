import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  ShieldAlert,
  ThumbsDown,
  ThumbsUp,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader, Pill, StatCard } from "./ui";
import { useEmployeeCtx } from "./context";
import { useAcademics } from "@/lib/academic-store";
import { useHR } from "@/lib/hr-store";
import { fmtDate } from "@/lib/portal-data";
import {
  acknowledge,
  blockTask,
  canSee,
  canSeeTask,
  chairmanView,
  createRequest,
  decide,
  executionStats,
  generateTasks,
  isOverdue,
  markSeen,
  reviewQueue,
  reviewTask,
  roleName,
  rolesOf,
  startTask,
  submitTask,
  useWorkflow,
  workingDaysSince,
  BREACHES,
  DISCOUNT_POLICY_PCT,
  SEVERITIES,
  updateSafetyCase,
  ROLES,
  addTemplate,
  assignRole,
  endAssignment,
  retireTemplate,
  holderOf,
  type EvidenceType,
  type Request,
  type RequestType,
  type RoleCode,
  type Task,
  AUTO_LABEL,
} from "@/lib/workflow-store";

const today = () => new Date().toISOString().slice(0, 10);
const inp =
  "w-full rounded-xl border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring";
const btn =
  "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition disabled:opacity-50";
const ok = (r: string | null, msg: string) => (r ? toast.error(r) : toast.success(msg));

const STATUS_TONE: Record<string, "neutral" | "brand" | "success" | "danger"> = {
  open: "neutral",
  in_progress: "brand",
  blocked: "danger",
  submitted: "brand",
  returned: "danger",
  verified: "success",
  cancelled: "neutral",
  pending: "brand",
  seen: "neutral",
  acknowledged: "success",
  approved: "success",
  rejected: "danger",
  returned_for_change: "danger",
};
export function StatusPill({ label, value }: { label: string; value: string }) {
  return (
    <Pill tone={STATUS_TONE[value] ?? "neutral"}>
      {label}: {value.replace(/_/g, " ")}
    </Pill>
  );
}

/** Generate today's tasks once per visit; attendance tasks complete from the attendance module. */
function useScheduler() {
  const att = useAcademics((s) => s.attendance);
  const diary = useAcademics((s) => s.diary);
  const taken = Object.keys(att).some((k) => k.endsWith(`|${today()}`));
  const wrote = diary.some((d) => d.date === today());
  useEffect(() => {
    generateTasks(today(), { attendanceTaken: taken, diaryWritten: wrote });
  }, [taken, wrote]);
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
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-start gap-3 text-left"
      >
        <span
          className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border ${closed ? "border-success bg-success/15 text-success" : "border-muted-foreground/30"}`}
        >
          {closed && <CheckCircle2 className="size-4" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{t.title}</span>
          <span className="mt-1 flex flex-wrap gap-1.5">
            <StatusPill label="Task" value={t.status} />
            {isOverdue(t) && <Pill tone="danger">Overdue</Pill>}
            {t.priority !== "routine" && (
              <Pill tone={t.priority === "urgent" ? "danger" : "brand"}>{t.priority}</Pill>
            )}
            {t.source === "auto" && <Pill tone="success">Auto from ERP</Pill>}
          </span>
        </span>
        <span className="shrink-0 text-xs text-muted-foreground">{fmtDate(t.dueAt)}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-3 rounded-2xl bg-muted/40 p-3 text-sm">
          <p>
            <span className="text-muted-foreground">Expected:</span> {t.expected}
          </p>
          <p className="text-xs text-muted-foreground">
            Role: {roleName(t.role)} · Evidence: {t.evidenceType.replace("_", " ")}
            {t.evidenceRequired ? " (required)" : " (optional)"}
            {t.reviewerRole ? ` · Reviewer: ${roleName(t.reviewerRole)}` : " · No review needed"}
          </p>
          {t.blockedReason && (
            <p className="text-destructive">
              Blocked: {t.blockedReason} · informed {t.blockedTold}
            </p>
          )}
          {t.reviewComment && <p className="text-destructive">Reviewer: {t.reviewComment}</p>}
          {t.evidence.map((ev, i) => (
            <p key={i} className="text-xs">
              Evidence: {ev.value} · {fmtDate(ev.at)}
            </p>
          ))}
          {mine && !closed && (
            <>
              <div className="flex gap-1 rounded-full border bg-card p-1 text-xs w-fit">
                {(["submit", "block"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    className={`rounded-full px-3 py-1 font-semibold ${mode === m ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                  >
                    {m === "submit" ? "Update" : "Blocked"}
                  </button>
                ))}
              </div>
              {mode === "submit" ? (
                <div className="flex flex-col gap-2 sm:flex-row">
                  {t.evidenceType !== "none" && (
                    <input
                      className={inp}
                      inputMode={t.evidenceType === "number" ? "numeric" : "text"}
                      placeholder={t.evidenceType === "number" ? "Number" : "Evidence / note"}
                      value={val}
                      onChange={(x) => setVal(x.target.value)}
                    />
                  )}
                  <div className="flex gap-2">
                    {t.status === "open" && (
                      <button
                        type="button"
                        className={`${btn} border`}
                        onClick={() => ok(startTask(t.id, e.id), "Marked in progress")}
                      >
                        Start
                      </button>
                    )}
                    <button
                      type="button"
                      className={`${btn} bg-primary text-primary-foreground`}
                      onClick={() =>
                        ok(
                          submitTask(t.id, e.id, { value: val }),
                          t.reviewerRole ? "Submitted for review" : "Done",
                        )
                      }
                    >
                      {t.reviewerRole ? "Submit" : "Done"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  <input
                    className={inp}
                    placeholder="Why is it blocked?"
                    value={reason}
                    onChange={(x) => setReason(x.target.value)}
                  />
                  <input
                    className={inp}
                    placeholder="Who did you inform?"
                    value={told}
                    onChange={(x) => setTold(x.target.value)}
                  />
                  <button
                    type="button"
                    className={`${btn} bg-destructive text-destructive-foreground`}
                    onClick={() => ok(blockTask(t.id, e.id, reason, told), "Line manager notified")}
                  >
                    Mark blocked
                  </button>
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
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 text-left"
      >
        <ShieldAlert className="size-5 text-destructive" />
        <span className="flex-1">
          <span className="block text-sm font-bold text-destructive">Report a concern</span>
          <span className="text-xs text-muted-foreground">
            Child safety · goes straight to the DSL and Chairman
          </span>
        </span>
      </button>
      {open && (
        <div className="mt-3 space-y-2">
          <textarea
            className={inp}
            rows={3}
            placeholder="What happened? Who, where, when."
            value={details}
            onChange={(x) => setDetails(x.target.value)}
          />
          <input
            className={inp}
            placeholder="Staff ID involved (optional, kept hidden from them)"
            value={accused}
            onChange={(x) => setAccused(x.target.value)}
          />
          <button
            type="button"
            className={`${btn} bg-destructive text-destructive-foreground`}
            onClick={() => {
              const r = createRequest("incident", e.id, { details, accusedId: accused });
              ok(r, "Reported. The DSL and Chairman have been alerted.");
              if (!r) {
                setDetails("");
                setAccused("");
                setOpen(false);
              }
            }}
          >
            Send report
          </button>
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
      <PageHeader
        title="My Day"
        subtitle={
          roles.length
            ? roles.map(roleName).join(" · ")
            : "No post assigned yet — ask the Principal"
        }
      />
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          icon={CheckCircle2}
          label="Today"
          value={`${todays.filter((t) => ["submitted", "verified"].includes(t.status)).length}/${todays.length}`}
          sub="tasks done"
        />
        <StatCard
          icon={AlertTriangle}
          label="Overdue"
          value={String(overdue.length)}
          tone={overdue.length ? "danger" : "success"}
        />
        <StatCard
          icon={Eye}
          label="To review"
          value={String(reviews.length)}
          tone={reviews.length ? "brand" : "default"}
        />
        <StatCard icon={Undo2} label="Waiting on others" value={String(waiting.length)} />
      </section>
      <ConcernButton />
      {overdue.length > 0 && (
        <Card title="Overdue">
          <ul className="divide-y">
            {overdue.map((t) => (
              <TaskRow key={t.id} t={t} />
            ))}
          </ul>
        </Card>
      )}
      <Card title="Today's tasks">
        {todays.length ? (
          <ul className="divide-y">
            {todays.map((t) => (
              <TaskRow key={t.id} t={t} />
            ))}
          </ul>
        ) : (
          <p className="py-6 text-center text-sm text-muted-foreground">No tasks for today</p>
        )}
      </Card>
      {reviews.length > 0 && (
        <Card title="My reviews" link="/staff/workflow/review">
          <p className="text-sm">
            {reviews.length} task{reviews.length > 1 ? "s" : ""} waiting for your review.
          </p>
        </Card>
      )}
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
        {q.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Nothing to review</p>
        ) : (
          <ul className="divide-y">
            {q.map((t) => (
              <li key={t.id} className="space-y-2 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{t.title}</p>
                  <span className="text-xs text-muted-foreground">
                    {emps.find((x) => x.id === t.assignee)?.name ?? t.assignee} · {fmtDate(t.dueAt)}
                  </span>
                </div>
                {t.evidence.map((ev, i) => (
                  <p key={i} className="text-xs">
                    Evidence: {ev.value}
                  </p>
                ))}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    className={inp}
                    placeholder="Comment (required to return)"
                    value={comment[t.id] ?? ""}
                    onChange={(x) => setComment({ ...comment, [t.id]: x.target.value })}
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className={`${btn} bg-success text-success-foreground`}
                      onClick={() =>
                        ok(reviewTask(t.id, e.id, "accepted", comment[t.id] ?? ""), "Verified")
                      }
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      className={`${btn} border`}
                      onClick={() =>
                        ok(reviewTask(t.id, e.id, "returned", comment[t.id] ?? ""), "Returned")
                      }
                    >
                      Return
                    </button>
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

const REQ_FORMS: Record<
  Exclude<RequestType, "incident">,
  {
    label: string;
    fields: { k: string; label: string; type?: string; options?: readonly string[] }[];
  }
> = {
  leave: {
    label: "Staff leave",
    fields: [
      { k: "from", label: "From", type: "date" },
      { k: "days", label: "Days", type: "number" },
      { k: "reason", label: "Reason" },
      { k: "handover", label: "Handover to" },
    ],
  },
  absence: {
    label: "Teacher absence",
    fields: [
      { k: "date", label: "Date", type: "date" },
      { k: "periods", label: "Periods" },
      { k: "reason", label: "Reason" },
    ],
  },
  purchase: {
    label: "Routine purchase",
    fields: [
      { k: "item", label: "Item" },
      { k: "qty", label: "Quantity" },
      { k: "amount", label: "Amount (৳)", type: "number" },
      { k: "reason", label: "Why needed" },
    ],
  },
  discount: {
    label: "Fee discount",
    fields: [
      { k: "studentId", label: "Student ID" },
      {
        k: "percent",
        label: `Discount % (over ${DISCOUNT_POLICY_PCT}% goes to Chairman)`,
        type: "number",
      },
      { k: "reason", label: "Guardian's reason" },
    ],
  },
  warning: {
    label: "Staff warning",
    fields: [
      { k: "staffId", label: "Staff ID" },
      { k: "severity", label: "Severity", options: ["minor", "zero_tolerance"] },
      { k: "breach", label: "Breach (zero-tolerance only)", options: BREACHES },
      { k: "details", label: "What happened" },
    ],
  },
  complaint: {
    label: "Parent complaint",
    fields: [
      { k: "studentId", label: "Student ID" },
      { k: "parent", label: "Parent name" },
      { k: "details", label: "Complaint" },
    ],
  },
};

export function RequestsPage() {
  const e = useEmployeeCtx();
  const s = useWorkflow((x) => x);
  const [type, setType] = useState<keyof typeof REQ_FORMS>("leave");
  const [form, setForm] = useState<Record<string, string>>({});
  const list = s.requests.filter((r) => r.requester === e.id && canSee(s, e.id, r));
  return (
    <div className="space-y-5">
      <PageHeader
        title="Requests"
        subtitle="Leave, absence, purchase and complaints — one path, one decision"
      />
      <Card title="New request">
        <div className="mb-3 flex flex-wrap gap-1">
          {(Object.keys(REQ_FORMS) as (keyof typeof REQ_FORMS)[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setType(k);
                setForm({});
              }}
              className={`${btn} ${type === k ? "bg-primary text-primary-foreground" : "border text-muted-foreground"}`}
            >
              {REQ_FORMS[k].label}
            </button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {REQ_FORMS[type].fields.map((f) => (
            <label key={f.k} className="text-xs font-medium text-muted-foreground">
              {f.label}
              {f.options ? (
                <select
                  className={`${inp} mt-1`}
                  value={form[f.k] ?? ""}
                  onChange={(x) => setForm({ ...form, [f.k]: x.target.value })}
                >
                  <option value="">Select</option>
                  {f.options.map((o) => (
                    <option key={o} value={o}>
                      {o.replace(/_/g, " ")}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type={f.type ?? "text"}
                  className={`${inp} mt-1`}
                  value={form[f.k] ?? ""}
                  onChange={(x) => setForm({ ...form, [f.k]: x.target.value })}
                />
              )}
            </label>
          ))}
        </div>
        <button
          type="button"
          className={`${btn} mt-3 bg-primary text-primary-foreground`}
          onClick={() => {
            const r = createRequest(type, e.id, form);
            ok(r, "Request sent");
            if (!r) setForm({});
          }}
        >
          Send request
        </button>
      </Card>
      <Card title="My requests">
        {list.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">No requests yet</p>
        ) : (
          <ul className="divide-y">
            {list.map((r) => (
              <RequestLine key={r.id} r={r} />
            ))}
          </ul>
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
  const allowed =
    roles.includes("CHAIRMAN") || roles.includes("PRINCIPAL") || roles.includes("QUALITY_REVIEWER");
  const rows = useMemo(
    () =>
      [...s.audit].reverse().filter((a) => {
        if (roles.includes("CHAIRMAN")) return true;
        const r = s.requests.find((x) => x.id === a.entityId);
        return !r || r.confidentiality === "normal";
      }),
    [s, roles],
  );
  if (!allowed)
    return (
      <Card>
        <p className="py-6 text-center text-sm text-muted-foreground">
          Only the Chairman, Principal and Quality Reviewer can view the audit log.
        </p>
      </Card>
    );
  return (
    <div className="space-y-5">
      <PageHeader
        title="Audit Log"
        subtitle="Append-only: every status change, decision and restricted view"
      />
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="py-2">When</th>
                <th>Who</th>
                <th>Record</th>
                <th>Field</th>
                <th>Before → After</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((a) => (
                <tr key={a.id}>
                  <td className="py-2">{new Date(a.at).toLocaleString("en-GB")}</td>
                  <td>{a.by}</td>
                  <td>
                    {a.entity} {a.entityId}
                  </td>
                  <td>{a.field}</td>
                  <td>
                    {a.oldValue || "—"} → {a.newValue}
                  </td>
                  <td>{a.reason ?? ""}</td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-muted-foreground">
                    No entries yet
                  </td>
                </tr>
              )}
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
  const prev = executionStats(
    s,
    iso(new Date(d.getTime() - 13 * 864e5)),
    iso(new Date(d.getTime() - 7 * 864e5)),
  );
  const incidents = s.requests.filter((r) => r.type === "incident" && !r.closed).length;
  const complaints = s.requests.filter((r) => r.type === "complaint" && !r.closed);
  const name = (id: string) => emps.find((x) => x.id === id)?.name ?? id;

  return (
    <div className="space-y-4">
      <Card title="1 · Urgent exceptions">
        {urgent.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CheckCircle2 className="size-4 text-success" /> No urgent issues
          </p>
        ) : (
          <ul className="divide-y">
            {urgent.map((u) => (
              <li key={u.id} className="flex items-center gap-2 py-2 text-sm">
                <ShieldAlert className="size-4 shrink-0 text-destructive" />
                <span className="flex-1">{u.text}</span>
                <span className="text-xs text-muted-foreground">{fmtDate(u.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <DecisionsCard title={`2 · Your decision needed (${decisions.length})`} />
        <Card title={`3 · Your acknowledgement needed (${acks.length})`}>
          {acks.length === 0 ? (
            <p className="py-3 text-sm text-muted-foreground">Nothing to acknowledge</p>
          ) : (
            <ul className="divide-y">
              {acks.map((r) => (
                <li
                  key={r.id}
                  className="space-y-2 py-3"
                  onMouseEnter={() => markSeen(r.id, e.id)}
                  onFocus={() => markSeen(r.id, e.id)}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{r.title}</p>
                    <StatusPill label="Ack" value={r.ack!.status} />
                  </div>
                  {r.confidentiality === "restricted_safety" ? (
                    <p className="text-xs text-muted-foreground">
                      Restricted record — details only in the DSL file.
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">{r.payload["details"]}</p>
                  )}
                  <div className="flex gap-2">
                    <input
                      className={inp}
                      placeholder="Optional comment"
                      value={comment[r.id] ?? ""}
                      onChange={(x) => setComment({ ...comment, [r.id]: x.target.value })}
                    />
                    <button
                      type="button"
                      className={`${btn} bg-primary text-primary-foreground`}
                      onClick={() => ok(acknowledge(r.id, e.id, comment[r.id]), "Acknowledged")}
                    >
                      Acknowledge
                    </button>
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
          <Metric
            label="Overdue / blocked"
            value={`${wk.overdue} / ${wk.blocked}`}
            prev={`${prev.overdue} / ${prev.blocked}`}
          />
          <Metric
            label="Open parent complaints"
            value={String(complaints.length)}
            prev={
              complaints.length
                ? `oldest ${Math.max(...complaints.map((c) => workingDaysSince(c.createdAt)))}d`
                : "—"
            }
          />
          <Link to="/staff/workflow/safeguarding">
            <Metric label="Open safety incidents" value={String(incidents)} prev="open DSL cases" />
          </Link>
        </ul>
        <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">
          Nothing is ever auto-approved — items past their time only show as overdue.{" "}
          <Link to="/staff/workflow/my-day" className="font-semibold text-primary">
            Open My Day
          </Link>
        </p>
      </Card>
    </div>
  );
}
function Metric({ label, value, prev }: { label: string; value: string; prev: string }) {
  return (
    <li className="rounded-2xl bg-muted/40 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-bold text-primary">{value}</p>
      <p className="text-[11px] text-muted-foreground">Last week: {prev}</p>
    </li>
  );
}

export function RolesAdminPage() {
  const e = useEmployeeCtx();
  const s = useWorkflow((x) => x);
  const emps = useHR((x) => x.employees);
  const name = (id: string) => emps.find((x) => x.id === id)?.name ?? id;
  const [a, setA] = useState({
    empId: "",
    role: "CLASS_TEACHER" as RoleCode,
    scope: "",
    start: today(),
    end: "",
    acting: false,
    dsl: false,
  });
  const [t, setT] = useState({
    role: "CLASS_TEACHER" as RoleCode,
    name: "",
    expected: "",
    frequency: "daily" as "daily" | "weekly",
    evidence: "note" as EvidenceType,
    required: true,
    reviewerRole: "",
  });
  const sel = (v: string, on: (v: string) => void, opts: { v: string; l: string }[]) => (
    <select className={inp} value={v} onChange={(x) => on(x.target.value)}>
      {opts.map((o) => (
        <option key={o.v} value={o.v}>
          {o.l}
        </option>
      ))}
    </select>
  );
  const roleOpts = ROLES.map((r) => ({ v: r.code, l: r.name }));
  const d = today();
  return (
    <div className="space-y-5">
      <PageHeader
        title="Posts & JD Tasks"
        subtitle="Who holds which post, acting cover, and the routine tasks each post gets"
      />
      <Card title="Posts">
        <ul className="divide-y">
          {ROLES.map((r) => {
            const rows = s.assignments.filter((x) => x.role === r.code);
            return (
              <li key={r.code} className="py-2.5 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-48 font-semibold">{r.name}</span>
                  {!holderOf(s, r.code) && <Pill tone="danger">Vacant</Pill>}
                  {rows.map((x) => {
                    const active = x.start <= d && (!x.end || x.end >= d);
                    return (
                      <span
                        key={x.id}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${active ? "" : "opacity-50 line-through"}`}
                      >
                        {name(x.empId)}
                        {x.scope !== "SCHOOL" ? ` · ${x.scope}` : ""}
                        {x.acting ? " · acting" : ""}
                        {x.dsl ? " · DSL" : ""}
                        {x.end ? ` · until ${fmtDate(x.end)}` : ""}
                        {active && (
                          <button
                            type="button"
                            className="font-semibold text-destructive"
                            onClick={() =>
                              ok(endAssignment(x.id, e.id), "Post ended — open tasks moved on")
                            }
                          >
                            End
                          </button>
                        )}
                      </span>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>
      <Card title="Assign a post">
        <div className="grid gap-2 sm:grid-cols-3">
          {sel(a.empId, (v) => setA({ ...a, empId: v }), [
            { v: "", l: "Select staff" },
            ...emps.map((x) => ({ v: x.id, l: `${x.name} · ${x.id}` })),
          ])}
          {sel(a.role, (v) => setA({ ...a, role: v as RoleCode }), roleOpts)}
          <input
            className={inp}
            placeholder="Scope (e.g. PRIMARY, Grade 4)"
            value={a.scope}
            onChange={(x) => setA({ ...a, scope: x.target.value })}
          />
          <label className="text-xs text-muted-foreground">
            Start
            <input
              type="date"
              className={inp}
              value={a.start}
              onChange={(x) => setA({ ...a, start: x.target.value })}
            />
          </label>
          <label className="text-xs text-muted-foreground">
            End (optional)
            <input
              type="date"
              className={inp}
              value={a.end}
              onChange={(x) => setA({ ...a, end: x.target.value })}
            />
          </label>
          <div className="flex items-center gap-4 text-sm">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={a.acting}
                onChange={(x) => setA({ ...a, acting: x.target.checked })}
              />
              Acting
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={a.dsl}
                onChange={(x) => setA({ ...a, dsl: x.target.checked })}
              />
              DSL
            </label>
          </div>
        </div>
        <button
          type="button"
          className={`${btn} mt-3 bg-primary text-primary-foreground`}
          onClick={() => {
            const r = assignRole(e.id, {
              empId: a.empId,
              role: a.role,
              scope: a.scope,
              start: a.start,
              ...(a.end ? { end: a.end } : {}),
              acting: a.acting,
              dsl: a.dsl,
            });
            ok(r, "Post assigned");
          }}
        >
          Assign
        </button>
      </Card>
      <Card title="JD routine tasks">
        <ul className="divide-y">
          {s.templates.map((x) => (
            <li
              key={x.id}
              className={`flex flex-wrap items-center gap-2 py-2.5 text-sm ${x.retired ? "opacity-50" : ""}`}
            >
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{x.name}</span>{" "}
                <span className="text-xs text-muted-foreground">
                  · {roleName(x.role)} · {x.frequency} · evidence {x.evidence}
                  {x.required ? "" : " (optional)"}
                  {x.reviewerRole ? ` · review by ${roleName(x.reviewerRole)}` : ""}
                  {x.autoCheck ? ` · auto from ${AUTO_LABEL[x.autoCheck]}` : ""}
                </span>
              </span>
              {x.retired ? (
                <Pill>Retired</Pill>
              ) : (
                <button
                  type="button"
                  className={`${btn} border`}
                  onClick={() =>
                    ok(retireTemplate(x.id, e.id), "Retired — past tasks keep their history")
                  }
                >
                  Retire
                </button>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-4 grid gap-2 border-t pt-4 sm:grid-cols-3">
          {sel(t.role, (v) => setT({ ...t, role: v as RoleCode }), roleOpts)}
          <input
            className={inp}
            placeholder="Task name"
            value={t.name}
            onChange={(x) => setT({ ...t, name: x.target.value })}
          />
          <input
            className={inp}
            placeholder="Expected result"
            value={t.expected}
            onChange={(x) => setT({ ...t, expected: x.target.value })}
          />
          {sel(t.frequency, (v) => setT({ ...t, frequency: v as "daily" | "weekly" }), [
            { v: "daily", l: "Daily" },
            { v: "weekly", l: "Weekly" },
          ])}
          {sel(
            t.evidence,
            (v) => setT({ ...t, evidence: v as EvidenceType }),
            ["none", "note", "checklist", "number", "file", "linked_record"].map((v) => ({
              v,
              l: `Evidence: ${v.replace("_", " ")}`,
            })),
          )}
          {sel(t.reviewerRole, (v) => setT({ ...t, reviewerRole: v }), [
            { v: "", l: "No review" },
            ...roleOpts.map((o) => ({ ...o, l: `Reviewer: ${o.l}` })),
          ])}
          <label className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              checked={t.required}
              onChange={(x) => setT({ ...t, required: x.target.checked })}
            />
            Evidence required
          </label>
        </div>
        <button
          type="button"
          className={`${btn} mt-3 bg-primary text-primary-foreground`}
          onClick={() => {
            const r = addTemplate(e.id, {
              role: t.role,
              name: t.name,
              expected: t.expected,
              frequency: t.frequency,
              evidence: t.evidence,
              required: t.evidence !== "none" && t.required,
              ...(t.reviewerRole ? { reviewerRole: t.reviewerRole as RoleCode } : {}),
            });
            ok(r, "Task added — appears in My Day from the next day it applies");
            if (!r) setT({ ...t, name: "", expected: "" });
          }}
        >
          Add task
        </button>
      </Card>
    </div>
  );
}

export function PrincipalDashboardPage() {
  useScheduler();
  const e = useEmployeeCtx();
  const s = useWorkflow((x) => x);
  const emps = useHR((x) => x.employees);
  const [role, setRole] = useState("");
  const [dept, setDept] = useState("");
  const name = (id: string) => emps.find((x) => x.id === id)?.name ?? id;
  const deptOf = (id: string) => emps.find((x) => x.id === id)?.department ?? "—";
  const d = today();
  const wk = executionStats(s, new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10), d);
  const problems = s.tasks
    .filter((t) => t.confidentiality === "normal" && (t.status === "blocked" || isOverdue(t)))
    .filter((t) => (!role || t.role === role) && (!dept || deptOf(t.assignee) === dept));
  const depts = [...new Set(emps.map((x) => x.department))];
  const complaints = s.requests.filter((r) => r.type === "complaint" && !r.closed);
  const { decisions } = chairmanView(s, e.id);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Principal Dashboard"
        subtitle="Daily execution, overdue and blocked work, open complaints"
      />
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          icon={CheckCircle2}
          label="Done on time (7 days)"
          value={`${wk.pct}%`}
          sub={`${wk.done}/${wk.total} tasks`}
          tone="success"
        />
        <StatCard
          icon={AlertTriangle}
          label="Overdue"
          value={String(wk.overdue)}
          tone={wk.overdue ? "danger" : "default"}
        />
        <StatCard
          icon={Undo2}
          label="Blocked"
          value={String(wk.blocked)}
          tone={wk.blocked ? "danger" : "default"}
        />
        <StatCard
          icon={Eye}
          label="Waiting for my decision"
          value={String(decisions.length)}
          tone={decisions.length ? "brand" : "default"}
        />
      </section>
      <Card title="Overdue & blocked">
        <div className="mb-3 grid gap-2 sm:grid-cols-2">
          <select className={inp} value={role} onChange={(x) => setRole(x.target.value)}>
            <option value="">All posts</option>
            {ROLES.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </select>
          <select className={inp} value={dept} onChange={(x) => setDept(x.target.value)}>
            <option value="">All departments</option>
            {depts.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </div>
        {problems.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Nothing overdue or blocked
          </p>
        ) : (
          <ul className="divide-y">
            {problems.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{t.title}</span>{" "}
                  <span className="text-xs text-muted-foreground">
                    · {name(t.assignee)} · {roleName(t.role)} · {deptOf(t.assignee)}
                  </span>
                  {t.blockedReason && (
                    <span className="block text-xs text-destructive">
                      Blocked: {t.blockedReason}
                    </span>
                  )}
                </span>
                <StatusPill label="Task" value={t.status} />
                {isOverdue(t) && <Pill tone="danger">Overdue</Pill>}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title={`Open parent complaints (${complaints.length})`}>
        {complaints.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">No open complaints</p>
        ) : (
          <ul className="divide-y">
            {complaints.map((r) => (
              <li key={r.id} className="flex items-center gap-2 py-2.5 text-sm">
                <span className="flex-1">{r.title}</span>
                <span className="text-xs text-muted-foreground">
                  {workingDaysSince(r.createdAt)} working days open
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <DecisionsCard title={`My decisions (${decisions.length})`} />
    </div>
  );
}

export function DecisionsCard({ title }: { title: string }) {
  const e = useEmployeeCtx();
  const s = useWorkflow((x) => x);
  const emps = useHR((x) => x.employees);
  const { decisions } = chairmanView(s, e.id);
  const [comment, setComment] = useState<Record<string, string>>({});
  const name = (id: string) => emps.find((x) => x.id === id)?.name ?? id;
  return (
    <Card title={title}>
      {decisions.length === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">Nothing waiting for approval</p>
      ) : (
        <ul className="divide-y">
          {decisions.map((r) => {
            const days = workingDaysSince(r.createdAt);
            return (
              <li key={r.id} className="space-y-2 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{r.title}</p>
                  <span className="text-xs text-muted-foreground">
                    {name(r.requester)} · {days} working day{days === 1 ? "" : "s"}
                    {days >= 3 ? " · overdue" : ""}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {Object.entries(r.payload)
                    .filter(([, v]) => v)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(" · ")}
                </p>
                <input
                  className={inp}
                  placeholder="Comment (required to reject or return)"
                  value={comment[r.id] ?? ""}
                  onChange={(x) => setComment({ ...comment, [r.id]: x.target.value })}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={`${btn} bg-success text-success-foreground`}
                    onClick={() => ok(decide(r.id, e.id, "approved", comment[r.id]), "Approved")}
                  >
                    <ThumbsUp className="size-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    className={`${btn} bg-destructive text-destructive-foreground`}
                    onClick={() => ok(decide(r.id, e.id, "rejected", comment[r.id]), "Rejected")}
                  >
                    <ThumbsDown className="size-3.5" />
                    Reject
                  </button>
                  <button
                    type="button"
                    className={`${btn} border`}
                    onClick={() =>
                      ok(
                        decide(r.id, e.id, "returned_for_change", comment[r.id]),
                        "Returned for change",
                      )
                    }
                  >
                    <Undo2 className="size-3.5" />
                    Return
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export function SafeguardingPage() {
  const e = useEmployeeCtx();
  const s = useWorkflow((x) => x);
  const emps = useHR((x) => x.employees);
  const [draft, setDraft] = useState<
    Record<string, { action: string; severity: string; followUp: string }>
  >({});
  const name = (id: string) => emps.find((x) => x.id === id)?.name ?? id;
  const allowed =
    rolesOf(s, e.id).includes("CHAIRMAN") ||
    s.assignments.some((a) => a.empId === e.id && a.dsl && (!a.end || a.end >= today()));
  const cases = s.requests.filter((r) => r.type === "incident" && canSee(s, e.id, r));
  const open = cases.filter((r) => !r.closed);
  if (!allowed)
    return (
      <div className="space-y-5">
        <PageHeader title="Safeguarding (DSL)" subtitle="Confidential child-safety cases" />
        <Card>
          <p className="py-6 text-center text-sm text-muted-foreground">
            Only the Designated Safeguarding Lead and the Chairman can open this page. Use "Report a
            concern" to raise a case.
          </p>
        </Card>
      </div>
    );
  return (
    <div className="space-y-5">
      <PageHeader
        title="Safeguarding (DSL)"
        subtitle="Confidential — every opening is written to the audit log"
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard icon={ShieldAlert} label="Open cases" value={String(open.length)} />
        <StatCard
          icon={AlertTriangle}
          tone="danger"
          label="High / immediate"
          value={String(
            open.filter((r) => ["High", "Immediate danger"].includes(r.payload["severity"] ?? ""))
              .length,
          )}
        />
        <StatCard
          icon={Eye}
          label="Follow-up overdue"
          value={String(
            open.filter((r) => r.payload["followUp"] && r.payload["followUp"] < today()).length,
          )}
        />
      </div>
      {cases.length === 0 ? (
        <Card>
          <p className="py-6 text-center text-sm text-muted-foreground">No safety cases</p>
        </Card>
      ) : (
        cases.map((r) => {
          const d = draft[r.id] ?? {
            action: "",
            severity: r.payload["severity"] ?? "",
            followUp: r.payload["followUp"] ?? "",
          };
          const put = (p: Partial<typeof d>) => setDraft({ ...draft, [r.id]: { ...d, ...p } });
          const actions = Object.keys(r.payload)
            .filter((k) => k.startsWith("action_"))
            .sort((a, b) => Number(a.slice(7)) - Number(b.slice(7)));
          const save = (close: boolean) => {
            const res = updateSafetyCase(r.id, e.id, {
              action: d.action,
              ...(d.severity ? { severity: d.severity } : {}),
              ...(d.followUp ? { followUp: d.followUp } : {}),
              close,
            });
            ok(res, close ? "Case closed" : "Action recorded");
            if (!res) setDraft({ ...draft, [r.id]: { ...d, action: "" } });
          };
          return (
            <Card key={r.id} title={`${r.id} · ${fmtDate(r.createdAt)}`}>
              <div className="mb-2 flex flex-wrap gap-2">
                <Pill tone={r.closed ? "success" : "danger"}>{r.closed ? "Closed" : "Open"}</Pill>
                {r.payload["severity"] && <Pill tone="brand">{r.payload["severity"]}</Pill>}
                {r.payload["followUp"] && (
                  <Pill tone="neutral">Follow-up {fmtDate(r.payload["followUp"])}</Pill>
                )}
              </div>
              <p className="text-sm">{r.payload["details"]}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Reported by {name(r.requester)}
                {r.payload["accusedId"] ? ` · concerns ${r.payload["accusedId"]}` : ""}
              </p>
              {actions.length > 0 && (
                <ul className="mt-3 space-y-1 border-l-2 pl-3 text-xs">
                  {actions.map((k) => (
                    <li key={k}>{r.payload[k]}</li>
                  ))}
                </ul>
              )}
              {!r.closed && (
                <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
                  <input
                    className={inp}
                    placeholder="Action taken / outcome"
                    value={d.action}
                    onChange={(x) => put({ action: x.target.value })}
                  />
                  <select
                    className={inp}
                    value={d.severity}
                    onChange={(x) => put({ severity: x.target.value })}
                  >
                    <option value="">Severity</option>
                    {SEVERITIES.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    className={inp}
                    value={d.followUp}
                    onChange={(x) => put({ followUp: x.target.value })}
                    aria-label="Follow-up date"
                  />
                  <div className="flex gap-2 sm:col-span-3">
                    <button
                      type="button"
                      className={`${btn} bg-primary text-primary-foreground`}
                      onClick={() => save(false)}
                    >
                      Record action
                    </button>
                    <button type="button" className={`${btn} border`} onClick={() => save(true)}>
                      Close with outcome
                    </button>
                  </div>
                </div>
              )}
            </Card>
          );
        })
      )}
    </div>
  );
}

/** Plays a short alert tone + toast once per new urgent notice for the signed-in person's roles (staff area only). */
export function UrgentNoticeAlert({ empId }: { empId: string }) {
  const s = useWorkflow((x) => x);
  const roles = rolesOf(s, empId);
  const urgent = s.notices.filter((n) => n.level === "urgent" && roles.includes(n.toRole));
  const ids = urgent.map((n) => n.id).join(",");
  useEffect(() => {
    const KEY = `rooh-urgent-heard-${empId}`;
    let heard: string[] = [];
    try {
      heard = JSON.parse(localStorage.getItem(KEY) || "[]");
    } catch {
      /* ignore */
    }
    const fresh = urgent.filter((n) => !heard.includes(n.id));
    if (!fresh.length) return;
    localStorage.setItem(KEY, JSON.stringify([...heard, ...fresh.map((n) => n.id)].slice(-200)));
    try {
      const ctx = new AudioContext();
      [0, 0.25].forEach((t) => {
        const o = ctx.createOscillator(),
          g = ctx.createGain();
        o.frequency.value = 880;
        g.gain.setValueAtTime(0.15, ctx.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2);
        o.connect(g).connect(ctx.destination);
        o.start(ctx.currentTime + t);
        o.stop(ctx.currentTime + t + 0.2);
      });
    } catch {
      /* browser blocked sound until first tap */
    }
    fresh.forEach((n) => toast.error(`Urgent: ${n.text}`, { duration: 10000 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, empId]);
  return null;
}
