import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { FINE_PER_DAY, lateFine } from "./spr-rules";

// Hifz/Arabic, ECA and Library on an in-memory PostgreSQL (PGlite) with every committed migration
// applied, so the unique indexes, checks, foreign keys and audit rows are the real ones.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const teacher: StaffIdentity = { employeeId: "emp-3", name: "Teacher A", role: "teacher" };
const teacherB: StaffIdentity = { employeeId: "emp-6", name: "Teacher B", role: "teacher" };
const hr: StaffIdentity = { employeeId: "emp-4", name: "HR", role: "hr_admin" };
const accounts: StaffIdentity = { employeeId: "emp-5", name: "Accounts", role: "head_accountant" };

let server: typeof import("./spr.server");
const idOf = (r: { ok: boolean; id?: string }) => {
  if (!r.ok || !r.id) throw new Error(`not saved: ${JSON.stringify(r)}`);
  return r.id;
};
const count = async (sql: string) => (await pg.query<{ n: number }>(sql)).rows[0]!.n;
const row = { daily: "", previous: "", old: "", shobina: "", note: "" };
const halaqa = {
  program: "Hifz" as const,
  number: "H1",
  room: "201",
  startDate: "2026-07-01",
  ostadId: "emp-3",
};

beforeAll(async () => {
  const files = readdirSync(DRIZZLE_DIR)
    .filter((f) => /^\d{4}_.*\.sql$/.test(f))
    .sort();
  for (const file of files) {
    const sql = readFileSync(join(DRIZZLE_DIR, file), "utf8");
    await pg.exec(sql.split("--> statement-breakpoint").join("\n"));
  }
  await pg.query(`INSERT INTO employees (employee_id, name, role, login_active) VALUES
    ('emp-3', 'Teacher A', 'teacher', true),
    ('emp-6', 'Teacher B', 'teacher', true),
    ('emp-4', 'HR', 'hr_admin', true),
    ('emp-5', 'Accounts', 'head_accountant', true)`);
  await pg.query(`INSERT INTO students (student_id, name, status, class_name, section) VALUES
    ('S-1', 'Rafi', 'Active', 'Grade 4', 'A'),
    ('S-2', 'Nila', 'Active', 'Grade 4', 'A'),
    ('S-9', 'Zara', 'Active', 'Grade 5', 'A')`);
  server = await import("./spr.server");
}, 60_000);

afterAll(async () => {
  await pg.close();
});

describe("Hifz and Arabic halaqas", () => {
  let h1: string, h2: string, arabic: string;

  it("refuses staff without module.academics and a repeated number in one program", async () => {
    expect(await server.addHalaqa(hr, halaqa)).toMatchObject({ ok: false });
    expect((await server.sprData(hr)).halaqas).toEqual([]);
    h1 = idOf(await server.addHalaqa(teacher, halaqa));
    expect(await server.addHalaqa(teacher, { ...halaqa, number: "h1" })).toMatchObject({
      message: "This halaqa number already exists",
    });
    h2 = idOf(await server.addHalaqa(teacher, { ...halaqa, number: "H2" }));
    arabic = idOf(await server.addHalaqa(teacher, { ...halaqa, program: "Arabic" }));
  });

  it("keeps a student in one halaqa per program, on the server and in the index", async () => {
    expect(await server.setHalaqaStudents(teacher, h1, ["S-1", "S-2"])).toMatchObject({ ok: true });
    expect(await server.setHalaqaStudents(teacher, h2, ["S-1"])).toMatchObject({
      message: "Some students are already in halaqa H1",
    });
    expect(await server.setHalaqaStudents(teacher, arabic, ["S-1"])).toMatchObject({ ok: true });
    expect(await server.setHalaqaStudents(teacher, h2, ["NOBODY"])).toMatchObject({
      message: "Student ID not found",
    });
    await expect(
      pg.query(`INSERT INTO spr_halaqa_members (halaqa_id, program, student_id)
        VALUES ('${h2}', 'Hifz', 'S-1')`),
    ).rejects.toThrow(/spr_halaqa_members_one_uq/);
    // Leaving frees the student for another halaqa and keeps the old row.
    await server.setHalaqaStudents(teacher, h1, ["S-1"]);
    expect(await server.setHalaqaStudents(teacher, h2, ["S-2"])).toMatchObject({ ok: true });
    expect(
      await count(`SELECT count(*)::int AS n FROM spr_halaqa_members WHERE removed_at IS NOT NULL`),
    ).toBe(1);
  });

  it("saves targets and clears an emptied one without deleting it", async () => {
    const period = "term:Mid Term";
    expect(await server.saveTargets(teacher, h1, "term:Nope", {})).toMatchObject({ ok: false });
    expect(await server.saveTargets(teacher, h1, period, { "S-9": "Juz 1" })).toMatchObject({
      message: "A student is not in this halaqa",
    });
    await server.saveTargets(teacher, h1, period, { "S-1": "  Juz 30  " });
    expect((await server.sprData(teacher)).targets).toEqual([
      { program: "Hifz", halaqaId: h1, period, studentId: "S-1", target: "Juz 30" },
    ]);
    await server.saveTargets(teacher, h1, period, { "S-1": "" });
    expect((await server.sprData(teacher)).targets).toEqual([]);
    expect(await count(`SELECT count(*)::int AS n FROM spr_targets`)).toBe(1);
    await server.saveTargets(teacher, h1, period, { "S-1": "Juz 29" });
  });

  it("refuses a future or empty day and keeps the replaced version of a day", async () => {
    const day = { halaqaId: h1, date: "2026-10-01", term: "Mid Term" };
    expect(
      await server.saveDaily(teacher, {
        ...day,
        date: "2999-01-01",
        rows: { "S-1": { ...row, daily: "Ayah 1" } },
      }),
    ).toMatchObject({ message: "Can’t record progress for a future date" });
    expect(await server.saveDaily(teacher, { ...day, rows: { "S-1": row } })).toMatchObject({
      message: "Fill progress for at least one student",
    });
    await server.saveDaily(teacher, { ...day, rows: { "S-1": { ...row, daily: "Ayah 1-5" } } });
    await server.saveDaily(teacher, { ...day, rows: { "S-1": { ...row, daily: "Ayah 6-9" } } });
    const logs = (await server.sprData(teacher)).daily;
    expect(logs).toHaveLength(1);
    expect(logs[0]!.rows["S-1"]!.daily).toBe("Ayah 6-9");
    expect(await count(`SELECT count(*)::int AS n FROM spr_daily_logs`)).toBe(2);
    expect(await server.removeHalaqa(teacher, h1)).toMatchObject({
      message: "This halaqa has students or daily records — cannot delete",
    });
    const empty = idOf(await server.addHalaqa(teacher, { ...halaqa, number: "H3" }));
    expect(await server.removeHalaqa(teacher, empty)).toMatchObject({ ok: true });
    expect(await count(`SELECT count(*)::int AS n FROM spr_halaqas`)).toBe(4);
  });

  it("gives a guardian and the record only the one student's rows", async () => {
    await server.saveDaily(teacher, {
      halaqaId: h1,
      date: "2026-10-02",
      term: "Mid Term",
      rows: { "S-1": { ...row, old: "Juz 30" } },
    });
    const own = await server.guardianSpr("S-2");
    expect(own.halaqas.map((h) => [h.number, h.students])).toEqual([["H2", ["S-2"]]]);
    expect(own.daily).toEqual([]);
    expect(own.targets).toEqual([]);
    const mine = await server.guardianSpr("S-1");
    expect(mine.daily).toHaveLength(2);
    expect(Object.keys(mine.daily[0]!.rows)).toEqual(["S-1"]);
    expect(await server.studentSpr(hr, "S-1")).toBeNull();
  });
});

describe("ECA clubs", () => {
  it("keeps one membership per club, student and session", async () => {
    const club = idOf(await server.addClub(teacher, "Quran Club"));
    expect(await server.addClub(teacher, "quran club")).toMatchObject({
      message: "This club already exists",
    });
    expect(await server.enrollMembers(teacher, club, ["S-1", "S-2"], "2026-2027")).toMatchObject({
      added: 2,
    });
    expect(await server.enrollMembers(teacher, club, ["S-1"], "2026-2027")).toMatchObject({
      added: 0,
    });
    await server.enrollMembers(teacher, club, ["S-1"], "2027-2028");
    await server.setMemberActive(teacher, {
      clubId: club,
      studentId: "S-1",
      session: "2026-2027",
      active: false,
    });
    const mine = await server.guardianSpr("S-1");
    expect(mine.members).toMatchObject([{ studentId: "S-1", session: "2026-2027", active: false }]);
    expect(mine.clubs.map((c) => c.name)).toEqual(["Quran Club"]);
    expect(await server.addClub(accounts, "Chess")).toMatchObject({ ok: false });
  });
});

describe("Library", () => {
  let item: string;
  const loan = {
    kind: "Student" as const,
    personId: "s-1",
    issueDate: "2026-10-01",
    dueDate: "2026-10-08",
  };
  const stock = () => count(`SELECT qty AS n FROM library_items WHERE id = '${item}'`);

  it("adds approved Store receipts to one item and never approves its own entry", async () => {
    await pg.query(`INSERT INTO library_receipts
      (id, item_name, category, campus, qty, price, receipt_date, created_by) VALUES
      ('RC-1', 'Qaida Book', 'Books', 'Campus-1', 3, 120.50, '2026-10-01', NULL),
      ('RC-2', 'qaida book', 'Books', 'Campus-1', 2, 999, '2026-10-02', 'emp-3')`);
    item = idOf(await server.approveReceipt(teacher, "RC-1"));
    expect(await server.approveReceipt(teacher, "RC-1")).toMatchObject({
      message: "This receipt is already approved",
    });
    expect(await server.approveReceipt(teacher, "RC-2")).toMatchObject({
      message: "You cannot approve your own entry",
    });
    expect(idOf(await server.approveReceipt(teacherB, "RC-2"))).toBe(item);
    expect((await server.sprData(teacher)).items).toMatchObject([{ qty: 5, price: 120.5 }]);
  });

  it("never lends or sells more than is free, and records a repeated click once", async () => {
    const first = { ...loan, itemId: item, qty: 3, idempotencyKey: "issue-key-1" };
    expect(await server.issueItem(teacher, { ...first, qty: 0 })).toMatchObject({
      message: "Quantity must be at least 1",
    });
    expect(await server.issueItem(teacher, { ...first, dueDate: "2026-09-30" })).toMatchObject({
      message: "Return date can’t be before issue date",
    });
    const id = idOf(await server.issueItem(teacher, first));
    expect(await server.issueItem(teacher, first)).toMatchObject({ id, replayed: true });
    expect(
      await server.issueItem(teacher, { ...first, idempotencyKey: "issue-key-2" }),
    ).toMatchObject({ message: "Only 2 available to lend" });
    const sale = { itemId: item, buyerId: "S-2", qty: 3, idempotencyKey: "sale-key-1" };
    expect(await server.sellItem(teacher, sale)).toMatchObject({ message: "Only 2 in stock" });
    expect(await server.sellItem(teacher, { ...sale, qty: 2 })).toMatchObject({ ok: true });
    expect(await server.sellItem(teacher, { ...sale, qty: 2 })).toMatchObject({ replayed: true });
    expect(await stock()).toBe(3);
    expect((await server.sprData(teacher)).sales).toMatchObject([{ amount: 241, qty: 2 }]);
    await expect(
      pg.query(`UPDATE library_items SET qty = -1 WHERE id = '${item}'`),
    ).rejects.toThrow(/library_items_qty_ck/);
  });

  it("protects an item with loans or history", async () => {
    const edit = { title: "Qaida Book", category: "Books", price: 100, qty: 2, seenQty: 3 };
    expect(await server.editItem(teacher, item, edit)).toMatchObject({
      message: "Quantity cannot be less than copies on loan (3)",
    });
    expect(await server.editItem(teacher, item, { ...edit, price: -1 })).toMatchObject({
      message: "Price cannot be negative",
    });
    expect(await server.removeItem(teacher, item)).toMatchObject({
      message: "This item has issue or sale history and cannot be deleted",
    });
    expect(await server.removeItem(teacher, "nope")).toMatchObject({ message: "Item not found" });
  });

  it("refuses renaming an item onto another active title", async () => {
    const added = await server.addItem(teacher, {
      title: "Second Reader",
      category: "Books",
      price: 50,
      qty: 1,
      idempotencyKey: "add-second-reader",
    });
    const id = idOf(added);
    const edit = { title: "  qaida book ", category: "Books", price: 50, qty: 1, seenQty: 1 };
    expect(await server.editItem(teacher, id, edit)).toMatchObject({
      message: `This title is already in the library (${item})`,
    });
    // Keeping its own title is not a duplicate.
    expect(await server.editItem(teacher, id, { ...edit, title: "SECOND READER" })).toMatchObject({
      ok: true,
    });
    expect(await server.removeItem(teacher, id)).toMatchObject({ ok: true });
  });

  it("refuses an edit made from an older stock figure", async () => {
    // Opened at 5 copies, before the sale of 2: saving it would put the sold copies back.
    const stale = { title: "Qaida Book", category: "Books", price: 130, qty: 5, seenQty: 5 };
    expect(await server.editItem(teacher, item, stale)).toMatchObject({
      message: "The stock changed while you were editing. Close this and open the item again.",
    });
    expect(await stock()).toBe(3);
    expect(await server.editItem(teacher, item, { ...stale, qty: 4, seenQty: 3 })).toMatchObject({
      ok: true,
    });
    expect(await stock()).toBe(4);
  });

  it("works out ৳10 per late day and stores it beside the fine charged", async () => {
    expect(FINE_PER_DAY).toBe(10);
    expect(lateFine("2026-10-08", "2026-10-08")).toBe(0);
    expect(lateFine("2026-10-08", "2026-10-01")).toBe(0);
    expect(lateFine("2026-10-08", "2026-10-13")).toBe(50);
    const id = (await server.sprData(teacher)).issues[0]!.id;
    const back = { id, returnedOn: "2026-10-13", fine: 20 };
    expect(await server.returnIssue(teacher, { ...back, returnedOn: "2026-09-01" })).toMatchObject({
      message: "Return date can’t be before issue date",
    });
    expect(await server.returnIssue(teacher, { ...back, fine: -1 })).toMatchObject({ ok: false });
    expect(await server.returnIssue(teacher, back)).toMatchObject({ ok: true });
    expect(await server.returnIssue(teacher, back)).toMatchObject({ message: "Already returned" });
    const saved = await pg.query(`SELECT fine, rule_fine FROM library_issues WHERE id = '${id}'`);
    expect(saved.rows[0]).toEqual({ fine: "20.00", rule_fine: "50.00" });
  });

  it("shows money on the record only with module.students", async () => {
    const forTeacher = await server.studentSpr(teacher, "S-1");
    expect(forTeacher!.issues).toMatchObject([{ personId: "S-1", fine: 0 }]);
    const admin: StaffIdentity = { employeeId: "emp-1", name: "Admin", role: "super_admin" };
    expect((await server.studentSpr(admin, "S-1"))!.issues).toMatchObject([{ fine: 20 }]);
    expect((await server.studentSpr(admin, "S-2"))!.sales).toMatchObject([{ amount: 241 }]);
    expect((await server.studentSpr(admin, "S-9"))!.issues).toEqual([]);
  });
});

describe("Add Book and the late fine rate", () => {
  const book = { title: "Seerah Stories", category: "Islamic", price: 250, qty: 3 };
  const chairman: StaffIdentity = { employeeId: "emp-1", name: "Chairman", role: "super_admin" };

  it("adds a title once, also when the same submit is retried", async () => {
    expect(await server.addItem(hr, { ...book, idempotencyKey: "book-key-0001" })).toMatchObject({
      ok: false,
    });
    expect(
      await server.addItem(teacher, { ...book, title: "  ", idempotencyKey: "book-key-0002" }),
    ).toMatchObject({ message: "Title is required (max 120 characters)" });
    const id = idOf(await server.addItem(teacher, { ...book, idempotencyKey: "book-key-0003" }));
    expect(await server.addItem(teacher, { ...book, idempotencyKey: "book-key-0003" })).toEqual({
      ok: true,
      id,
      replayed: true,
    });
    expect(
      await server.addItem(teacher, {
        ...book,
        title: "seerah stories ",
        idempotencyKey: "book-key-0004",
      }),
    ).toMatchObject({ message: `This title is already in the library (${id})` });
    expect((await server.sprData(teacher)).items.find((i) => i.id === id)).toEqual({
      id,
      ...book,
    });
    expect(
      await count(
        `SELECT count(*)::int AS n FROM audit_log WHERE action = 'library.item_added' AND entity_id = '${id}'`,
      ),
    ).toBe(1);
  });

  it("charges ৳10 a day until the Super Admin sets another rate", async () => {
    await pg.query(
      `INSERT INTO employees (employee_id, name, role, login_active) VALUES ('emp-1', 'Chairman', 'super_admin', true)`,
    );
    expect((await server.sprData(teacher)).finePerDay).toBe(10);
    for (const who of [teacher, accounts, hr])
      expect(await server.setFinePerDay(who, 5)).toMatchObject({
        message: "Only the Super Admin can change the late fine",
      });
    expect(await server.setFinePerDay(chairman, -1)).toMatchObject({ ok: false });
    expect(await server.setFinePerDay(chairman, 2.5)).toMatchObject({ ok: false });
    expect(await server.setFinePerDay(chairman, 25)).toEqual({ ok: true });
    expect((await server.sprData(teacher)).finePerDay).toBe(25);
    expect(lateFine("2026-10-08", "2026-10-11", 25)).toBe(75);

    const id = idOf(
      await server.addItem(teacher, {
        ...book,
        title: "Nahw Primer",
        idempotencyKey: "book-key-0005",
      }),
    );
    const issue = idOf(
      await server.issueItem(teacher, {
        kind: "Student",
        personId: "S-1",
        itemId: id,
        qty: 1,
        issueDate: "2026-10-01",
        dueDate: "2026-10-08",
        idempotencyKey: "fine-issue-001",
      }),
    );
    expect(
      await server.returnIssue(teacher, { id: issue, returnedOn: "2026-10-11", fine: 75 }),
    ).toMatchObject({ ok: true });
    expect(
      await count(`SELECT rule_fine::int AS n FROM library_issues WHERE id = '${issue}'`),
    ).toBe(75);
  });
});
