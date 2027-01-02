// Browser side of Front Office. The school server is the only source: what is shown is kept in memory
// for this page session, never in browser storage, and is null until the server answers. Every write
// goes to the server first, and the screen then reloads what it holds.
import { useEffect, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { sessionKeyStore, writeOnce } from "./canteen-write";
import { today } from "./dates";
import {
  archiveFrontFn,
  checkOutVisitorFn,
  frontDataFn,
  frontFileFn,
  saveComplaintFn,
  saveEventFn,
  saveNoticeFn,
  savePostFn,
  saveVisitorFn,
} from "./front.functions";
import {
  complaintProblem,
  eventProblem,
  fileProblem,
  noticeProblem,
  postProblem,
  visitorProblem,
  type Complaint,
  type FileInfo,
  type FileList,
  type FrontData,
  type FrontList,
  type Notice,
  type Post,
  type SchoolEvent,
  type Visitor,
} from "./front-rules";
import type { FrontResult } from "./front.server";

export type Draft<T> = Omit<T, "id" | "createdBy"> & { id?: string | undefined };

let data: FrontData | null = null;
const listeners = new Set<() => void>();
/** Only the answer to the newest request is shown; an older one can arrive later. */
let newest = 0;
let mounting: Promise<void> | null = null;
const keys = sessionKeyStore();

const publish = (next: FrontData | null) => {
  data = next;
  listeners.forEach((l) => l());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const loadFailed = () =>
  toast.error("Could not load this from the school server", { id: "front-load" });

/** Fetches again. A refused or unreachable server empties the screen and says so. */
export async function refreshFront(): Promise<void> {
  const mine = ++newest;
  try {
    const next = await frontDataFn();
    if (mine !== newest) return;
    publish(next);
    if (!next) loadFailed();
  } catch {
    if (mine !== newest) return;
    publish(null);
    loadFailed();
  }
}

/** Null until the server has answered, so a screen never says "none" when it has not been told. */
export function useFront<T>(select: (d: FrontData) => T): T | null {
  const value = useSyncExternalStore(
    subscribe,
    () => data,
    () => null,
  );
  useEffect(() => {
    mounting ??= refreshFront().finally(() => {
      mounting = null;
    });
  }, []);
  return value ? select(value) : null;
}

/** A short stand-in for the file body, so a resend is recognised without keeping the file twice. */
async function digest(text: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Null when the server saved it; otherwise the sentence to show. The screen reloads either way. */
async function send(
  details: unknown,
  call: (idempotencyKey: string) => Promise<FrontResult>,
): Promise<string | null> {
  const out = await writeOnce(keys, details, call, () => crypto.randomUUID());
  await refreshFront();
  return out.kind === "saved" ? null : out.message;
}

/**
 * The attachment part of a save: a newly chosen file is uploaded, one the user removed (null) is
 * taken off, and otherwise the saved one is left alone. A form that simply has no file must not
 * remove one that someone else attached after it was opened.
 */
async function attachment(file: FileInfo | null | undefined) {
  const upload = file?.data
    ? { name: file.name, type: file.type as "application/pdf", size: file.size, data: file.data }
    : undefined;
  return {
    send: { file: upload, removeFile: file === null },
    key: upload ? await digest(upload.data) : file === null ? "none" : "keep",
  };
}

/** The screens hold selects as plain text; the rules above each call check every value. */
export const front = {
  async saveComplaint(d: Draft<Complaint>): Promise<string | null> {
    const { file, ...x } = d;
    const problem = complaintProblem({ ...x, file });
    if (problem) return problem;
    const a = await attachment(file);
    const input = {
      id: x.id,
      date: x.date,
      type: x.type,
      by: x.by,
      mobile: x.mobile,
      details: x.details,
      status: x.status,
      resolution: x.resolution,
    };
    return send({ complaint: input, file: a.key }, (idempotencyKey) =>
      saveComplaintFn({ data: { ...input, ...a.send, idempotencyKey } }),
    );
  },
  async savePost(d: Draft<Post>): Promise<string | null> {
    const { file, ...x } = d;
    const problem = postProblem({ ...x, file });
    if (problem) return problem;
    const a = await attachment(file);
    const input = {
      id: x.id,
      kind: x.kind,
      date: x.date,
      from: x.from,
      to: x.to,
      ref: x.ref,
      address: x.address,
      note: x.note,
    };
    return send({ post: input, file: a.key }, (idempotencyKey) =>
      savePostFn({ data: { ...input, ...a.send, idempotencyKey } }),
    );
  },
  async saveVisitor(x: Draft<Visitor>): Promise<string | null> {
    const problem = visitorProblem({ ...x, today: today() });
    if (problem) return problem;
    const input = {
      id: x.id,
      date: x.date,
      name: x.name,
      purpose: x.purpose,
      mobile: x.mobile,
      meet: x.meet,
      inTime: x.inTime,
      outTime: x.outTime,
    };
    return send({ visitor: input }, (idempotencyKey) =>
      saveVisitorFn({ data: { ...input, idempotencyKey } }),
    );
  },
  checkOut(id: string, outTime: string): Promise<string | null> {
    return send({ checkOut: id }, (idempotencyKey) =>
      checkOutVisitorFn({ data: { id, outTime, idempotencyKey } }),
    );
  },
  async saveNotice(d: Draft<Omit<Notice, "smsStatus">>): Promise<string | null> {
    const { file, ...x } = d;
    const problem = noticeProblem({ ...x, file });
    if (problem) return problem;
    const a = await attachment(file);
    const input = {
      id: x.id,
      audience: x.for,
      name: x.name,
      description: x.description,
      from: x.from,
      to: x.to,
      sms: x.sms,
    };
    return send({ notice: input, file: a.key }, (idempotencyKey) =>
      saveNoticeFn({ data: { ...input, ...a.send, idempotencyKey } }),
    );
  },
  async saveEvent(x: Draft<SchoolEvent>): Promise<string | null> {
    const problem = eventProblem(x);
    if (problem) return problem;
    const input = {
      id: x.id,
      name: x.name,
      type: x.type,
      date: x.date,
      start: x.start,
      end: x.end,
      venue: x.venue,
      organizer: x.organizer,
      audience: x.audience,
      description: x.description,
    };
    return send({ event: input }, (idempotencyKey) =>
      saveEventFn({ data: { ...input, idempotencyKey } }),
    );
  },
  remove(list: FrontList, id: string): Promise<string | null> {
    return send({ archive: list, id }, (idempotencyKey) =>
      archiveFrontFn({ data: { list, id, idempotencyKey } }),
    );
  },
  /** Downloads a stored attachment. Null when it started; otherwise the sentence to show. */
  async download(list: FileList, id: string): Promise<string | null> {
    try {
      const file = await frontFileFn({ data: { list, id } });
      // Only the allowed types become a link.
      if (!file || fileProblem({ name: file.name, type: file.type, size: 1 }))
        return "The attachment could not be found";
      const link = document.createElement("a");
      link.href = `data:${file.type};base64,${file.data}`;
      link.download = file.name;
      link.click();
      return null;
    } catch {
      return "The school server did not respond.";
    }
  },
};
