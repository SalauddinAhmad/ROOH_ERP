// Browser side of Hifz/Arabic SPR, ECA clubs and the Library. The server is the only source: what is
// shown is kept in memory for this page session, never in browser storage, and is empty until the
// server answers. Every write goes to the server first, and the screen then reloads what it holds.
import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { sessionKeyStore, writeOnce } from "./canteen-write";
import {
  addClubFn,
  addHalaqaFn,
  addItemFn,
  approveReceiptFn,
  editItemFn,
  enrollMembersFn,
  guardianSprFn,
  issueItemFn,
  removeHalaqaFn,
  removeItemFn,
  returnIssueFn,
  saveDailyFn,
  saveTargetsFn,
  sellItemFn,
  setFinePerDayFn,
  setHalaqaStudentsFn,
  setMemberActiveFn,
  sprDataFn,
  studentSprFn,
} from "./spr.functions";
import type { GuardianSpr, SprResult } from "./spr.server";
import {
  EMPTY_SPR,
  type BorrowerKind,
  type DailyRow,
  type Program,
  type SprData,
} from "./spr-rules";

let data: SprData = EMPTY_SPR;
const listeners = new Set<() => void>();
/** Only the answer to the newest request is shown; an older one can arrive later. */
let newest = 0;
let mounting: Promise<void> | null = null;
const keys = sessionKeyStore();

const publish = (next: SprData) => {
  data = next;
  listeners.forEach((l) => l());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "The school server did not respond.";
const loadFailed = () =>
  toast.error("Could not load this from the school server", { id: "spr-load" });

/** Fetches again. A refused or unreachable server empties the screen and says so. */
export async function refreshSpr(): Promise<void> {
  const mine = ++newest;
  try {
    const next = await sprDataFn();
    if (mine === newest) publish(next);
  } catch {
    if (mine !== newest) return;
    publish(EMPTY_SPR);
    loadFailed();
  }
}

export const getSpr = () => data;

/** Staff screens. The portal and the student record have their own reads below. */
export function useSpr<T>(select: (d: SprData) => T): T {
  const value = useSyncExternalStore(
    subscribe,
    () => data,
    () => EMPTY_SPR,
  );
  useEffect(() => {
    mounting ??= refreshSpr().finally(() => {
      mounting = null;
    });
  }, []);
  return select(value);
}

/** Student record: one student's halaqas, clubs and library history. Null until the server answers. */
export function useStudentSpr(studentId: string): SprData | null {
  const [got, setGot] = useState<{ id: string; data: SprData } | null>(null);
  useEffect(() => {
    let live = true;
    void studentSprFn({ data: { studentId } })
      .then((r) => {
        if (live && r) setGot({ id: studentId, data: r });
      })
      .catch(() => {
        if (live) loadFailed();
      });
    return () => {
      live = false;
    };
  }, [studentId]);
  return got?.id === studentId ? got.data : null;
}

/** Guardian portal: the signed-in student only. Null until answered, or when not signed in. */
export function useGuardianSpr(): GuardianSpr | null {
  const [got, setGot] = useState<GuardianSpr | null>(null);
  useEffect(() => {
    let live = true;
    void guardianSprFn()
      .then((r) => {
        if (live) setGot(r);
      })
      .catch(() => {
        if (live) loadFailed();
      });
    return () => {
      live = false;
    };
  }, []);
  return got;
}

/** Null when the server saved it; otherwise the sentence to show. The screen reloads either way. */
async function send(call: () => Promise<SprResult>): Promise<string | null> {
  let result: SprResult;
  try {
    result = await call();
  } catch (e) {
    return errorText(e);
  }
  await refreshSpr();
  return result.ok ? null : result.message;
}

/** A sale or a loan: a repeated click or a retry after a lost reply is never recorded twice. */
async function sendOnce(
  details: unknown,
  call: (idempotencyKey: string) => Promise<SprResult>,
): Promise<string | null> {
  const out = await writeOnce(keys, details, call, () => crypto.randomUUID());
  await refreshSpr();
  return out.kind === "saved" ? null : out.message;
}

export const spr = {
  addHalaqa: (d: {
    program: Program;
    number: string;
    room: string;
    startDate: string;
    ostadId: string;
  }) => send(() => addHalaqaFn({ data: d })),
  removeHalaqa: (id: string) => send(() => removeHalaqaFn({ data: { id } })),
  setStudents: (halaqaId: string, studentIds: string[]) =>
    send(() => setHalaqaStudentsFn({ data: { halaqaId, studentIds } })),
  saveTargets: (halaqaId: string, period: string, targets: Record<string, string>) =>
    send(() => saveTargetsFn({ data: { halaqaId, period, targets } })),
  saveDaily: (d: {
    halaqaId: string;
    date: string;
    term: string;
    rows: Record<string, DailyRow>;
  }) => send(() => saveDailyFn({ data: d })),
  addClub: (name: string) => send(() => addClubFn({ data: { name } })),
  /** How many were newly enrolled, or why nothing was saved. */
  async enroll(
    clubId: string,
    studentIds: string[],
    session: string,
  ): Promise<{ added: number } | { error: string }> {
    let added = 0;
    const error = await send(async () => {
      const r = await enrollMembersFn({ data: { clubId, studentIds, session } });
      if (r.ok) added = r.added ?? 0;
      return r;
    });
    return error ? { error } : { added };
  },
  setMemberActive: (d: { clubId: string; studentId: string; session: string; active: boolean }) =>
    send(() => setMemberActiveFn({ data: d })),
  approveReceipt: (id: string) => send(() => approveReceiptFn({ data: { id } })),
  addItem: (d: { title: string; category: string; price: number; qty: number }) =>
    sendOnce({ book: d }, (idempotencyKey) => addItemFn({ data: { ...d, idempotencyKey } })),
  setFinePerDay: (rate: number) => send(() => setFinePerDayFn({ data: { rate } })),
  editItem: (
    id: string,
    d: { title: string; category: string; price: number; qty: number; seenQty: number },
  ) => send(() => editItemFn({ data: { id, ...d } })),
  removeItem: (id: string) => send(() => removeItemFn({ data: { id } })),
  sell: (itemId: string, buyerId: string, qty: number) =>
    sendOnce({ sale: [itemId, buyerId, qty] }, (idempotencyKey) =>
      sellItemFn({ data: { itemId, buyerId, qty, idempotencyKey } }),
    ),
  issue: (d: {
    kind: BorrowerKind;
    personId: string;
    itemId: string;
    qty: number;
    issueDate: string;
    dueDate: string;
  }) => sendOnce({ issue: d }, (idempotencyKey) => issueItemFn({ data: { ...d, idempotencyKey } })),
  returnIssue: (id: string, returnedOn: string, fine: number) =>
    send(() => returnIssueFn({ data: { id, returnedOn, fine } })),
};
