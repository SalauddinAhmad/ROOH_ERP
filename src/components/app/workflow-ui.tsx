// Workflow screens: shared pieces, My Day, the review queue and the urgent alert. Data comes from
// the school server through workflow-client.ts; rules and selectors are in workflow-rules.ts.
import { useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, ShieldAlert, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Card, PageHeader, Pill, StatCard } from "./ui";
import { ServerState } from "./settings-ui";
import { useEmployeeCtx } from "./context";
import { fmtDate } from "@/lib/portal-data";
import { refreshWorkflow, useUrgentAlerts, useWorkflowData, workflow } from "@/lib/workflow-client";
import {
  isOverdue,
  reviewQueue,
  roleName,
  type UrgentAlert,
  type WfTaskView,
  type WorkflowData,
} from "@/lib/workflow-rules";

export const inp =
  "w-full rounded-xl border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring";
export const btn =
  "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition disabled:opacity-50";

/** One write at a time: buttons stay off until the server answers, and success is said only then. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = async (write: () => Promise<string | null>, done: string): Promise<boolean> => {
    setBusy(true);
    try {
      const problem = await write();
      if (problem) toast.error(problem);
      else toast.success(done);
      return !problem;
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

/** The server's workflow data for the signed-in person; never another person's cached copy. */
export function useMyWorkflow(): { data: WorkflowData | null; failed: boolean } {
  const e = useEmployeeCtx();
  const { data, failed } = useWorkflowData();
  return { data: data?.me === e.id ? data : null, failed };
}

/** Names come with the workflow data from the server, not from this browser's staff list. */
export function useWfName() {
  const { data } = useMyWorkflow();
  return (id: string) => data?.people.find((p) => p.id === id)?.name ?? id;
}

export function WorkflowState({ failed }: { failed: boolean }) {
  return <ServerState failed={failed} onRetry={() => void refreshWorkflow()} />;
}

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

function TaskRow({ t, today }: { t: WfTaskView; today: string }) {
  const e = useEmployeeCtx();
  const { busy, run } = useAction();
  const [open, setOpen] = useState(false);
  const [val, setVal] = useState("");
  const [reason, setReason] = useState("");
  const [told, setTold] = useState("");
  const [mode, setMode] = useState<"submit" | "block">("submit");
  const closed = ["submitted", "verified", "cancelled"].includes(t.status);
  const mine = t.assigneeId === e.id;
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
            {isOverdue(t, today) && <Pill tone="danger">Overdue</Pill>}
            {t.priority !== "routine" && (
              <Pill tone={t.priority === "urgent" ? "danger" : "brand"}>{t.priority}</Pill>
            )}
            {t.source === "auto" && <Pill tone="success">Auto from ERP</Pill>}
          </span>
        </span>
        <span className="shrink-0 text-xs text-muted-foreground">{fmtDate(t.dueOn)}</span>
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
                        disabled={busy}
                        onClick={() =>
                          void run(() => workflow.startTask(t.id), "Marked in progress")
                        }
                      >
                        Start
                      </button>
                    )}
                    <button
                      type="button"
                      className={`${btn} bg-primary text-primary-foreground`}
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => workflow.submitTask(t, val),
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
                    disabled={busy}
                    onClick={() =>
                      void run(() => workflow.blockTask(t.id, reason, told), "Marked as blocked")
                    }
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
  const { busy, run } = useAction();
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
            disabled={busy}
            onClick={async () => {
              const sent = await run(
                () => workflow.createRequest("incident", { details, accusedId: accused }),
                "Reported. The people responsible for child safety have been alerted.",
              );
              if (sent) {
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
  const e = useEmployeeCtx();
  const { data, failed } = useMyWorkflow();
  if (!data)
    return (
      <div className="space-y-5">
        <PageHeader title="My Day" />
        <ConcernButton />
        <WorkflowState failed={failed} />
      </div>
    );
  const d = data.today;
  const mine = data.tasks.filter((t) => t.assigneeId === e.id);
  const todays = mine.filter((t) => t.dueOn === d);
  const overdue = mine.filter((t) => isOverdue(t, d));
  const reviews = reviewQueue(data);
  const waiting = mine.filter((t) => t.status === "submitted" && t.reviewerRole);
  const roles = data.roles;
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
              <TaskRow key={t.id} t={t} today={d} />
            ))}
          </ul>
        </Card>
      )}
      <Card title="Today's tasks">
        {todays.length ? (
          <ul className="divide-y">
            {todays.map((t) => (
              <TaskRow key={t.id} t={t} today={d} />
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
  const { data, failed } = useMyWorkflow();
  const nameOf = useWfName();
  const { busy, run } = useAction();
  const [comment, setComment] = useState<Record<string, string>>({});
  const q = data ? reviewQueue(data) : [];
  return (
    <div className="space-y-5">
      <PageHeader title="Review Queue" subtitle="Accept in one tap; returning needs a comment" />
      <Card>
        {!data ? (
          <WorkflowState failed={failed} />
        ) : q.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Nothing to review</p>
        ) : (
          <ul className="divide-y">
            {q.map((t) => (
              <li key={t.id} className="space-y-2 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{t.title}</p>
                  <span className="text-xs text-muted-foreground">
                    {nameOf(t.assigneeId)} · {fmtDate(t.dueOn)}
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
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => workflow.reviewTask(t.id, "accepted", comment[t.id] ?? ""),
                          "Verified",
                        )
                      }
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      className={`${btn} border`}
                      disabled={busy}
                      onClick={() =>
                        void run(
                          () => workflow.reviewTask(t.id, "returned", comment[t.id] ?? ""),
                          "Returned",
                        )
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

const showAlerts = (alerts: UrgentAlert[]) => {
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
  alerts.forEach((a) => toast.error(`Urgent: ${a.text}`, { duration: 10000 }));
};

/** Plays a short alert tone + toast once per new urgent case for the signed-in person (staff area only). */
export function UrgentNoticeAlert({ empId }: { empId: string }) {
  useUrgentAlerts(empId, showAlerts);
  return null;
}
