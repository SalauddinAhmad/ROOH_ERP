// Server-only: Hifz/Arabic halaqas, targets and daily progress, ECA clubs and the Library. Every call
// needs module.academics (the student record read also serves module.students). Writes run in one
// transaction with an audit row and lock what they change, so two saves cannot put a student in two
// halaqas of one program or lend or sell the same last copy. Nothing is erased: rows are archived,
// marked removed or replaced by a newer version. Guardian reads take a Student ID only after the
// caller has verified the guardian session.
import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  auditLog,
  ecaClubs,
  ecaMembers,
  employees,
  libraryIssues,
  libraryItems,
  libraryReceipts,
  librarySales,
  librarySettings,
  sprDailyLogs,
  sprHalaqaMembers,
  sprHalaqas,
  sprTargets,
  students,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf, type Permission } from "./hr-store";
import { TERMS } from "./academic-rules";
import { today } from "./dates";
import { CURRENT_SESSION, SESSIONS } from "./student-store";
import {
  EMPTY_SPR,
  FINE_PER_DAY,
  MAX_FINE,
  MAX_FINE_PER_DAY,
  MAX_ISSUE_QTY,
  MAX_SALE_QTY,
  PROGRAMS,
  isDay,
  itemProblem,
  lateFine,
  outOnLoan,
  quantityProblem,
  type BorrowerKind,
  type DailyRow,
  type Issue,
  type Program,
  type SprData,
} from "./spr-rules";

export type SprResult =
  { ok: true; id?: string; replayed?: boolean; added?: number } | { ok: false; message: string };
const deny = (message: string) => ({ ok: false as const, message });
const done = (id?: string) => (id ? { ok: true as const, id } : { ok: true as const });

type Db = ReturnType<typeof getDb>["db"];
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Conn = Db | Tx;

const has = (a: StaffIdentity, perm: Permission) => serverPermsOf(a.role).includes(perm);
const NO_ACCESS = "You do not have access to academics.";
const newId = (p: string) => `${p}-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
const sameText = (column: Parameters<typeof eq>[0], value: string) =>
  sql`lower(${column}) = lower(${value.trim()})`;

/** Held until the transaction ends, so two saves that depend on each other run one after the other. */
const lock = (tx: Tx, name: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext(${name}))`);

async function audit(
  tx: Tx,
  actor: StaffIdentity,
  action: string,
  entity: string,
  entityId: string,
  details: Record<string, unknown> = {},
) {
  await tx
    .insert(auditLog)
    .values({ actorId: actor.employeeId, action, entity, entityId, details });
}

/** Runs a write for a caller with module.academics, in one transaction. */
async function write(actor: StaffIdentity, run: (tx: Tx) => Promise<SprResult>) {
  if (!has(actor, "module.academics")) return deny(NO_ACCESS);
  const { db } = getDb();
  return db.transaction(run);
}

async function allStudentsExist(tx: Tx, ids: string[]) {
  if (!ids.length) return true;
  const rows = await tx
    .select({ id: students.studentId })
    .from(students)
    .where(inArray(students.studentId, ids));
  return rows.length === new Set(ids).size;
}

// ---------- Halaqas ----------

export async function addHalaqa(
  actor: StaffIdentity,
  d: { program: Program; number: string; room: string; startDate: string; ostadId: string },
): Promise<SprResult> {
  const number = d.number.trim(),
    room = d.room.trim();
  if (!PROGRAMS.includes(d.program)) return deny("Unknown program");
  if (!number || number.length > 20) return deny("Halaqa number is required (max 20 characters)");
  if (!room || room.length > 20) return deny("Room is required (max 20 characters)");
  if (!isDay(d.startDate)) return deny("Enter a valid start date");
  return write(actor, async (tx) => {
    const [ostad] = await tx
      .select({ id: employees.employeeId })
      .from(employees)
      .where(eq(employees.employeeId, d.ostadId))
      .limit(1);
    if (!ostad) return deny("Ostad not found");
    const id = newId("HQ");
    const added = await tx
      .insert(sprHalaqas)
      .values({
        id,
        program: d.program,
        number,
        room,
        startDate: d.startDate,
        ostadId: ostad.id,
      })
      .onConflictDoNothing()
      .returning({ id: sprHalaqas.id });
    if (!added.length) return deny("This halaqa number already exists");
    await audit(tx, actor, "halaqa.added", "spr_halaqas", id, { program: d.program, number });
    return done(id);
  });
}

async function lockHalaqa(tx: Tx, id: string) {
  const [row] = await tx
    .select()
    .from(sprHalaqas)
    .where(and(eq(sprHalaqas.id, id), isNull(sprHalaqas.archivedAt)))
    .for("update")
    .limit(1);
  return row ?? null;
}

const activeMembers = async (tx: Tx, halaqaId: string) =>
  (
    await tx
      .select({ id: sprHalaqaMembers.studentId })
      .from(sprHalaqaMembers)
      .where(and(eq(sprHalaqaMembers.halaqaId, halaqaId), isNull(sprHalaqaMembers.removedAt)))
  ).map((r) => r.id);

/** A halaqa with students, targets or daily logs is kept for history. */
export async function removeHalaqa(actor: StaffIdentity, id: string): Promise<SprResult> {
  return write(actor, async (tx) => {
    const halaqa = await lockHalaqa(tx, id);
    if (!halaqa) return deny("Halaqa not found");
    const [target] = await tx
      .select({ id: sprTargets.studentId })
      .from(sprTargets)
      .where(and(eq(sprTargets.halaqaId, id), ne(sprTargets.target, "")))
      .limit(1);
    const [log] = await tx
      .select({ id: sprDailyLogs.id })
      .from(sprDailyLogs)
      .where(eq(sprDailyLogs.halaqaId, id))
      .limit(1);
    if ((await activeMembers(tx, id)).length || target || log)
      return deny("This halaqa has students or daily records — cannot delete");
    await tx
      .update(sprHalaqas)
      .set({ archivedAt: new Date(), updatedAt: new Date() })
      .where(eq(sprHalaqas.id, id));
    await audit(tx, actor, "halaqa.removed", "spr_halaqas", id, { number: halaqa.number });
    return done(id);
  });
}

/** Replaces the halaqa's student list. A student can be in only one halaqa per program. */
export async function setHalaqaStudents(
  actor: StaffIdentity,
  halaqaId: string,
  studentIds: string[],
): Promise<SprResult> {
  const ids = [...new Set(studentIds)];
  return write(actor, async (tx) => {
    const [found] = await tx
      .select({ program: sprHalaqas.program })
      .from(sprHalaqas)
      .where(eq(sprHalaqas.id, halaqaId))
      .limit(1);
    if (!found) return deny("Halaqa not found");
    await lock(tx, `spr_halaqa_members:${found.program}`);
    const halaqa = await lockHalaqa(tx, halaqaId);
    if (!halaqa) return deny("Halaqa not found");
    if (!(await allStudentsExist(tx, ids))) return deny("Student ID not found");
    if (ids.length) {
      const [clash] = await tx
        .select({ number: sprHalaqas.number })
        .from(sprHalaqaMembers)
        .innerJoin(sprHalaqas, eq(sprHalaqas.id, sprHalaqaMembers.halaqaId))
        .where(
          and(
            eq(sprHalaqaMembers.program, halaqa.program),
            ne(sprHalaqaMembers.halaqaId, halaqaId),
            isNull(sprHalaqaMembers.removedAt),
            inArray(sprHalaqaMembers.studentId, ids),
          ),
        )
        .limit(1);
      if (clash) return deny(`Some students are already in halaqa ${clash.number}`);
    }
    const before = await activeMembers(tx, halaqaId);
    const leaving = before.filter((x) => !ids.includes(x));
    if (leaving.length)
      await tx
        .update(sprHalaqaMembers)
        .set({ removedAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(sprHalaqaMembers.halaqaId, halaqaId),
            inArray(sprHalaqaMembers.studentId, leaving),
          ),
        );
    for (const studentId of ids.filter((x) => !before.includes(x)))
      await tx
        .insert(sprHalaqaMembers)
        .values({ halaqaId, program: halaqa.program, studentId })
        .onConflictDoUpdate({
          target: [sprHalaqaMembers.halaqaId, sprHalaqaMembers.studentId],
          set: { removedAt: null, updatedAt: new Date() },
        });
    await audit(tx, actor, "halaqa.students", "spr_halaqas", halaqaId, { before, after: ids });
    return done(halaqaId);
  });
}

const isPeriod = (period: string) =>
  TERMS.some((t) => period === `term:${t}`) || /^month:\d{4}-(0[1-9]|1[0-2])$/.test(period);

/** Replaces the targets of one halaqa and period; an empty box clears that student's target. */
export async function saveTargets(
  actor: StaffIdentity,
  halaqaId: string,
  period: string,
  map: Record<string, string>,
): Promise<SprResult> {
  if (!isPeriod(period)) return deny("Choose a valid term or month");
  return write(actor, async (tx) => {
    if (!(await lockHalaqa(tx, halaqaId))) return deny("Halaqa not found");
    const before = await tx
      .select({ studentId: sprTargets.studentId, target: sprTargets.target })
      .from(sprTargets)
      .where(and(eq(sprTargets.halaqaId, halaqaId), eq(sprTargets.period, period)));
    const known = new Set([
      ...(await activeMembers(tx, halaqaId)),
      ...before.map((t) => t.studentId),
    ]);
    const next = new Map(
      Object.entries(map).map(([id, v]) => [id, v.trim().slice(0, 200)] as const),
    );
    if ([...next].some(([id, v]) => v && !known.has(id)))
      return deny("A student is not in this halaqa");
    for (const old of before) if (!next.has(old.studentId)) next.set(old.studentId, "");
    for (const [studentId, target] of next) {
      if (!known.has(studentId)) continue;
      await tx
        .insert(sprTargets)
        .values({ halaqaId, period, studentId, target })
        .onConflictDoUpdate({
          target: [sprTargets.halaqaId, sprTargets.period, sprTargets.studentId],
          set: { target, updatedAt: new Date() },
        });
    }
    await audit(tx, actor, "halaqa.targets", "spr_halaqas", halaqaId, { period, before });
    return done(halaqaId);
  });
}

const cleanRow = (r: DailyRow): DailyRow => ({
  daily: r.daily.slice(0, 120),
  previous: r.previous.slice(0, 120),
  old: r.old.slice(0, 120),
  shobina: r.shobina.slice(0, 120),
  note: r.note.slice(0, 120),
});

/** One day of one halaqa. A re-submitted day keeps the earlier version in the archive. */
export async function saveDaily(
  actor: StaffIdentity,
  d: { halaqaId: string; date: string; term: string; rows: Record<string, DailyRow> },
): Promise<SprResult> {
  if (!isDay(d.date)) return deny("Enter a valid date");
  if (d.date > today()) return deny("Can’t record progress for a future date");
  if (!TERMS.some((t) => t === d.term)) return deny("Choose a valid term");
  const rows = Object.fromEntries(
    Object.entries(d.rows)
      .filter(([, r]) => Object.values(r).some((x) => x.trim()))
      .map(([id, r]) => [id, cleanRow(r)]),
  );
  if (!Object.keys(rows).length) return deny("Fill progress for at least one student");
  return write(actor, async (tx) => {
    if (!(await lockHalaqa(tx, d.halaqaId))) return deny("Halaqa not found");
    const current = and(
      eq(sprDailyLogs.halaqaId, d.halaqaId),
      eq(sprDailyLogs.date, d.date),
      isNull(sprDailyLogs.archivedAt),
    );
    const [old] = await tx.select({ rows: sprDailyLogs.rows }).from(sprDailyLogs).where(current);
    const known = new Set([
      ...(await activeMembers(tx, d.halaqaId)),
      ...Object.keys((old?.rows ?? {}) as Record<string, DailyRow>),
    ]);
    if (Object.keys(rows).some((id) => !known.has(id)))
      return deny("A student is not in this halaqa");
    if (old)
      await tx
        .update(sprDailyLogs)
        .set({ archivedAt: new Date(), updatedAt: new Date() })
        .where(current);
    const id = newId("DL");
    await tx.insert(sprDailyLogs).values({
      id,
      halaqaId: d.halaqaId,
      date: d.date,
      term: d.term,
      rows,
      savedBy: actor.employeeId,
    });
    await audit(tx, actor, "halaqa.daily", "spr_daily_logs", id, {
      halaqaId: d.halaqaId,
      date: d.date,
      students: Object.keys(rows).length,
    });
    return done(id);
  });
}

// ---------- ECA clubs ----------

export async function addClub(actor: StaffIdentity, name: string): Promise<SprResult> {
  const clean = name.trim();
  if (!clean || clean.length > 60) return deny("Club name is required (max 60 characters)");
  return write(actor, async (tx) => {
    const id = newId("CL");
    const added = await tx
      .insert(ecaClubs)
      .values({ id, name: clean })
      .onConflictDoNothing()
      .returning({ id: ecaClubs.id });
    if (!added.length) return deny("This club already exists");
    await audit(tx, actor, "club.added", "eca_clubs", id, { name: clean });
    return done(id);
  });
}

/** Enrols students for a session. Existing memberships are left as they are. */
export async function enrollMembers(
  actor: StaffIdentity,
  clubId: string,
  studentIds: string[],
  session: string,
): Promise<SprResult> {
  if (!SESSIONS.some((s) => s === session)) return deny("Choose a valid session");
  const ids = [...new Set(studentIds)];
  if (!ids.length) return deny("Pick students");
  return write(actor, async (tx) => {
    const [club] = await tx.select().from(ecaClubs).where(eq(ecaClubs.id, clubId)).for("update");
    if (!club) return deny("Choose a club");
    if (!(await allStudentsExist(tx, ids))) return deny("Student ID not found");
    const added = await tx
      .insert(ecaMembers)
      .values(ids.map((studentId) => ({ clubId, studentId, session, since: today() })))
      .onConflictDoNothing()
      .returning({ studentId: ecaMembers.studentId });
    if (added.length)
      await audit(tx, actor, "club.enrolled", "eca_clubs", clubId, {
        session,
        students: added.map((a) => a.studentId),
      });
    return { ok: true, added: added.length };
  });
}

export async function setMemberActive(
  actor: StaffIdentity,
  d: { clubId: string; studentId: string; session: string; active: boolean },
): Promise<SprResult> {
  return write(actor, async (tx) => {
    const changed = await tx
      .update(ecaMembers)
      .set({ active: d.active, updatedAt: new Date() })
      .where(
        and(
          eq(ecaMembers.clubId, d.clubId),
          eq(ecaMembers.studentId, d.studentId),
          eq(ecaMembers.session, d.session),
        ),
      )
      .returning({ id: ecaMembers.studentId });
    if (!changed.length) return deny("Membership not found");
    await audit(tx, actor, d.active ? "club.rejoined" : "club.left", "eca_clubs", d.clubId, {
      studentId: d.studentId,
      session: d.session,
    });
    return done();
  });
}

// ---------- Library ----------

/** Adds an approved Store receipt to library stock, on the item of the same title if there is one. */
export async function approveReceipt(actor: StaffIdentity, id: string): Promise<SprResult> {
  return write(actor, async (tx) => {
    await lock(tx, "library_catalogue");
    const [receipt] = await tx
      .select()
      .from(libraryReceipts)
      .where(eq(libraryReceipts.id, id))
      .for("update");
    if (!receipt) return deny("Receipt not found");
    if (receipt.status !== "Pending") return deny("This receipt is already approved");
    if (receipt.createdBy === actor.employeeId) return deny("You cannot approve your own entry");
    const [hit] = await tx
      .select({ id: libraryItems.id })
      .from(libraryItems)
      .where(and(sameText(libraryItems.title, receipt.itemName), isNull(libraryItems.archivedAt)))
      .orderBy(asc(libraryItems.createdAt), asc(libraryItems.id))
      .limit(1)
      .for("update");
    const itemId = hit?.id ?? newId("LI");
    if (hit)
      await tx
        .update(libraryItems)
        .set({ qty: sql`${libraryItems.qty} + ${receipt.qty}`, updatedAt: new Date() })
        .where(eq(libraryItems.id, itemId));
    else
      await tx.insert(libraryItems).values({
        id: itemId,
        title: receipt.itemName,
        category: receipt.category,
        qty: receipt.qty,
        price: receipt.price,
      });
    await tx
      .update(libraryReceipts)
      .set({
        status: "Approved",
        itemId,
        approvedBy: actor.employeeId,
        approvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(libraryReceipts.id, id));
    await audit(tx, actor, "library.receipt_approved", "library_receipts", id, {
      itemId,
      qty: receipt.qty,
    });
    return done(itemId);
  });
}

/**
 * Adds a book typed in on the Library Items page. One active item per title: the catalogue lock is
 * taken before the title is checked, the same lock an approved Store receipt uses.
 */
export async function addItem(
  actor: StaffIdentity,
  d: { title: string; category: string; price: number; qty: number; idempotencyKey: string },
): Promise<SprResult> {
  const problem = itemProblem(d, 0);
  if (problem) return deny(problem);
  return write(actor, async (tx) => {
    await lock(tx, "library_catalogue");
    const [before] = await tx
      .select({ id: libraryItems.id })
      .from(libraryItems)
      .where(eq(libraryItems.idempotencyKey, d.idempotencyKey));
    if (before) return { ok: true as const, id: before.id, replayed: true };
    const [same] = await tx
      .select({ id: libraryItems.id })
      .from(libraryItems)
      .where(and(sameText(libraryItems.title, d.title), isNull(libraryItems.archivedAt)))
      .limit(1);
    if (same) return deny(`This title is already in the library (${same.id})`);
    const id = newId("LI");
    const item = {
      title: d.title.trim(),
      category: d.category.trim(),
      price: d.price.toFixed(2),
      qty: d.qty,
    };
    await tx.insert(libraryItems).values({ id, ...item, idempotencyKey: d.idempotencyKey });
    await audit(tx, actor, "library.item_added", "library_items", id, item);
    return done(id);
  });
}

async function finePerDay(db: Conn): Promise<number> {
  const [row] = await db
    .select({ rate: librarySettings.finePerDay })
    .from(librarySettings)
    .where(eq(librarySettings.id, 1));
  return row?.rate ?? FINE_PER_DAY;
}

/** Changes the library late fine. Super Admin only. */
export async function setFinePerDay(actor: StaffIdentity, rate: number): Promise<SprResult> {
  if (actor.role !== "super_admin") return deny("Only the Super Admin can change the late fine");
  if (!Number.isInteger(rate) || rate < 0 || rate > MAX_FINE_PER_DAY)
    return deny(`Late fine must be a whole number from 0 to ${MAX_FINE_PER_DAY}`);
  return write(actor, async (tx) => {
    await lock(tx, "library_settings");
    const before = await finePerDay(tx);
    await tx
      .insert(librarySettings)
      .values({ id: 1, finePerDay: rate, updatedBy: actor.employeeId })
      .onConflictDoUpdate({
        target: librarySettings.id,
        set: { finePerDay: rate, updatedBy: actor.employeeId, updatedAt: new Date() },
      });
    await audit(tx, actor, "library.fine_rate_set", "library_settings", "1", {
      before,
      after: rate,
    });
    return done();
  });
}

/** Every change of an item's stock, loans or sales goes through this row lock. */
async function lockItem(tx: Tx, id: string) {
  const [row] = await tx
    .select()
    .from(libraryItems)
    .where(and(eq(libraryItems.id, id), isNull(libraryItems.archivedAt)))
    .for("update");
  return row ?? null;
}

async function onLoan(tx: Tx, itemId: string): Promise<number> {
  const open = await tx
    .select({ qty: libraryIssues.qty })
    .from(libraryIssues)
    .where(and(eq(libraryIssues.itemId, itemId), isNull(libraryIssues.returnedOn)));
  return outOnLoan(itemId, { issues: open.map((i) => ({ itemId, qty: i.qty, returnedOn: "" })) });
}

/**
 * `seenQty` is the total the edit form was opened with. The form sends the total back, so without
 * this a save made after a sale or a receipt would put the sold copies back, or drop the new ones.
 */
export async function editItem(
  actor: StaffIdentity,
  id: string,
  d: { title: string; category: string; price: number; qty: number; seenQty: number },
): Promise<SprResult> {
  return write(actor, async (tx) => {
    // The same lock addItem takes, before the row lock: one active item per title.
    await lock(tx, "library_catalogue");
    const item = await lockItem(tx, id);
    if (!item) return deny("Item not found");
    if (item.qty !== d.seenQty)
      return deny("The stock changed while you were editing. Close this and open the item again.");
    const problem = itemProblem(d, await onLoan(tx, id));
    if (problem) return deny(problem);
    const [same] = await tx
      .select({ id: libraryItems.id })
      .from(libraryItems)
      .where(
        and(
          sameText(libraryItems.title, d.title),
          isNull(libraryItems.archivedAt),
          ne(libraryItems.id, id),
        ),
      )
      .limit(1);
    if (same) return deny(`This title is already in the library (${same.id})`);
    const next = {
      title: d.title.trim(),
      category: d.category.trim(),
      price: d.price.toFixed(2),
      qty: d.qty,
    };
    await tx
      .update(libraryItems)
      .set({ ...next, updatedAt: new Date() })
      .where(eq(libraryItems.id, id));
    await audit(tx, actor, "library.item_edited", "library_items", id, {
      before: { title: item.title, category: item.category, price: item.price, qty: item.qty },
      after: next,
    });
    return done(id);
  });
}

/** Only an item with no issue or sale history can be archived, so past records stay intact. */
export async function removeItem(actor: StaffIdentity, id: string): Promise<SprResult> {
  return write(actor, async (tx) => {
    const item = await lockItem(tx, id);
    if (!item) return deny("Item not found");
    const [issue] = await tx
      .select({ id: libraryIssues.id })
      .from(libraryIssues)
      .where(eq(libraryIssues.itemId, id))
      .limit(1);
    const [sale] = await tx
      .select({ id: librarySales.id })
      .from(librarySales)
      .where(eq(librarySales.itemId, id))
      .limit(1);
    if (issue || sale) return deny("This item has issue or sale history and cannot be deleted");
    await tx
      .update(libraryItems)
      .set({ archivedAt: new Date(), updatedAt: new Date() })
      .where(eq(libraryItems.id, id));
    await audit(tx, actor, "library.item_removed", "library_items", id, { title: item.title });
    return done(id);
  });
}

/** Student ID or Employee ID, case-insensitive, returned as issued. */
async function borrowerId(tx: Tx, kind: BorrowerKind, id: string): Promise<string | null> {
  const [row] =
    kind === "Student"
      ? await tx
          .select({ id: students.studentId })
          .from(students)
          .where(sameText(students.studentId, id))
          .limit(1)
      : await tx
          .select({ id: employees.employeeId })
          .from(employees)
          .where(sameText(employees.employeeId, id))
          .limit(1);
  return row?.id ?? null;
}

export async function sellItem(
  actor: StaffIdentity,
  d: { itemId: string; buyerId: string; qty: number; idempotencyKey: string },
): Promise<SprResult> {
  const bad = quantityProblem(d.qty, MAX_SALE_QTY);
  if (bad) return deny(bad);
  return write(actor, async (tx) => {
    await lock(tx, `library_sale:${d.idempotencyKey}`);
    const [before] = await tx
      .select({ id: librarySales.id })
      .from(librarySales)
      .where(eq(librarySales.idempotencyKey, d.idempotencyKey));
    if (before) return { ok: true, id: before.id, replayed: true };
    const item = await lockItem(tx, d.itemId);
    if (!item) return deny("Item not found");
    const buyer = await borrowerId(tx, "Student", d.buyerId);
    if (!buyer) return deny("Student ID not found");
    const free = item.qty - (await onLoan(tx, item.id));
    if (d.qty > free) return deny(`Only ${free} in stock`);
    await tx
      .update(libraryItems)
      .set({ qty: item.qty - d.qty, updatedAt: new Date() })
      .where(eq(libraryItems.id, item.id));
    const id = newId("SL");
    // Whole poisha, so the amount never carries a floating-point tail.
    const amount = ((Math.round(Number(item.price) * 100) * d.qty) / 100).toFixed(2);
    await tx.insert(librarySales).values({
      id,
      itemId: item.id,
      buyerId: buyer,
      qty: d.qty,
      amount,
      date: today(),
      soldBy: actor.employeeId,
      idempotencyKey: d.idempotencyKey,
    });
    await audit(tx, actor, "library.sold", "library_sales", id, {
      itemId: item.id,
      buyerId: buyer,
      qty: d.qty,
      amount,
    });
    return done(id);
  });
}

export async function issueItem(
  actor: StaffIdentity,
  d: {
    kind: BorrowerKind;
    personId: string;
    itemId: string;
    qty: number;
    issueDate: string;
    dueDate: string;
    idempotencyKey: string;
  },
): Promise<SprResult> {
  const bad = quantityProblem(d.qty, MAX_ISSUE_QTY);
  if (bad) return deny(bad);
  if (!isDay(d.issueDate) || !isDay(d.dueDate)) return deny("Enter a valid date");
  if (d.dueDate < d.issueDate) return deny("Return date can’t be before issue date");
  return write(actor, async (tx) => {
    await lock(tx, `library_issue:${d.idempotencyKey}`);
    const [before] = await tx
      .select({ id: libraryIssues.id })
      .from(libraryIssues)
      .where(eq(libraryIssues.idempotencyKey, d.idempotencyKey));
    if (before) return { ok: true, id: before.id, replayed: true };
    const item = await lockItem(tx, d.itemId);
    if (!item) return deny("Item ID not found");
    const person = await borrowerId(tx, d.kind, d.personId);
    if (!person) return deny(`${d.kind} ID not found`);
    const free = item.qty - (await onLoan(tx, item.id));
    if (d.qty > free) return deny(`Only ${free} available to lend`);
    const id = newId("IS");
    await tx.insert(libraryIssues).values({
      id,
      kind: d.kind,
      personId: person,
      itemId: item.id,
      qty: d.qty,
      issueDate: d.issueDate,
      dueDate: d.dueDate,
      issuedBy: actor.employeeId,
      idempotencyKey: d.idempotencyKey,
    });
    await audit(tx, actor, "library.issued", "library_issues", id, {
      itemId: item.id,
      personId: person,
      qty: d.qty,
    });
    return done(id);
  });
}

/**
 * Takes a loan back. The late-fine rule is worked out here and stored beside what staff charged,
 * which the Item Return screen lets them change.
 */
export async function returnIssue(
  actor: StaffIdentity,
  d: { id: string; returnedOn: string; fine: number },
): Promise<SprResult> {
  if (!isDay(d.returnedOn)) return deny("Enter a valid date");
  if (!Number.isInteger(d.fine) || d.fine < 0 || d.fine > MAX_FINE)
    return deny(`Fine must be a whole number from 0 to ${MAX_FINE}`);
  return write(actor, async (tx) => {
    const [issue] = await tx
      .select()
      .from(libraryIssues)
      .where(eq(libraryIssues.id, d.id))
      .for("update");
    if (!issue) return deny("Issue ID not found");
    if (issue.returnedOn) return deny("Already returned");
    if (d.returnedOn < issue.issueDate) return deny("Return date can’t be before issue date");
    const ruleFine = lateFine(issue.dueDate, d.returnedOn, await finePerDay(tx));
    await tx
      .update(libraryIssues)
      .set({
        returnedOn: d.returnedOn,
        fine: d.fine.toFixed(2),
        ruleFine: ruleFine.toFixed(2),
        returnedBy: actor.employeeId,
        updatedAt: new Date(),
      })
      .where(eq(libraryIssues.id, d.id));
    await audit(tx, actor, "library.returned", "library_issues", d.id, {
      returnedOn: d.returnedOn,
      fine: d.fine,
      ruleFine,
    });
    return done(d.id);
  });
}

// ---------- Reads ----------

const targetsOf = async (db: Conn, studentId?: string) =>
  (
    await db
      .select({ row: sprTargets, program: sprHalaqas.program })
      .from(sprTargets)
      .innerJoin(sprHalaqas, eq(sprHalaqas.id, sprTargets.halaqaId))
      .where(
        and(ne(sprTargets.target, ""), studentId ? eq(sprTargets.studentId, studentId) : undefined),
      )
      .orderBy(asc(sprTargets.period))
  ).map(({ row, program }) => ({
    program: program as Program,
    halaqaId: row.halaqaId,
    period: row.period,
    studentId: row.studentId,
    target: row.target,
  }));

/** Current daily logs, newest first. With a Student ID, only the days and the row of that student. */
const dailyOf = async (db: Conn, studentId?: string) =>
  (
    await db
      .select({ row: sprDailyLogs, program: sprHalaqas.program })
      .from(sprDailyLogs)
      .innerJoin(sprHalaqas, eq(sprHalaqas.id, sprDailyLogs.halaqaId))
      .where(
        and(
          isNull(sprDailyLogs.archivedAt),
          studentId ? sql`jsonb_exists(${sprDailyLogs.rows}, ${studentId})` : undefined,
        ),
      )
      .orderBy(desc(sprDailyLogs.date))
  ).map(({ row, program }) => {
    const rows = row.rows as Record<string, DailyRow>;
    return {
      program: program as Program,
      halaqaId: row.halaqaId,
      date: row.date,
      term: row.term,
      rows: studentId ? { [studentId]: rows[studentId]! } : rows,
    };
  });

const halaqaOut = (h: typeof sprHalaqas.$inferSelect, members: string[]) => ({
  id: h.id,
  program: h.program as Program,
  number: h.number,
  room: h.room,
  startDate: h.startDate,
  ostadId: h.ostadId,
  students: members,
});

const memberOut = (m: typeof ecaMembers.$inferSelect) => ({
  clubId: m.clubId,
  studentId: m.studentId,
  session: m.session,
  since: m.since,
  active: m.active,
});

const itemOut = (i: typeof libraryItems.$inferSelect) => ({
  id: i.id,
  title: i.title,
  category: i.category,
  qty: i.qty,
  price: Number(i.price),
});

const saleOut = (s: typeof librarySales.$inferSelect) => ({
  id: s.id,
  itemId: s.itemId,
  buyerId: s.buyerId,
  qty: s.qty,
  amount: Number(s.amount),
  date: s.date,
});

const issueOut = (i: typeof libraryIssues.$inferSelect): Issue => ({
  id: i.id,
  kind: i.kind as BorrowerKind,
  personId: i.personId,
  itemId: i.itemId,
  qty: i.qty,
  issueDate: i.issueDate,
  dueDate: i.dueDate,
  returnedOn: i.returnedOn ?? "",
  fine: Number(i.fine),
});

const clubsOf = (db: Conn) =>
  db.select({ id: ecaClubs.id, name: ecaClubs.name }).from(ecaClubs).orderBy(asc(ecaClubs.name));

/** Everything the SPR, ECA and Library screens show. Empty without module.academics. */
export async function sprData(actor: StaffIdentity): Promise<SprData> {
  if (!has(actor, "module.academics")) return EMPTY_SPR;
  const { db } = getDb();
  const halaqas = await db
    .select()
    .from(sprHalaqas)
    .where(isNull(sprHalaqas.archivedAt))
    .orderBy(asc(sprHalaqas.createdAt));
  const inHalaqa = await db
    .select()
    .from(sprHalaqaMembers)
    .where(isNull(sprHalaqaMembers.removedAt))
    .orderBy(asc(sprHalaqaMembers.studentId));
  const members = await db.select().from(ecaMembers).orderBy(asc(ecaMembers.createdAt));
  const items = await db
    .select()
    .from(libraryItems)
    .where(isNull(libraryItems.archivedAt))
    .orderBy(asc(libraryItems.title));
  const receipts = await db.select().from(libraryReceipts).orderBy(desc(libraryReceipts.date));
  const sales = await db.select().from(librarySales).orderBy(desc(librarySales.createdAt));
  const issues = await db.select().from(libraryIssues).orderBy(desc(libraryIssues.createdAt));
  return {
    halaqas: halaqas.map((h) =>
      halaqaOut(
        h,
        inHalaqa.filter((m) => m.halaqaId === h.id).map((m) => m.studentId),
      ),
    ),
    targets: await targetsOf(db),
    daily: await dailyOf(db),
    clubs: await clubsOf(db),
    members: members.map(memberOut),
    items: items.map(itemOut),
    receipts: receipts.map((r) => ({
      id: r.id,
      itemName: r.itemName,
      category: r.category,
      campus: r.campus,
      qty: r.qty,
      price: Number(r.price),
      status: r.status as "Pending" | "Approved",
      date: r.date,
    })),
    sales: sales.map(saleOut),
    issues: issues.map(issueOut),
    finePerDay: await finePerDay(db),
  };
}

/** One student's halaqas, progress and clubs: the part the record page and the portal both show. */
async function learningOf(studentId: string) {
  const { db } = getDb();
  const targets = await targetsOf(db, studentId);
  const daily = await dailyOf(db, studentId);
  const current = await db
    .select({ id: sprHalaqaMembers.halaqaId })
    .from(sprHalaqaMembers)
    .where(and(eq(sprHalaqaMembers.studentId, studentId), isNull(sprHalaqaMembers.removedAt)));
  const now = new Set(current.map((c) => c.id));
  // Halaqas the student has left are still named beside their old targets and progress.
  const ids = [
    ...new Set([...now, ...targets.map((t) => t.halaqaId), ...daily.map((d) => d.halaqaId)]),
  ];
  const halaqas = ids.length
    ? await db.select().from(sprHalaqas).where(inArray(sprHalaqas.id, ids))
    : [];
  const members = await db.select().from(ecaMembers).where(eq(ecaMembers.studentId, studentId));
  return {
    halaqas: halaqas.map((h) => halaqaOut(h, now.has(h.id) ? [studentId] : [])),
    targets,
    daily,
    members: members.map(memberOut),
  };
}

/**
 * The student record tabs. Null without module.students or module.academics. Sale amounts and fines
 * are money, which only module.students sees on the record.
 */
export async function studentSpr(actor: StaffIdentity, studentId: string): Promise<SprData | null> {
  const money = has(actor, "module.students");
  if (!money && !has(actor, "module.academics")) return null;
  const { db } = getDb();
  const learning = await learningOf(studentId);
  const sales = await db
    .select()
    .from(librarySales)
    .where(eq(librarySales.buyerId, studentId))
    .orderBy(desc(librarySales.createdAt));
  const issues = await db
    .select()
    .from(libraryIssues)
    .where(and(eq(libraryIssues.kind, "Student"), eq(libraryIssues.personId, studentId)))
    .orderBy(desc(libraryIssues.createdAt));
  const itemIds = [...new Set([...sales, ...issues].map((x) => x.itemId))];
  const items = itemIds.length
    ? await db.select().from(libraryItems).where(inArray(libraryItems.id, itemIds))
    : [];
  return {
    ...EMPTY_SPR,
    ...learning,
    clubs: await clubsOf(db),
    items: items.map(itemOut),
    sales: sales.map((s) => ({ ...saleOut(s), amount: money ? Number(s.amount) : 0 })),
    issues: issues.map((i) => ({ ...issueOut(i), fine: money ? Number(i.fine) : 0 })),
  };
}

export type GuardianSpr = Pick<SprData, "halaqas" | "targets" | "daily" | "clubs" | "members">;

/** The portal's Hifz and Clubs pages: own halaqas and progress, all clubs, own memberships. */
export async function guardianSpr(studentId: string): Promise<GuardianSpr> {
  const { halaqas, targets, daily, members } = await learningOf(studentId);
  return {
    halaqas: halaqas.filter((h) => h.students.length),
    targets,
    daily,
    clubs: await clubsOf(getDb().db),
    members: members.filter((m) => m.session === CURRENT_SESSION),
  };
}
