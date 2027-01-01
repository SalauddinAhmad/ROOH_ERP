// Front Office on the server (Batch 5): complaints, postal dispatch and receive, visitors, notices and
// school events. Permission: module.front-office. Attachments are stored as metadata only (name, type,
// size); the file body is never written here. SMS is never sent from this module: a notice with SMS
// requested is recorded as "Waiting for SMS service".
import { and, eq, isNull, sql } from "drizzle-orm";
import type { StaffIdentity } from "./auth.server";
import { foComplaints, foEvents, foNotices, foPostal, foVisitors } from "./db/schema";
import { today } from "./dates";
import {
  checkOutProblem,
  complaintProblem,
  eventClashes,
  eventProblem,
  noticeProblem,
  normMobile,
  postProblem,
  smsStatusFor,
  visitorProblem,
  type FileMeta,
} from "./front-rules";
import { guardedWrite, newId, refuse, type WriteResult } from "./staff-write.server";

const PERM = "module.front-office" as const;
export type FrontResult = WriteResult;

const fileCols = (f?: FileMeta) =>
  f ? { fileName: f.name, fileType: f.type, fileSize: f.size } : {};

export interface ComplaintInput {
  date: string;
  type: string;
  by: string;
  mobile: string;
  details: string;
  status: string;
  resolution: string;
  file?: FileMeta | undefined;
  idempotencyKey: string;
}

export async function saveComplaint(
  input: ComplaintInput,
  identity: StaffIdentity,
): Promise<FrontResult> {
  const problem = complaintProblem(input);
  if (problem) return { ok: false, message: problem };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "front.complaint",
    input,
    async (tx) => {
      const id = newId("CP");
      await tx.insert(foComplaints).values({
        id,
        date: input.date,
        type: input.type,
        by: input.by.trim(),
        mobile: normMobile(input.mobile),
        details: input.details.trim(),
        status: input.status,
        resolution: input.resolution.trim(),
        ...fileCols(input.file),
      });
      return {
        id,
        action: "front.complaint.create",
        entity: "fo_complaint",
        details: { type: input.type, status: input.status },
      };
    },
  );
}

export interface ComplaintStatusInput {
  id: string;
  status: string;
  resolution: string;
  idempotencyKey: string;
}

export async function setComplaintStatus(
  input: ComplaintStatusInput,
  identity: StaffIdentity,
): Promise<FrontResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "front.complaint.status",
    input,
    async (tx) => {
      const [row] = await tx.select().from(foComplaints).where(eq(foComplaints.id, input.id));
      if (!row) refuse("Complaint not found");
      const problem = complaintProblem({
        date: row.date,
        type: row.type,
        by: row.by,
        mobile: row.mobile,
        details: row.details,
        status: input.status,
        resolution: input.resolution,
      });
      if (problem) refuse(problem);
      await tx
        .update(foComplaints)
        .set({ status: input.status, resolution: input.resolution.trim() })
        .where(eq(foComplaints.id, input.id));
      return {
        id: input.id,
        action: "front.complaint.status",
        entity: "fo_complaint",
        details: { status: input.status },
      };
    },
  );
}

export interface PostInput {
  kind: string;
  date: string;
  from: string;
  to: string;
  ref: string;
  address: string;
  note: string;
  file?: FileMeta | undefined;
  idempotencyKey: string;
}

export async function savePost(input: PostInput, identity: StaffIdentity): Promise<FrontResult> {
  const problem = postProblem(input);
  if (problem) return { ok: false, message: problem };
  return guardedWrite(identity, PERM, input.idempotencyKey, "front.post", input, async (tx) => {
    const id = newId("PD");
    await tx.insert(foPostal).values({
      id,
      kind: input.kind,
      date: input.date,
      fromParty: input.from.trim(),
      toParty: input.to.trim(),
      ref: input.ref.trim(),
      address: input.address.trim(),
      note: input.note.trim(),
      ...fileCols(input.file),
    });
    return {
      id,
      action: "front.post.create",
      entity: "fo_postal",
      details: { kind: input.kind, ref: input.ref.trim() },
    };
  });
}

export interface VisitorInput {
  date: string;
  name: string;
  purpose: string;
  mobile: string;
  meet: string;
  inTime: string;
  outTime: string;
  idempotencyKey: string;
}

export async function saveVisitor(
  input: VisitorInput,
  identity: StaffIdentity,
): Promise<FrontResult> {
  const problem = visitorProblem({ ...input, today: today() });
  if (problem) return { ok: false, message: problem };
  return guardedWrite(identity, PERM, input.idempotencyKey, "front.visitor", input, async (tx) => {
    const id = newId("VS");
    await tx.insert(foVisitors).values({
      id,
      date: input.date,
      name: input.name.trim(),
      purpose: input.purpose.trim(),
      mobile: normMobile(input.mobile),
      meet: input.meet.trim(),
      inTime: input.inTime,
      outTime: input.outTime || null,
    });
    return {
      id,
      action: "front.visitor.create",
      entity: "fo_visitor",
      details: { date: input.date },
    };
  });
}

export interface CheckOutInput {
  id: string;
  outTime: string;
  idempotencyKey: string;
}

/** Visitor check-out: only once, and only after the in time. */
export async function checkOutVisitor(
  input: CheckOutInput,
  identity: StaffIdentity,
): Promise<FrontResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "front.visitor.checkout",
    input,
    async (tx) => {
      const [row] = await tx.select().from(foVisitors).where(eq(foVisitors.id, input.id));
      if (!row) refuse("Visitor not found");
      const problem = checkOutProblem(
        { inTime: row.inTime, outTime: row.outTime ?? "" },
        input.outTime,
      );
      if (problem) refuse(problem);
      const out = await tx
        .update(foVisitors)
        .set({ outTime: input.outTime })
        .where(and(eq(foVisitors.id, input.id), isNull(foVisitors.outTime)))
        .returning({ id: foVisitors.id });
      if (out.length === 0) refuse("Already checked out");
      return {
        id: input.id,
        action: "front.visitor.checkout",
        entity: "fo_visitor",
        details: { outTime: input.outTime },
      };
    },
  );
}

export interface NoticeInput {
  audience: string;
  name: string;
  description: string;
  from: string;
  to: string;
  sms: boolean;
  file?: FileMeta | undefined;
  idempotencyKey: string;
}

export async function saveNotice(
  input: NoticeInput,
  identity: StaffIdentity,
): Promise<FrontResult> {
  const problem = noticeProblem({ ...input, for: input.audience });
  if (problem) return { ok: false, message: problem };
  return guardedWrite(identity, PERM, input.idempotencyKey, "front.notice", input, async (tx) => {
    const id = newId("NT");
    await tx.insert(foNotices).values({
      id,
      audience: input.audience,
      name: input.name.trim(),
      description: input.description.trim(),
      fromDate: input.from,
      toDate: input.to,
      smsStatus: smsStatusFor(input.sms),
      ...fileCols(input.file),
    });
    return {
      id,
      action: "front.notice.create",
      entity: "fo_notice",
      details: { audience: input.audience, sms: input.sms },
    };
  });
}

export interface EventInput {
  name: string;
  type: string;
  date: string;
  start: string;
  end: string;
  venue: string;
  organizer: string;
  audience: string;
  description: string;
  idempotencyKey: string;
}

/** Saves a school event. A second event on the same venue and overlapping time is refused. */
export async function saveEvent(input: EventInput, identity: StaffIdentity): Promise<FrontResult> {
  const problem = eventProblem(input);
  if (problem) return { ok: false, message: problem };
  return guardedWrite(identity, PERM, input.idempotencyKey, "front.event", input, async (tx) => {
    // Serialise bookings of the same venue and day, so two saves cannot both pass the clash check.
    const venue = input.venue.trim();
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`venue:${input.date}:${venue.toLowerCase()}`}))`,
    );
    const sameDay = await tx
      .select()
      .from(foEvents)
      .where(and(eq(foEvents.date, input.date), sql`lower(${foEvents.venue}) = lower(${venue})`));
    const clash = sameDay.find((other) =>
      eventClashes(
        { date: input.date, venue, start: input.start, end: input.end },
        { date: other.date, venue: other.venue, start: other.startTime, end: other.endTime },
      ),
    );
    if (clash)
      refuse(
        `Venue ${input.venue.trim()} is already booked ${clash.startTime} to ${clash.endTime} that day`,
      );
    const id = newId("EVT");
    await tx.insert(foEvents).values({
      id,
      name: input.name.trim(),
      type: input.type,
      date: input.date,
      startTime: input.start,
      endTime: input.end,
      venue: input.venue.trim(),
      organizer: input.organizer.trim(),
      audience: input.audience.trim(),
      description: input.description.trim(),
    });
    return {
      id,
      action: "front.event.create",
      entity: "fo_event",
      details: { date: input.date, venue: input.venue.trim() },
    };
  });
}
