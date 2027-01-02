// The Academic Calendar on the server. Staff read and write need module.academics, the same gate as
// the calendar page; entries are archived, never deleted. A guardian gets only what forGuardian()
// allows for the signed-in student's own class, without staff IDs.
import { and, asc, eq, gte, isNull } from "drizzle-orm";
import type { StaffIdentity } from "./auth.server";
import { eventItem, forGuardian, validate, type CalEntry, type CalItem } from "./calendar-rules";
import { getDb } from "./db/client.server";
import { calendarEntries, foEvents, foNotices, students } from "./db/schema";
import { today } from "./dates";
import type { Notice, SchoolEvent } from "./front-rules";
import { allowed, guardedWrite, newId, refuse, type WriteResult } from "./staff-write.server";

const PERM = "module.academics" as const;

/** The calendar's own entries and the Front Office events, already as calendar items. */
export interface CalendarData {
  entries: CalEntry[];
  events: CalItem[];
}

async function ownEntries(): Promise<CalEntry[]> {
  const rows = await getDb()
    .db.select()
    .from(calendarEntries)
    .where(isNull(calendarEntries.archivedAt))
    .orderBy(asc(calendarEntries.fromDate), asc(calendarEntries.id));
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind as CalEntry["kind"],
    title: r.title,
    from: r.fromDate,
    to: r.toDate,
    audience: r.audience,
    note: r.note,
    createdBy: r.createdBy,
  }));
}

async function eventItems(): Promise<CalItem[]> {
  const rows = await getDb()
    .db.select()
    .from(foEvents)
    .where(isNull(foEvents.archivedAt))
    .orderBy(asc(foEvents.date), asc(foEvents.startTime), asc(foEvents.id));
  return rows.map((r) =>
    eventItem({
      id: r.id,
      name: r.name,
      type: r.type as SchoolEvent["type"],
      date: r.date,
      start: r.startTime,
      end: r.endTime,
      venue: r.venue,
      audience: r.audience,
      createdBy: r.createdBy,
    }),
  );
}

/** Null for a login without the permission. */
export async function calendarData(identity: StaffIdentity): Promise<CalendarData | null> {
  if (!(await allowed(identity, PERM))) return null;
  return { entries: await ownEntries(), events: await eventItems() };
}

export interface CalendarInput {
  id?: string | undefined;
  kind: string;
  title: string;
  from: string;
  to: string;
  audience: string;
  note: string;
  idempotencyKey: string;
}

export async function saveEntry(
  input: CalendarInput,
  identity: StaffIdentity,
): Promise<WriteResult> {
  const entry = {
    kind: input.kind as CalEntry["kind"],
    title: input.title.trim(),
    from: input.from,
    to: input.to,
    audience: input.audience.trim(),
    note: input.note.trim(),
  };
  const problem = validate(entry);
  if (problem) return { ok: false, message: problem };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "calendar.entry",
    input,
    async (tx, actorId) => {
      const values = {
        kind: entry.kind,
        title: entry.title,
        fromDate: entry.from,
        toDate: entry.to,
        audience: entry.audience,
        note: entry.note,
      };
      const id = input.id ?? newId("CL");
      if (input.id) {
        const changed = await tx
          .update(calendarEntries)
          .set({ ...values, updatedAt: new Date() })
          .where(and(eq(calendarEntries.id, id), isNull(calendarEntries.archivedAt)))
          .returning({ id: calendarEntries.id });
        if (!changed.length) refuse("Calendar entry not found");
      } else await tx.insert(calendarEntries).values({ id, ...values, createdBy: actorId });
      return {
        id,
        action: input.id ? "calendar.entry.update" : "calendar.entry.create",
        entity: "calendar_entry",
        details: { kind: entry.kind, from: entry.from, to: entry.to },
      };
    },
  );
}

export async function archiveEntry(
  input: { id: string; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "calendar.archive",
    input,
    async (tx, actorId) => {
      const changed = await tx
        .update(calendarEntries)
        .set({ archivedAt: new Date(), archivedBy: actorId, updatedAt: new Date() })
        .where(and(eq(calendarEntries.id, input.id), isNull(calendarEntries.archivedAt)))
        .returning({ id: calendarEntries.id });
      if (!changed.length) refuse("Calendar entry not found");
      return {
        id: input.id,
        action: "calendar.entry.archive",
        entity: "calendar_entry",
        details: {},
      };
    },
  );
}

export type GuardianNotice = Pick<Notice, "id" | "name" | "description" | "from" | "to">;
export interface GuardianCalendar {
  items: CalItem[];
  notices: GuardianNotice[];
}

/**
 * What one student's family sees. The caller must already have verified the guardian session: the
 * Student ID comes from it, never from the request. Weekly meetings are never for families (see
 * forGuardian), so they are not read here at all.
 */
export async function guardianCalendar(studentId: string): Promise<GuardianCalendar> {
  const { db } = getDb();
  const [student] = await db
    .select({ className: students.className })
    .from(students)
    .where(eq(students.studentId, studentId))
    .limit(1);
  if (!student) return { items: [], notices: [] };
  const className = student.className ?? "";
  const own = (await ownEntries()).map((e) => ({ ...e, source: "Calendar" as const }));
  const items = [...own, ...(await eventItems())]
    .filter((i) => forGuardian(i, className))
    .map((i) => ({ ...i, createdBy: "" }))
    .sort((a, b) => a.from.localeCompare(b.from));
  // Notices addressed to students, while they are current.
  const notices = await db
    .select({
      id: foNotices.id,
      name: foNotices.name,
      description: foNotices.description,
      from: foNotices.fromDate,
      to: foNotices.toDate,
    })
    .from(foNotices)
    .where(
      and(
        eq(foNotices.audience, "Student"),
        gte(foNotices.toDate, today()),
        isNull(foNotices.archivedAt),
      ),
    )
    .orderBy(asc(foNotices.fromDate), asc(foNotices.id));
  return { items, notices };
}
