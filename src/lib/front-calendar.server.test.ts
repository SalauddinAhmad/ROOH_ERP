import { beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Front Office and the Academic Calendar on an in-memory PostgreSQL with every committed migration
// applied. All names and numbers are made up.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });
vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const front = await import("./front.server");
const cal = await import("./calendar.server");

const who = (employeeId: string, role: string): StaffIdentity => ({
  employeeId,
  name: employeeId,
  role,
});
const office = who("EMP-103", "hr_admin"); // module.front-office
const admin = who("EMP-104", "super_admin");
const outsider = who("EMP-107", "staff");

const q = async <T>(sql: string) => (await pg.query<T>(sql)).rows;
const idOf = (r: { ok: boolean; id?: string }) => r.id ?? "";
const msgOf = (r: { ok: boolean; message?: string }) => r.message ?? "";
// "%PDF-1.4" is 8 bytes.
const PDF = { name: "letter.pdf", type: "application/pdf", size: 8, data: "JVBERi0xLjQ=" };
let n = 0;
const key = () => `TEST-KEY-${String(++n).padStart(4, "0")}`;

const complaint = (more: object = {}) => ({
  date: "2026-12-01",
  type: "Technical Issues",
  by: "Test Parent",
  mobile: "017 1100-0009",
  details: "Projector broken",
  status: "Open",
  resolution: "",
  idempotencyKey: key(),
  ...more,
});
const event = (more: object = {}) => ({
  name: "Fair",
  type: "Cultural",
  date: "2027-03-01",
  start: "09:00",
  end: "11:00",
  venue: "Test Hall",
  organizer: "",
  audience: "All",
  description: "",
  idempotencyKey: key(),
  ...more,
});
const entry = (more: object = {}) => ({
  kind: "Event",
  title: "Test entry",
  from: "2027-03-05",
  to: "2027-03-05",
  audience: "All",
  note: "",
  idempotencyKey: key(),
  ...more,
});

beforeAll(async () => {
  const dir = join(process.cwd(), "drizzle");
  for (const f of readdirSync(dir)
    .filter((f) => /^\d{4}_.*\.sql$/.test(f))
    .sort())
    await pg.exec(readFileSync(join(dir, f), "utf8").split("--> statement-breakpoint").join("\n"));
  await pg.query(`INSERT INTO employees (employee_id, name, role, login_active) VALUES
    ('EMP-103', 'Office', 'hr_admin', true),
    ('EMP-104', 'Admin', 'super_admin', true),
    ('EMP-107', 'Outsider', 'staff', true)`);
  await pg.query(`INSERT INTO students (student_id, name, class_name) VALUES
    ('TEST-KG', 'Child A', 'KG'), ('TEST-G6', 'Child B', 'Grade 6')`);
});

describe("front office records", () => {
  it("edits a complaint and keeps who entered it", async () => {
    const made = await front.saveComplaint(complaint(), office);
    expect(made.ok).toBe(true);
    const edit = await front.saveComplaint(
      complaint({ id: idOf(made), status: "Resolved", resolution: "Lamp replaced" }),
      admin,
    );
    expect(edit.ok).toBe(true);
    const got = (await front.frontData(office))!.complaints.find((c) => c.id === idOf(made));
    expect(got).toMatchObject({
      mobile: "01711000009",
      status: "Resolved",
      resolution: "Lamp replaced",
      createdBy: "EMP-103",
    });
  });

  it("archives instead of deleting, and refuses to change a removed record", async () => {
    const made = await front.saveComplaint(complaint(), office);
    const gone = await front.archiveRecord(
      { list: "complaints", id: idOf(made), idempotencyKey: key() },
      office,
    );
    expect(gone.ok).toBe(true);
    expect((await front.frontData(office))!.complaints.map((c) => c.id)).not.toContain(idOf(made));
    expect(await q(`SELECT archived_by FROM fo_complaints WHERE id='${idOf(made)}'`)).toEqual([
      { archived_by: "EMP-103" },
    ]);
    const edit = await front.saveComplaint(complaint({ id: idOf(made) }), office);
    expect(msgOf(edit)).toBe("Complaint not found");
  });

  it("keeps an attachment, leaves it on an edit, and hands it only to the front office", async () => {
    const made = await front.saveComplaint(complaint({ file: PDF }), office);
    const id = idOf(made);
    await front.saveComplaint(complaint({ id }), office);
    const listed = (await front.frontData(office))!.complaints.find((c) => c.id === id)!;
    expect(listed.file).toEqual({
      name: "letter.pdf",
      type: "application/pdf",
      size: 8,
      stored: true,
    });
    expect(await front.frontFile(office, { list: "complaints", id })).toEqual({
      name: "letter.pdf",
      type: "application/pdf",
      data: PDF.data,
    });
    expect(await front.frontFile(outsider, { list: "complaints", id })).toBeNull();
    await front.saveComplaint(complaint({ id, removeFile: true }), office);
    expect(await front.frontFile(office, { list: "complaints", id })).toBeNull();
  });

  it("refuses an attachment sent without its file", async () => {
    const r = await front.saveComplaint(complaint({ file: { ...PDF, data: undefined } }), office);
    expect(msgOf(r)).toBe("The attachment did not upload. Choose the file again");
  });

  it("frees a postal reference once its record is removed", async () => {
    const post = (more: object = {}) => ({
      kind: "dispatch",
      date: "2026-12-01",
      from: "School",
      to: "Board",
      ref: "REF-1",
      address: "",
      note: "",
      idempotencyKey: key(),
      ...more,
    });
    const made = await front.savePost(post(), office);
    expect(msgOf(await front.savePost(post({ ref: "ref-1" }), office))).toBe(
      "This reference no is already recorded",
    );
    expect((await front.savePost(post({ id: idOf(made), to: "Ministry" }), office)).ok).toBe(true);
    await front.archiveRecord({ list: "posts", id: idOf(made), idempotencyKey: key() }, office);
    expect((await front.savePost(post(), office)).ok).toBe(true);
  });

  it("checks the venue on edit, ignoring the event itself and removed ones", async () => {
    const first = await front.saveEvent(event(), office);
    expect((await front.saveEvent(event({ id: idOf(first), end: "10:30" }), office)).ok).toBe(true);
    const second = await front.saveEvent(event({ start: "13:00", end: "14:00" }), office);
    const moved = await front.saveEvent(event({ id: idOf(second), start: "10:00" }), office);
    expect(msgOf(moved)).toBe('Test Hall is already booked for "Fair" at that time');
    await front.archiveRecord({ list: "events", id: idOf(first), idempotencyKey: key() }, office);
    expect((await front.saveEvent(event({ id: idOf(second), start: "10:00" }), office)).ok).toBe(
      true,
    );
  });

  it("does not let a form opened before the check-out erase it", async () => {
    const visit = (more: object = {}) => ({
      date: "2026-12-01",
      name: "Test Visitor",
      purpose: "Admission",
      mobile: "01711000010",
      meet: "",
      inTime: "09:00",
      outTime: "",
      idempotencyKey: key(),
      ...more,
    });
    const id = idOf(await front.saveVisitor(visit(), office));
    await front.checkOutVisitor({ id, outTime: "10:15", idempotencyKey: key() }, office);
    expect(msgOf(await front.saveVisitor(visit({ id }), office))).toBe(
      "Already checked out at 10:15. Enter the out time",
    );
    expect((await front.saveVisitor(visit({ id, outTime: "10:30" }), office)).ok).toBe(true);
    const got = (await front.frontData(office))!.visitors.find((v) => v.id === id);
    expect(got?.outTime).toBe("10:30");
  });

  it("gives nothing to a login without module.front-office", async () => {
    expect(await front.frontData(outsider)).toBeNull();
    const r = await front.archiveRecord(
      { list: "events", id: "x", idempotencyKey: key() },
      outsider,
    );
    expect(msgOf(r)).toBe("You do not have access to this section");
  });
});

describe("academic calendar", () => {
  it("is seeded with the 42 official entries", async () => {
    const seeded = await q<{ id: string; title: string; from_date: Date }>(
      `SELECT id, title, from_date::text AS from_date FROM calendar_entries
       WHERE id LIKE 'AC-%' ORDER BY id`,
    );
    expect(seeded).toHaveLength(42);
    expect(seeded[0]).toEqual({ id: "AC-01", title: "Orientation", from_date: "2026-07-20" });
    expect(seeded[41]).toEqual({
      id: "AC-42",
      title: "Final Term Report Card",
      from_date: "2027-06-30",
    });
  });

  it("adds, edits and archives under module.academics only", async () => {
    expect(msgOf(await cal.saveEntry(entry(), office))).toBe(
      "You do not have access to this section",
    );
    expect(await cal.calendarData(office)).toBeNull();
    expect(msgOf(await cal.saveEntry(entry({ to: "2027-03-04" }), admin))).toBe(
      "End date cannot be before start date",
    );
    const made = await cal.saveEntry(entry(), admin);
    const id = idOf(made);
    expect((await cal.saveEntry(entry({ id, title: "Renamed" }), admin)).ok).toBe(true);
    expect((await cal.calendarData(admin))!.entries.find((e) => e.id === id)).toMatchObject({
      title: "Renamed",
      createdBy: "EMP-104",
    });
    expect((await cal.archiveEntry({ id, idempotencyKey: key() }, admin)).ok).toBe(true);
    expect((await cal.calendarData(admin))!.entries.map((e) => e.id)).not.toContain(id);
    expect(msgOf(await cal.saveEntry(entry({ id }), admin))).toBe("Calendar entry not found");
  });

  it("gives a family only what is for their own class, and no staff IDs or meetings", async () => {
    await cal.saveEntry(entry({ title: "KG picnic", audience: "KG" }), admin);
    await cal.saveEntry(entry({ title: "Staff training", audience: "Teachers" }), admin);
    await cal.saveEntry(entry({ title: "Parents meet", kind: "Meeting" }), admin);
    await front.saveEvent(
      event({ name: "Grade 6 quiz", audience: "Grade 6", date: "2027-03-09" }),
      office,
    );
    const notice = (more: object) => ({
      audience: "Student",
      name: "Current notice",
      description: "Bring ID",
      from: "2026-12-01",
      to: "2999-01-01",
      sms: false,
      idempotencyKey: key(),
      ...more,
    });
    await front.saveNotice(notice({}), office);
    await front.saveNotice(notice({ name: "Old notice", to: "2026-12-02" }), office);
    await front.saveNotice(notice({ name: "Admin notice", audience: "Admin" }), office);

    const kg = await cal.guardianCalendar("TEST-KG");
    const titles = kg.items.map((i) => i.title);
    expect(titles).toContain("KG picnic");
    expect(titles).toContain("Orientation");
    expect(titles).not.toContain("Staff training");
    expect(titles).not.toContain("Parents meet");
    expect(titles).not.toContain("Grade 6 quiz");
    expect(kg.items.every((i) => i.createdBy === "")).toBe(true);
    expect(kg.notices.map((x) => x.name)).toEqual(["Current notice"]);

    const six = (await cal.guardianCalendar("TEST-G6")).items.map((i) => i.title);
    expect(six).toContain("Grade 6 quiz");
    expect(six).not.toContain("KG picnic");
    expect(await cal.guardianCalendar("NOBODY")).toEqual({ items: [], notices: [] });
  });
});
