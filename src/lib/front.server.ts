// Front Office on the server: complaints, postal dispatch and receive, visitors, notices and school
// events. Permission: module.front-office. Records are archived, never deleted. An attachment is kept
// in its row (base64, at most 5 MB) and leaves only through frontFile(), under the same permission.
// SMS is never sent from this module: a notice with SMS requested is "Waiting for SMS service".
import { and, asc, desc, eq, getTableColumns, isNull, ne, sql } from "drizzle-orm";
import type { StaffIdentity } from "./auth.server";
import { getDb } from "./db/client.server";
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
  uploadProblem,
  visitorProblem,
  type FileInfo,
  type FileList,
  type FileUpload,
  type FrontData,
  type FrontList,
} from "./front-rules";
import {
  allowed,
  guardedWrite,
  newId,
  refuse,
  type Tx,
  type WriteResult,
} from "./staff-write.server";

const PERM = "module.front-office" as const;
export type FrontResult = WriteResult;

/** No `file` and no `removeFile` leaves a saved attachment as it is. */
interface Attachment {
  file?: FileUpload | undefined;
  removeFile?: boolean | undefined;
}

const fileCols = ({ file, removeFile }: Attachment) =>
  file
    ? { fileName: file.name, fileType: file.type, fileSize: file.size, fileData: file.data }
    : removeFile
      ? { fileName: null, fileType: null, fileSize: null, fileData: null }
      : {};

const TABLES = {
  complaints: { table: foComplaints, entity: "fo_complaint", name: "Complaint" },
  posts: { table: foPostal, entity: "fo_postal", name: "Postal record" },
  visitors: { table: foVisitors, entity: "fo_visitor", name: "Visitor" },
  notices: { table: foNotices, entity: "fo_notice", name: "Notice" },
  events: { table: foEvents, entity: "fo_event", name: "Event" },
} as const;

/** Changes a record that is still on the list; an unknown or removed one stops the write. */
async function change<T extends (typeof TABLES)[FrontList]["table"]>(
  tx: Tx,
  table: T,
  id: string,
  values: Partial<T["$inferInsert"]>,
  name: string,
) {
  const rows = await tx
    .update(table as typeof foEvents)
    .set({ ...(values as Partial<typeof foEvents.$inferInsert>), updatedAt: new Date() })
    .where(and(eq(table.id, id), isNull(table.archivedAt)))
    .returning({ id: table.id });
  if (!rows.length) refuse(`${name} not found`);
}

export interface ComplaintInput extends Attachment {
  id?: string | undefined;
  date: string;
  type: string;
  by: string;
  mobile: string;
  details: string;
  status: string;
  resolution: string;
  idempotencyKey: string;
}

export async function saveComplaint(
  input: ComplaintInput,
  identity: StaffIdentity,
): Promise<FrontResult> {
  const problem = complaintProblem({ ...input, file: undefined }) ?? uploadProblem(input.file);
  if (problem) return { ok: false, message: problem };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "front.complaint",
    input,
    async (tx, actorId) => {
      const values = {
        date: input.date,
        type: input.type,
        by: input.by.trim(),
        mobile: normMobile(input.mobile),
        details: input.details.trim(),
        status: input.status,
        resolution: input.resolution.trim(),
        ...fileCols(input),
      };
      const id = input.id ?? newId("CP");
      if (input.id) await change(tx, foComplaints, id, values, "Complaint");
      else await tx.insert(foComplaints).values({ id, ...values, createdBy: actorId });
      return {
        id,
        action: input.id ? "front.complaint.update" : "front.complaint.create",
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
      const [row] = await tx
        .select({
          date: foComplaints.date,
          type: foComplaints.type,
          by: foComplaints.by,
          mobile: foComplaints.mobile,
          details: foComplaints.details,
        })
        .from(foComplaints)
        .where(and(eq(foComplaints.id, input.id), isNull(foComplaints.archivedAt)));
      if (!row) refuse("Complaint not found");
      const problem = complaintProblem({
        ...row,
        status: input.status,
        resolution: input.resolution,
      });
      if (problem) refuse(problem);
      await change(
        tx,
        foComplaints,
        input.id,
        { status: input.status, resolution: input.resolution.trim() },
        "Complaint",
      );
      return {
        id: input.id,
        action: "front.complaint.status",
        entity: "fo_complaint",
        details: { status: input.status },
      };
    },
  );
}

export interface PostInput extends Attachment {
  id?: string | undefined;
  kind: string;
  date: string;
  from: string;
  to: string;
  ref: string;
  address: string;
  note: string;
  idempotencyKey: string;
}

export async function savePost(input: PostInput, identity: StaffIdentity): Promise<FrontResult> {
  const problem = postProblem({ ...input, file: undefined }) ?? uploadProblem(input.file);
  if (problem) return { ok: false, message: problem };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "front.post",
    input,
    async (tx, actorId) => {
      const ref = input.ref.trim();
      const [same] = await tx
        .select({ id: foPostal.id })
        .from(foPostal)
        .where(
          and(
            eq(foPostal.kind, input.kind),
            sql`lower(${foPostal.ref}) = lower(${ref})`,
            isNull(foPostal.archivedAt),
            ne(foPostal.id, input.id ?? ""),
          ),
        );
      if (same) refuse("This reference no is already recorded");
      const values = {
        kind: input.kind,
        date: input.date,
        fromParty: input.from.trim(),
        toParty: input.to.trim(),
        ref,
        address: input.address.trim(),
        note: input.note.trim(),
        ...fileCols(input),
      };
      const id = input.id ?? newId("PD");
      if (input.id) await change(tx, foPostal, id, values, "Postal record");
      else await tx.insert(foPostal).values({ id, ...values, createdBy: actorId });
      return {
        id,
        action: input.id ? "front.post.update" : "front.post.create",
        entity: "fo_postal",
        details: { kind: input.kind, ref },
      };
    },
  );
}

export interface VisitorInput {
  id?: string | undefined;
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
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "front.visitor",
    input,
    async (tx, actorId) => {
      const values = {
        date: input.date,
        name: input.name.trim(),
        purpose: input.purpose.trim(),
        mobile: normMobile(input.mobile),
        meet: input.meet.trim(),
        inTime: input.inTime,
        outTime: input.outTime || null,
      };
      const id = input.id ?? newId("VS");
      // A form opened before the check-out still shows no out time; saving it must not erase it.
      if (input.id && !values.outTime) {
        const [row] = await tx
          .select({ outTime: foVisitors.outTime })
          .from(foVisitors)
          .where(eq(foVisitors.id, id))
          .for("update");
        if (row?.outTime) refuse(`Already checked out at ${row.outTime}. Enter the out time`);
      }
      if (input.id) await change(tx, foVisitors, id, values, "Visitor");
      else await tx.insert(foVisitors).values({ id, ...values, createdBy: actorId });
      return {
        id,
        action: input.id ? "front.visitor.update" : "front.visitor.create",
        entity: "fo_visitor",
        details: { date: input.date },
      };
    },
  );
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
      const [row] = await tx
        .select()
        .from(foVisitors)
        .where(and(eq(foVisitors.id, input.id), isNull(foVisitors.archivedAt)));
      if (!row) refuse("Visitor not found");
      const problem = checkOutProblem(
        { inTime: row.inTime, outTime: row.outTime ?? "" },
        input.outTime,
      );
      if (problem) refuse(problem);
      const out = await tx
        .update(foVisitors)
        .set({ outTime: input.outTime, updatedAt: new Date() })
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

export interface NoticeInput extends Attachment {
  id?: string | undefined;
  audience: string;
  name: string;
  description: string;
  from: string;
  to: string;
  sms: boolean;
  idempotencyKey: string;
}

export async function saveNotice(
  input: NoticeInput,
  identity: StaffIdentity,
): Promise<FrontResult> {
  const problem =
    noticeProblem({ ...input, for: input.audience, file: undefined }) ?? uploadProblem(input.file);
  if (problem) return { ok: false, message: problem };
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "front.notice",
    input,
    async (tx, actorId) => {
      const values = {
        audience: input.audience,
        name: input.name.trim(),
        description: input.description.trim(),
        fromDate: input.from,
        toDate: input.to,
        smsStatus: smsStatusFor(input.sms),
        ...fileCols(input),
      };
      const id = input.id ?? newId("NT");
      if (input.id) await change(tx, foNotices, id, values, "Notice");
      else await tx.insert(foNotices).values({ id, ...values, createdBy: actorId });
      return {
        id,
        action: input.id ? "front.notice.update" : "front.notice.create",
        entity: "fo_notice",
        details: { audience: input.audience, sms: input.sms },
      };
    },
  );
}

export interface EventInput {
  id?: string | undefined;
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
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "front.event",
    input,
    async (tx, actorId) => {
      // Serialise bookings of the same venue and day, so two saves cannot both pass the clash check.
      const venue = input.venue.trim();
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`venue:${input.date}:${venue.toLowerCase()}`}))`,
      );
      const sameDay = await tx
        .select()
        .from(foEvents)
        .where(
          and(
            eq(foEvents.date, input.date),
            sql`lower(${foEvents.venue}) = lower(${venue})`,
            isNull(foEvents.archivedAt),
            ne(foEvents.id, input.id ?? ""),
          ),
        );
      const clash = sameDay.find((other) =>
        eventClashes(
          { date: input.date, venue, start: input.start, end: input.end },
          { date: other.date, venue: other.venue, start: other.startTime, end: other.endTime },
        ),
      );
      if (clash) refuse(`${venue} is already booked for "${clash.name}" at that time`);
      const values = {
        name: input.name.trim(),
        type: input.type,
        date: input.date,
        startTime: input.start,
        endTime: input.end,
        venue,
        organizer: input.organizer.trim(),
        audience: input.audience.trim(),
        description: input.description.trim(),
      };
      const id = input.id ?? newId("EVT");
      if (input.id) await change(tx, foEvents, id, values, "Event");
      else await tx.insert(foEvents).values({ id, ...values, createdBy: actorId });
      return {
        id,
        action: input.id ? "front.event.update" : "front.event.create",
        entity: "fo_event",
        details: { date: input.date, venue },
      };
    },
  );
}

export interface ArchiveInput {
  list: FrontList;
  id: string;
  idempotencyKey: string;
}

/** The screens' Delete: the record leaves the lists and stays in the database. */
export async function archiveRecord(
  input: ArchiveInput,
  identity: StaffIdentity,
): Promise<FrontResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "front.archive",
    input,
    async (tx, actorId) => {
      const { table, entity, name } = TABLES[input.list];
      await change(tx, table, input.id, { archivedAt: new Date(), archivedBy: actorId }, name);
      return { id: input.id, action: `front.${input.list}.archive`, entity, details: {} };
    },
  );
}

const fileOf = (r: {
  fileName: string | null;
  fileType: string | null;
  fileSize: number | null;
  stored: boolean;
}): FileInfo | undefined =>
  r.fileName
    ? { name: r.fileName, type: r.fileType ?? "", size: r.fileSize ?? 0, stored: r.stored }
    : undefined;

/** The records still on the lists, newest entry first. Null for a login without the permission. */
export async function frontData(identity: StaffIdentity): Promise<FrontData | null> {
  if (!(await allowed(identity, PERM))) return null;
  const { db } = getDb();
  // The file body is left out of every list read: only whether there is one.
  const { fileData: complaintFile, ...complaintColumns } = getTableColumns(foComplaints);
  const { fileData: postFile, ...postColumns } = getTableColumns(foPostal);
  const { fileData: noticeFile, ...noticeColumns } = getTableColumns(foNotices);
  const complaints = await db
    .select({ ...complaintColumns, stored: sql<boolean>`${complaintFile} is not null` })
    .from(foComplaints)
    .where(isNull(foComplaints.archivedAt))
    .orderBy(desc(foComplaints.createdAt), desc(foComplaints.id));
  const posts = await db
    .select({ ...postColumns, stored: sql<boolean>`${postFile} is not null` })
    .from(foPostal)
    .where(isNull(foPostal.archivedAt))
    .orderBy(desc(foPostal.createdAt), desc(foPostal.id));
  const notices = await db
    .select({ ...noticeColumns, stored: sql<boolean>`${noticeFile} is not null` })
    .from(foNotices)
    .where(isNull(foNotices.archivedAt))
    .orderBy(desc(foNotices.createdAt), desc(foNotices.id));
  const visitors = await db
    .select()
    .from(foVisitors)
    .where(isNull(foVisitors.archivedAt))
    .orderBy(desc(foVisitors.createdAt), desc(foVisitors.id));
  const events = await db
    .select()
    .from(foEvents)
    .where(isNull(foEvents.archivedAt))
    .orderBy(asc(foEvents.date), asc(foEvents.startTime), asc(foEvents.id));
  return {
    complaints: complaints.map((r) => ({
      id: r.id,
      date: r.date,
      type: r.type as FrontData["complaints"][number]["type"],
      by: r.by,
      mobile: r.mobile,
      details: r.details,
      status: r.status as FrontData["complaints"][number]["status"],
      resolution: r.resolution,
      file: fileOf(r),
      createdBy: r.createdBy,
    })),
    posts: posts.map((r) => ({
      id: r.id,
      kind: r.kind as FrontData["posts"][number]["kind"],
      date: r.date,
      from: r.fromParty,
      to: r.toParty,
      ref: r.ref,
      address: r.address,
      note: r.note,
      file: fileOf(r),
      createdBy: r.createdBy,
    })),
    visitors: visitors.map((r) => ({
      id: r.id,
      date: r.date,
      name: r.name,
      purpose: r.purpose,
      mobile: r.mobile,
      meet: r.meet,
      inTime: r.inTime,
      outTime: r.outTime ?? "",
      createdBy: r.createdBy,
    })),
    notices: notices.map((r) => ({
      id: r.id,
      for: r.audience as FrontData["notices"][number]["for"],
      name: r.name,
      description: r.description,
      from: r.fromDate,
      to: r.toDate,
      sms: r.smsStatus !== "Not requested",
      smsStatus: r.smsStatus as FrontData["notices"][number]["smsStatus"],
      file: fileOf(r),
      createdBy: r.createdBy,
    })),
    events: events.map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type as FrontData["events"][number]["type"],
      date: r.date,
      start: r.startTime,
      end: r.endTime,
      venue: r.venue,
      organizer: r.organizer,
      audience: r.audience,
      description: r.description,
      createdBy: r.createdBy,
    })),
  };
}

export interface StoredFile {
  name: string;
  type: string;
  data: string;
}

/** One attachment, for download. Null when there is none or the login may not read it. */
export async function frontFile(
  identity: StaffIdentity,
  input: { list: FileList; id: string },
): Promise<StoredFile | null> {
  if (!(await allowed(identity, PERM))) return null;
  const table = TABLES[input.list].table as typeof foNotices;
  const [row] = await getDb()
    .db.select({ name: table.fileName, type: table.fileType, data: table.fileData })
    .from(table)
    .where(and(eq(table.id, input.id), isNull(table.archivedAt)));
  return row?.name && row.type && row.data
    ? { name: row.name, type: row.type, data: row.data }
    : null;
}
