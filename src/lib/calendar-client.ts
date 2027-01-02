// Browser side of the Academic Calendar. The school server is the only source: kept in memory for the
// open page, never in browser storage. Staff see own entries, Front Office events and weekly meetings;
// a guardian gets the list the server has already filtered for their student.
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { useAcademics } from "./academic-setup-client";
import {
  archiveCalendarEntryFn,
  calendarDataFn,
  guardianCalendarFn,
  saveCalendarEntryFn,
} from "./calendar.functions";
import { validate, type CalEntry, type CalItem, type CalKind } from "./calendar-rules";
import type { CalendarData, GuardianCalendar } from "./calendar.server";
import { sessionKeyStore, writeOnce } from "./canteen-write";
import type { WriteResult } from "./staff-write.server";

export const KIND_STYLE: Record<CalKind, { dot: string; soft: string }> = {
  Holiday: { dot: "bg-cal-holiday", soft: "bg-cal-holiday/12 text-cal-holiday" },
  Exam: { dot: "bg-cal-exam", soft: "bg-cal-exam/12 text-cal-exam" },
  Event: { dot: "bg-cal-event", soft: "bg-cal-event/12 text-cal-event" },
  Tour: { dot: "bg-cal-tour", soft: "bg-cal-tour/12 text-cal-tour" },
  Meeting: { dot: "bg-cal-meeting", soft: "bg-cal-meeting/12 text-cal-meeting" },
};

let data: CalendarData | null = null;
const listeners = new Set<() => void>();
/** Only the answer to the newest request is shown; an older one can arrive later. */
let newest = 0;
let mounting: Promise<void> | null = null;
const keys = sessionKeyStore();

const publish = (next: CalendarData | null) => {
  data = next;
  listeners.forEach((l) => l());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const loadFailed = () =>
  toast.error("Could not load the calendar from the school server", { id: "calendar-load" });

export async function refreshCalendar(): Promise<void> {
  const mine = ++newest;
  try {
    const next = await calendarDataFn();
    if (mine !== newest) return;
    publish(next);
    if (!next) loadFailed();
  } catch {
    if (mine !== newest) return;
    publish(null);
    loadFailed();
  }
}

/**
 * Every calendar item: own entries, Front Office events and weekly meetings. `loaded` is false until
 * the server has answered.
 */
export function useCalendarItems(): { items: CalItem[]; loaded: boolean } {
  const own = useSyncExternalStore(
    subscribe,
    () => data,
    () => null,
  );
  const meetings = useAcademics((s) => s.meetings);
  useEffect(() => {
    mounting ??= refreshCalendar().finally(() => {
      mounting = null;
    });
  }, []);
  const items = useMemo(
    () =>
      [
        ...(own?.entries ?? []).map((e) => ({ ...e, source: "Calendar" as const })),
        ...(own?.events ?? []),
        ...meetings.map((m) => ({
          id: `MT-${m.id}`,
          kind: "Meeting" as CalKind,
          title: m.title,
          from: m.date,
          to: m.date,
          audience: m.department,
          note: "",
          createdBy: "",
          source: "Weekly Meeting" as const,
        })),
      ].sort((a, b) => a.from.localeCompare(b.from)),
    [own, meetings],
  );
  return { items, loaded: own !== null };
}

/** Guardian portal: the signed-in student's events, notices and calendar. Null until answered. */
export function useGuardianCalendar(): GuardianCalendar | null {
  const [got, setGot] = useState<GuardianCalendar | null>(null);
  useEffect(() => {
    let live = true;
    void guardianCalendarFn()
      .then((r) => {
        if (live && r) setGot(r);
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
async function send(
  details: unknown,
  call: (idempotencyKey: string) => Promise<WriteResult>,
): Promise<string | null> {
  const out = await writeOnce(keys, details, call, () => crypto.randomUUID());
  await refreshCalendar();
  return out.kind === "saved" ? null : out.message;
}

export const calendar = {
  async save(
    e: Omit<CalEntry, "id" | "createdBy"> & { id?: string | undefined },
  ): Promise<string | null> {
    const input = {
      id: e.id,
      kind: e.kind,
      title: e.title.trim(),
      from: e.from,
      to: e.to,
      audience: e.audience.trim(),
      note: e.note.trim(),
    };
    const problem = validate(input);
    if (problem) return problem;
    return send({ entry: input }, (idempotencyKey) =>
      saveCalendarEntryFn({ data: { ...input, idempotencyKey } }),
    );
  },
  remove(id: string): Promise<string | null> {
    return send({ calendarArchive: id }, (idempotencyKey) =>
      archiveCalendarEntryFn({ data: { id, idempotencyKey } }),
    );
  },
};
