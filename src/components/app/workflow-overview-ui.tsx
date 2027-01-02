// Workflow screens: the Chairman's dashboard panels, posts and JD tasks, the Principal dashboard.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, Eye, ShieldAlert, Undo2 } from "lucide-react";
import { Card, PageHeader, Pill, StatCard } from "./ui";
import {
  btn,
  inp,
  StatusPill,
  useAction,
  useMyWorkflow,
  useWfName,
  WorkflowState,
} from "./workflow-ui";
import { DecisionsCard, PendingDecisions } from "./workflow-requests-ui";
import { fmtDate } from "@/lib/portal-data";
import { daysAgo, today } from "@/lib/dates";
import { workflow } from "@/lib/workflow-client";
import {
  AUTO_LABEL,
  chairmanView,
  EVIDENCE_TYPES,
  executionStats,
  isActiveOn,
  isOverdue,
  roleName,
  WF_ROLES,
  workingDaysSince,
  type AutoCheck,
  type WfRequestView,
} from "@/lib/workflow-rules";

/** Chairman dashboard additions: urgent, decisions, acknowledgements, weekly execution summary. */
export function ChairmanPanels() {
  const { data, failed } = useMyWorkflow();
  // Looking at an item records "seen" once; it changes neither approval nor acknowledgement.
  const seen = (r: WfRequestView) => {
    if (r.ackStatus === "pending") void workflow.markSeen(r.id);
  };
  const { busy, run } = useAction();
  const [comment, setComment] = useState<Record<string, string>>({});
  if (!data) return <WorkflowState failed={failed} />;
  const { urgent, acks, decisions } = chairmanView(data);
  const d = data.today;
  const wk = executionStats(data.tasks, daysAgo(6), d, d);
  const prev = executionStats(data.tasks, daysAgo(13), daysAgo(7), d);
  const complaints = data.requests.filter((r) => r.type === "complaint" && !r.closed);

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
                  onMouseEnter={() => seen(r)}
                  onFocus={() => seen(r)}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{r.title}</p>
                    <StatusPill label="Ack" value={r.ackStatus} />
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
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => workflow.acknowledge(r.id, comment[r.id] ?? ""),
                          "Acknowledged",
                        )
                      }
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
      {data.overseer && (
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
              <Metric
                label="Open safety incidents"
                value={String(data.openIncidents)}
                prev="open DSL cases"
              />
            </Link>
          </ul>
          <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">
            Nothing is ever auto-approved — items past their time only show as overdue.{" "}
            <Link to="/staff/workflow/my-day" className="font-semibold text-primary">
              Open My Day
            </Link>
          </p>
        </Card>
      )}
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
  const { data, failed } = useMyWorkflow();
  const { busy, run } = useAction();
  const name = useWfName();
  const [a, setA] = useState({
    empId: "",
    role: "" as string,
    scope: "",
    start: today(),
    end: "",
    acting: false,
    dsl: false,
  });
  const [t, setT] = useState({
    role: "CLASS_TEACHER" as string,
    name: "",
    expected: "",
    frequency: "daily" as "daily" | "weekly",
    evidence: "note",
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
  const roleOpts = WF_ROLES.map((r) => ({ v: r.code as string, l: r.name as string }));
  if (!data)
    return (
      <div className="space-y-5">
        <PageHeader title="Posts & JD Tasks" />
        <WorkflowState failed={failed} />
      </div>
    );
  const d = data.today;
  const postOpts = roleOpts.filter((o) => data.canAssign.includes(o.v));
  const post = data.canAssign.includes(a.role) ? a.role : (postOpts[0]?.v ?? "");
  return (
    <div className="space-y-5">
      <PageHeader
        title="Posts & JD Tasks"
        subtitle="Who holds which post, acting cover, and the routine tasks each post gets"
      />
      <Card title="Posts">
        <ul className="divide-y">
          {WF_ROLES.map((r) => {
            const rows = data.assignments.filter((x) => x.role === r.code);
            return (
              <li key={r.code} className="py-2.5 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-48 font-semibold">{r.name}</span>
                  {!rows.some((x) => isActiveOn(x, d)) && <Pill tone="danger">Vacant</Pill>}
                  {rows.map((x) => {
                    const active = isActiveOn(x, d);
                    return (
                      <span
                        key={x.id}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${active ? "" : "opacity-50 line-through"}`}
                      >
                        {name(x.empId)}
                        {x.scope !== "school" ? ` · ${x.scope}` : ""}
                        {x.acting ? " · acting" : ""}
                        {x.dsl ? " · DSL" : ""}
                        {x.endsOn ? ` · until ${fmtDate(x.endsOn)}` : ""}
                        {active && !x.endsOn && data.canAssign.includes(x.role) && (
                          <button
                            type="button"
                            className="font-semibold text-destructive"
                            disabled={busy}
                            onClick={() =>
                              void run(
                                () => workflow.endAssignment(x.id),
                                "Post ended — open tasks moved on",
                              )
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
      {postOpts.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Only the Chairman or Principal can assign posts.
        </p>
      ) : (
        <Card title="Assign a post">
          <div className="grid gap-2 sm:grid-cols-3">
            {sel(a.empId, (v) => setA({ ...a, empId: v }), [
              { v: "", l: "Select staff" },
              ...data.people
                .filter((x) => x.active)
                .map((x) => ({ v: x.id, l: `${x.name} · ${x.id}` })),
            ])}
            {sel(post, (v) => setA({ ...a, role: v }), postOpts)}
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
            disabled={busy}
            onClick={() =>
              void run(
                () =>
                  workflow.assignRole({
                    empId: a.empId,
                    role: post,
                    scope: a.scope,
                    startsOn: a.start,
                    endsOn: a.end || null,
                    acting: a.acting,
                    dsl: a.dsl,
                  }),
                "Post assigned",
              )
            }
          >
            Assign
          </button>
        </Card>
      )}
      <Card title="JD routine tasks">
        <ul className="divide-y">
          {data.templates.map((x) => (
            <li
              key={x.id}
              className={`flex flex-wrap items-center gap-2 py-2.5 text-sm ${x.retired ? "opacity-50" : ""}`}
            >
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{x.name}</span>{" "}
                <span className="text-xs text-muted-foreground">
                  · {roleName(x.role)} · {x.frequency} · evidence {x.evidenceType}
                  {x.evidenceRequired ? "" : " (optional)"}
                  {x.reviewerRole ? ` · review by ${roleName(x.reviewerRole)}` : ""}
                  {x.autoCheck ? ` · auto from ${AUTO_LABEL[x.autoCheck as AutoCheck]}` : ""}
                </span>
              </span>
              {x.retired ? (
                <Pill>Retired</Pill>
              ) : data.canEditTemplates ? (
                <button
                  type="button"
                  className={`${btn} border`}
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () => workflow.retireTemplate(x.id),
                      "Retired — past tasks keep their history",
                    )
                  }
                >
                  Retire
                </button>
              ) : null}
            </li>
          ))}
        </ul>
        {data.canEditTemplates && (
          <>
            <div className="mt-4 grid gap-2 border-t pt-4 sm:grid-cols-3">
              {sel(t.role, (v) => setT({ ...t, role: v }), roleOpts)}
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
                (v) => setT({ ...t, evidence: v }),
                EVIDENCE_TYPES.map((v) => ({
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
              disabled={busy}
              onClick={async () => {
                const saved = await run(
                  () =>
                    workflow.addTemplate({
                      role: t.role,
                      name: t.name,
                      expected: t.expected,
                      frequency: t.frequency,
                      evidenceType: t.evidence,
                      evidenceRequired: t.evidence !== "none" && t.required,
                      reviewerRole: t.reviewerRole || null,
                    }),
                  "Task added — appears in My Day from the next day it applies",
                );
                if (saved) setT({ ...t, name: "", expected: "" });
              }}
            >
              Add task
            </button>
          </>
        )}
      </Card>
    </div>
  );
}

export function PrincipalDashboardPage() {
  const { data, failed } = useMyWorkflow();
  const [role, setRole] = useState("");
  const [dept, setDept] = useState("");
  const name = useWfName();
  if (!data || !data.overseer)
    return (
      <div className="space-y-5">
        <PageHeader title="Principal Dashboard" />
        {data ? (
          <>
            <Card>
              <p className="py-6 text-center text-sm text-muted-foreground">
                Only the Chairman, Principal and Quality Reviewer can view the school's tasks.
              </p>
            </Card>
            <PendingDecisions />
          </>
        ) : (
          <WorkflowState failed={failed} />
        )}
      </div>
    );
  const deptOf = (id: string) => data.people.find((x) => x.id === id)?.department || "—";
  const d = data.today;
  const wk = executionStats(data.tasks, daysAgo(6), d, d);
  const problems = data.tasks
    .filter((t) => t.confidentiality === "normal" && (t.status === "blocked" || isOverdue(t, d)))
    .filter((t) => (!role || t.role === role) && (!dept || deptOf(t.assigneeId) === dept));
  const depts = [...new Set(data.people.map((x) => x.department).filter(Boolean))];
  const complaints = data.requests.filter((r) => r.type === "complaint" && !r.closed);
  const { decisions } = chairmanView(data);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Principal Dashboard"
        subtitle={
          data.tasksTruncated
            ? "The oldest school-wide tasks are not shown: there are too many open. Daily figures may be low."
            : "Daily execution, overdue and blocked work, open complaints"
        }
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
            {WF_ROLES.map((r) => (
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
                    · {name(t.assigneeId)} · {roleName(t.role)} · {deptOf(t.assigneeId)}
                  </span>
                  {t.blockedReason && (
                    <span className="block text-xs text-destructive">
                      Blocked: {t.blockedReason}
                    </span>
                  )}
                </span>
                <StatusPill label="Task" value={t.status} />
                {isOverdue(t, d) && <Pill tone="danger">Overdue</Pill>}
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
