// Browser side of Admission Leads. The school server is the only source: what is shown is kept in
// memory for this page session, never in browser storage, and is null until the server answers.
// Every write goes to the server first, and the screen then reloads what it holds.
import { useCallback, useEffect, useState } from "react";
import { sessionKeyStore, writeOnce } from "./canteen-write";
import {
  archiveLeadFn,
  createLeadFn,
  importLeadsFn,
  listLeadsFn,
  logActivityFn,
  moveLeadFn,
  studentLeadFn,
  updateLeadFn,
} from "./lead.functions";
import {
  activityProblem,
  leadProblem,
  readLeadCsv,
  type Activity,
  type LeadData,
  type LeadFields,
  type Stage,
  type StudentLead,
} from "./lead-rules";
import type { ImportResult, LeadResult } from "./lead.server";
import { createServerList } from "./server-list";

const list = createServerList<LeadData>(() => listLeadsFn());
export const useLeadData = list.use;
export const refreshLeads = list.refresh;
const keys = sessionKeyStore();

export type LeadDraft = LeadFields & { assignedTo: string; id?: string | undefined };
export type ImportOutcome =
  { error: string } | { added: number; duplicates: number; invalid: number };

/** Saves through the server, then reloads whatever the answer was. */
async function write<R extends LeadResult | ImportResult>(
  details: unknown,
  call: (idempotencyKey: string) => Promise<R>,
) {
  const out = await writeOnce(keys, details, call, () => crypto.randomUUID());
  await list.refresh();
  return out;
}

/** Null when the server saved it; otherwise the sentence to show. */
async function send(
  details: unknown,
  call: (idempotencyKey: string) => Promise<LeadResult>,
): Promise<string | null> {
  const out = await write(details, call);
  return out.kind === "saved" ? null : out.message;
}

/** A short stand-in for the file, so a resend is recognised without keeping the file itself. */
async function digest(text: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The form holds selects as plain text; the server checks every value again. */
export const leads = {
  async save(d: LeadDraft): Promise<string | null> {
    const problem = leadProblem(d);
    if (problem) return problem;
    const input = {
      source: d.source as "Other",
      campaign: d.campaign,
      guardian: d.guardian,
      phone: d.phone,
      email: d.email,
      child: d.child,
      classWanted: d.classWanted,
      area: d.area,
      nextFollowUp: d.nextFollowUp,
      assignedTo: d.assignedTo,
    };
    const id = d.id;
    return id
      ? send({ update: id, ...input }, (idempotencyKey) =>
          updateLeadFn({ data: { ...input, id, idempotencyKey } }),
        )
      : send({ create: input }, (idempotencyKey) =>
          createLeadFn({ data: { ...input, idempotencyKey } }),
        );
  },
  async log(
    leadId: string,
    kind: Activity,
    outcome: string,
    note: string,
    nextFollowUp: string,
  ): Promise<string | null> {
    const input = { leadId, kind, outcome, note, nextFollowUp };
    const problem = activityProblem(input);
    if (problem) return problem;
    return send({ log: input }, (idempotencyKey) =>
      logActivityFn({ data: { ...input, idempotencyKey } }),
    );
  },
  move(
    leadId: string,
    target: Stage,
    opts: { lostReason?: string; applicantId?: string; studentId?: string } = {},
  ): Promise<string | null> {
    const input = {
      leadId,
      target,
      lostReason: opts.lostReason ?? "",
      applicantId: opts.applicantId ?? "",
      studentId: opts.studentId ?? "",
    };
    return send({ move: input }, (idempotencyKey) =>
      moveLeadFn({ data: { ...input, idempotencyKey } }),
    );
  },
  remove(leadId: string): Promise<string | null> {
    return send({ archive: leadId }, (idempotencyKey) =>
      archiveLeadFn({ data: { leadId, idempotencyKey } }),
    );
  },
  async importCsv(text: string, source: string): Promise<ImportOutcome> {
    const file = readLeadCsv(text);
    if ("error" in file) return file;
    const out = await write({ import: source, file: await digest(text) }, (idempotencyKey) =>
      importLeadsFn({ data: { text, source: source as "Other", idempotencyKey } }),
    );
    if (out.kind !== "saved") return { error: out.message };
    const done = out.result as Extract<ImportResult, { ok: true }>;
    return {
      added: done.added ?? 0,
      duplicates: done.duplicates ?? 0,
      invalid: done.invalid ?? 0,
    };
  },
};

/** One student's enquiry, read when the card opens. `data` is null until the server answers. */
export function useStudentLead(studentId: string) {
  const [state, setState] = useState<{
    id: string;
    data: { lead: StudentLead | null } | null;
    failed: boolean;
  }>({ id: studentId, data: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    const done = (data: { lead: StudentLead | null } | null) => {
      if (live) setState({ id: studentId, data, failed: data === null });
    };
    setState({ id: studentId, data: null, failed: false });
    studentLeadFn({ data: { studentId } })
      .then(done)
      .catch(() => done(null));
    return () => void (live = false);
  }, [studentId, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  // Never another student's enquiry while the page moves from one record to the next.
  const own = state.id === studentId;
  return { data: own ? state.data : null, failed: own && state.failed, retry };
}
