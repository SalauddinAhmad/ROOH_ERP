// Browser side of the workflow: posts, routine tasks, requests, decisions, safety cases, audit and
// urgent alerts. The school server is the only source: what is shown is kept in memory for this page
// session, never in browser storage, and is null until the server answers. Every write goes to the
// server first, and the screen then reloads what it holds.
import { useEffect, useState } from "react";
import { sessionKeyStore, writeOnce } from "./canteen-write";
import { createServerList } from "./server-list";
import type { WfResult } from "./workflow.server";
import {
  BREACHES,
  submitProblem,
  SEVERITIES,
  type RequestType,
  type UrgentAlert,
  type WfTaskView,
} from "./workflow-rules";
import {
  acknowledgeRequestFn,
  addTemplateFn,
  assignRoleFn,
  blockTaskFn,
  createRequestFn,
  decideRequestFn,
  endAssignmentFn,
  markAlertsHeardFn,
  markSeenFn,
  retireTemplateFn,
  reviewTaskFn,
  safetyCasesFn,
  startTaskFn,
  submitTaskFn,
  syncDailyTasksFn,
  updateSafetyCaseFn,
  urgentAlertsFn,
  workflowAuditFn,
  workflowDataFn,
} from "./workflow.functions";

/** Completes and creates today's routine tasks on the server; the number just completed. */
export async function syncTasks(): Promise<number> {
  const out = await syncDailyTasksFn().catch(() => null);
  return out?.ok ? out.completed : 0;
}

// Loading brings today's routine tasks up to date first. If that step fails the lists still load.
const data = createServerList(async () => {
  await syncTasks();
  return workflowDataFn();
});
const audit = createServerList(() => workflowAuditFn());
const safety = createServerList(() => safetyCasesFn());
export const useWorkflowData = data.use;
export const refreshWorkflow = data.refresh;
export const useWorkflowAudit = audit.use;
export const refreshWorkflowAudit = audit.refresh;
export const useSafetyCases = safety.use;
export const refreshSafetyCases = safety.refresh;

const keys = sessionKeyStore();

/** Null when the server saved it; otherwise the sentence to show. The screens are read again either way. */
async function send(
  details: unknown,
  call: (idempotencyKey: string) => Promise<WfResult>,
  reload: () => Promise<unknown> = data.refresh,
): Promise<string | null> {
  const out = await writeOnce(keys, details, call, () => crypto.randomUUID());
  await reload();
  return out.kind === "saved" ? null : out.message;
}

export interface NewTemplate {
  role: string;
  name: string;
  expected: string;
  frequency: "daily" | "weekly";
  evidenceType: string;
  evidenceRequired: boolean;
  reviewerRole: string | null;
}
export interface NewAssignment {
  empId: string;
  role: string;
  scope: string;
  startsOn: string;
  endsOn: string | null;
  acting: boolean;
  dsl: boolean;
}
export interface CaseUpdate {
  action: string;
  severity: string;
  followUp: string;
  close: boolean;
}

export const workflow = {
  createRequest(type: RequestType, payload: Record<string, string>): Promise<string | null> {
    if (type === "warning" && payload["severity"] === "zero_tolerance") {
      if (!(BREACHES as readonly string[]).includes(payload["breach"] ?? ""))
        return Promise.resolve("Choose the breach category");
    }
    return send({ request: type, payload }, (idempotencyKey) =>
      createRequestFn({ data: { type, payload, idempotencyKey } }),
    );
  },
  decide(
    id: string,
    decision: "approved" | "rejected" | "returned_for_change",
    comment: string,
  ): Promise<string | null> {
    if (decision !== "approved" && !comment.trim()) return Promise.resolve("Write a reason");
    return send({ decide: id, decision, comment }, () =>
      decideRequestFn({ data: { id, decision, comment } }),
    );
  },
  acknowledge(id: string, comment: string): Promise<string | null> {
    return send({ ack: id }, () => acknowledgeRequestFn({ data: { id, comment } }));
  },
  /** Silent: it only records that the item was looked at. */
  async markSeen(id: string): Promise<void> {
    await markSeenFn({ data: { id } }).catch(() => undefined);
    await data.refresh();
  },
  startTask(id: string): Promise<string | null> {
    return send({ start: id }, () => startTaskFn({ data: { id } }));
  },
  submitTask(task: WfTaskView, value: string): Promise<string | null> {
    const problem = submitProblem(task, value);
    if (problem) return Promise.resolve(problem);
    return send({ submit: task.id, value }, (idempotencyKey) =>
      submitTaskFn({ data: { id: task.id, value, note: "", idempotencyKey } }),
    );
  },
  blockTask(id: string, reason: string, told: string): Promise<string | null> {
    if (!reason.trim() || !told.trim())
      return Promise.resolve("Give the reason and who you informed");
    return send({ block: id, reason, told }, () => blockTaskFn({ data: { id, reason, told } }));
  },
  reviewTask(id: string, result: "accepted" | "returned", comment: string): Promise<string | null> {
    if (result === "returned" && !comment.trim())
      return Promise.resolve("Write a comment before returning");
    return send({ review: id, result, comment }, () =>
      reviewTaskFn({ data: { id, result, comment } }),
    );
  },
  addTemplate(t: NewTemplate): Promise<string | null> {
    if (!t.name.trim() || !t.expected.trim())
      return Promise.resolve("Enter task name and expected result");
    return send({ template: t }, (idempotencyKey) =>
      addTemplateFn({ data: { ...t, idempotencyKey } }),
    );
  },
  retireTemplate(id: string): Promise<string | null> {
    return send({ retire: id }, () => retireTemplateFn({ data: { id } }));
  },
  assignRole(a: NewAssignment): Promise<string | null> {
    if (!a.empId || !a.startsOn) return Promise.resolve("Choose the person and start date");
    if (a.endsOn && a.endsOn < a.startsOn) return Promise.resolve("End date is before start date");
    return send({ assign: a }, (idempotencyKey) =>
      assignRoleFn({ data: { ...a, idempotencyKey } }),
    );
  },
  endAssignment(id: string): Promise<string | null> {
    return send({ end: id }, () => endAssignmentFn({ data: { id } }));
  },
  updateSafetyCase(id: string, u: CaseUpdate): Promise<string | null> {
    if (u.action.trim().length < 5)
      return Promise.resolve("Write the action taken (at least 5 characters)");
    const input = {
      id,
      action: u.action,
      close: u.close,
      ...(u.severity ? { severity: u.severity as (typeof SEVERITIES)[number] } : {}),
      ...(u.followUp ? { followUp: u.followUp } : {}),
    };
    return send(
      { safety: input },
      (idempotencyKey) => updateSafetyCaseFn({ data: { ...input, idempotencyKey } }),
      () => Promise.all([safety.refresh(), data.refresh()]),
    );
  },
};

const ALERT_EVERY_MS = 60_000;

/**
 * Urgent alerts for the signed-in person, asked for on opening, when the tab is used again and once
 * a minute. `show` is told the new ones; the server then remembers they were shown.
 */
export function useUrgentAlerts(empId: string, show: (alerts: UrgentAlert[]) => void) {
  const [shown] = useState(() => new Set<string>());
  useEffect(() => {
    let live = true;
    const check = async () => {
      const alerts = await urgentAlertsFn().catch(() => []);
      const fresh = alerts.filter((a) => !shown.has(`${empId}:${a.id}`));
      if (!live || !fresh.length) return;
      fresh.forEach((a) => shown.add(`${empId}:${a.id}`));
      show(fresh);
      await markAlertsHeardFn({ data: { ids: fresh.map((a) => a.id) } }).catch(() => undefined);
    };
    void check();
    const timer = window.setInterval(() => void check(), ALERT_EVERY_MS);
    window.addEventListener("focus", check);
    return () => {
      live = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [empId, show, shown]);
}
