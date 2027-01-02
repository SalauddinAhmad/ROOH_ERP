// Workflow screens: requests, decisions, the audit log and child-safety cases.
import { useState } from "react";
import { AlertTriangle, Eye, ShieldAlert, ThumbsDown, ThumbsUp, Undo2 } from "lucide-react";
import { Card, PageHeader, Pill, StatCard } from "./ui";
import { ServerState } from "./settings-ui";
import { useEmployeeCtx } from "./context";
import {
  btn,
  inp,
  StatusPill,
  useAction,
  useMyWorkflow,
  WorkflowState,
  useWfName,
} from "./workflow-ui";
import { fmtDate } from "@/lib/portal-data";
import { today } from "@/lib/dates";
import {
  refreshSafetyCases,
  refreshWorkflowAudit,
  useSafetyCases,
  useWorkflowAudit,
  workflow,
} from "@/lib/workflow-client";
import {
  BREACHES,
  chairmanView,
  DISCOUNT_POLICY_PCT,
  SEVERITIES,
  workingDaysSince,
  type RequestType,
  type WfRequestView,
} from "@/lib/workflow-rules";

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
  const { data, failed } = useMyWorkflow();
  const { busy, run } = useAction();
  const [type, setType] = useState<keyof typeof REQ_FORMS>("leave");
  const [form, setForm] = useState<Record<string, string>>({});
  const list = data?.requests.filter((r) => r.requesterId === e.id) ?? [];
  return (
    <div className="space-y-5">
      <PageHeader
        title="Requests"
        subtitle="Leave, absence, purchase and complaints — one path, one decision"
      />
      <PendingDecisions />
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
          disabled={busy}
          onClick={async () => {
            if (await run(() => workflow.createRequest(type, form), "Request sent")) setForm({});
          }}
        >
          Send request
        </button>
      </Card>
      <Card title="My requests">
        {!data ? (
          <WorkflowState failed={failed} />
        ) : list.length === 0 ? (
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

function RequestLine({ r }: { r: WfRequestView }) {
  return (
    <li className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
      <span className="min-w-0 flex-1 truncate font-medium">{r.title}</span>
      {r.approverRole && <StatusPill label="Approval" value={r.approvalStatus} />}
      {r.ackToRole && <StatusPill label="Ack" value={r.ackStatus} />}
      <span className="text-xs text-muted-foreground">{fmtDate(r.createdAt)}</span>
    </li>
  );
}

export function AuditLogPage() {
  const e = useEmployeeCtx();
  const { data, failed } = useWorkflowAudit();
  if (!data || data.me !== e.id)
    return (
      <div className="space-y-5">
        <PageHeader title="Audit Log" />
        <ServerState failed={failed} onRetry={() => void refreshWorkflowAudit()} />
      </div>
    );
  const rows = data.rows;
  if (!rows)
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
                  <td>{a.reason}</td>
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

/**
 * The decisions waiting for this person, shown to whoever has any: a Section Head or Head of Hifz
 * approves leave without seeing the school-wide dashboard.
 */
export function PendingDecisions() {
  const { data } = useMyWorkflow();
  const count = data ? chairmanView(data).decisions.length : 0;
  return count ? <DecisionsCard title={`My decisions (${count})`} /> : null;
}

export function DecisionsCard({ title }: { title: string }) {
  const { data, failed } = useMyWorkflow();
  const { busy, run } = useAction();
  const [comment, setComment] = useState<Record<string, string>>({});
  const name = useWfName();
  const decisions = data ? chairmanView(data).decisions : [];
  const decide = (id: string, decision: Parameters<typeof workflow.decide>[1], done: string) =>
    void run(() => workflow.decide(id, decision, comment[id] ?? ""), done);
  return (
    <Card title={title}>
      {!data ? (
        <WorkflowState failed={failed} />
      ) : decisions.length === 0 ? (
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
                    {name(r.requesterId)} · {days} working day{days === 1 ? "" : "s"}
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
                    disabled={busy}
                    onClick={() => decide(r.id, "approved", "Approved")}
                  >
                    <ThumbsUp className="size-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    className={`${btn} bg-destructive text-destructive-foreground`}
                    disabled={busy}
                    onClick={() => decide(r.id, "rejected", "Rejected")}
                  >
                    <ThumbsDown className="size-3.5" />
                    Reject
                  </button>
                  <button
                    type="button"
                    className={`${btn} border`}
                    disabled={busy}
                    onClick={() => decide(r.id, "returned_for_change", "Returned for change")}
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
  const { data, failed } = useSafetyCases();
  const { busy, run } = useAction();
  const [draft, setDraft] = useState<
    Record<string, { action: string; severity: string; followUp: string }>
  >({});
  const name = useWfName();
  if (!data || data.me !== e.id)
    return (
      <div className="space-y-5">
        <PageHeader title="Safeguarding (DSL)" subtitle="Confidential child-safety cases" />
        <ServerState failed={failed} onRetry={() => void refreshSafetyCases()} />
      </div>
    );
  const allowed = data.cases !== null;
  const cases = data.cases ?? [];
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
          const save = async (close: boolean) => {
            const saved = await run(
              () => workflow.updateSafetyCase(r.id, { ...d, close }),
              close ? "Case closed" : "Action recorded",
            );
            if (saved) put({ action: "" });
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
                Reported by {name(r.requesterId)}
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
                      disabled={busy}
                      onClick={() => void save(false)}
                    >
                      Record action
                    </button>
                    <button
                      type="button"
                      className={`${btn} border`}
                      disabled={busy}
                      onClick={() => void save(true)}
                    >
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
