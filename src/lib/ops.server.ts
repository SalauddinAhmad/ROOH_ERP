// Server-only: store sales, purchases and their payments, plus the helpers the procurement chain
// (ops-procurement.server.ts) shares with them. Every write runs in one transaction.
// Rows it changes are locked first (SELECT ... FOR UPDATE), so two clicks cannot both sell the last
// item or both approve the same step. Each write takes an advisory lock on its idempotency key and
// stores a fingerprint of its payload, so a retry returns the first result, and the same key with a
// different payload is refused. Stock is never negative (DB CHECK). Money impacts become Pending
// money entries only; Finance approves them under its own limits. Maker ≠ checker is enforced here
// and by a DB CHECK. Callers must already be signed in (ops.functions.ts).
import { createHash } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  auditLog,
  closedPeriods,
  employees,
  moneyEntries,
  opsCs,
  opsDealLines,
  opsDealPayments,
  opsDeals,
  opsFrs,
  opsParties,
  opsPos,
  opsProducts,
  opsRequisitions,
  opsStockMoves,
  opsSuppliers,
  transportRoutes,
} from "./db/schema";
import { pgCode } from "./staff-write.server";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf, type Permission } from "./hr-store";
import { isDateLocked } from "./finance-controls-rules";
import { entryProblem } from "./finance-ledger-rules";
import { today } from "./dates";
import { dealInputProblem, dealTotal, round2, stockProblem, type DealLineInput } from "./ops-rules";

export type OpsResult =
  { ok: true; id?: string; replayed?: boolean } | { ok: false; message: string };

export type Tx = Parameters<Parameters<ReturnType<typeof getDb>["db"]["transaction"]>[0]>[0];
export const fail = (message: string): OpsResult => ({ ok: false, message });
export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** SHA-256 of the payload with keys sorted, so the same content always gives the same fingerprint. */
export function fingerprintOf(value: unknown): string {
  const canon = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(canon);
    if (v && typeof v === "object") {
      return Object.fromEntries(
        Object.keys(v)
          .sort()
          .map((k) => [k, canon((v as Record<string, unknown>)[k])]),
      );
    }
    return v;
  };
  return createHash("sha256")
    .update(JSON.stringify(canon(value)))
    .digest("hex");
}

/** The actor must be active and hold module.operations plus any extra permissions for this action. */
export async function loadActor(tx: Tx, identity: StaffIdentity, extra: Permission[] = []) {
  const [row] = await tx
    .select({ role: employees.role, loginActive: employees.loginActive })
    .from(employees)
    .where(eq(employees.employeeId, identity.employeeId));
  if (!row || !row.loginActive) return null;
  const perms = serverPermsOf(row.role);
  if (!perms.includes("module.operations")) return null;
  if (!extra.every((p) => perms.includes(p))) return null;
  return { employeeId: identity.employeeId, role: row.role, perms };
}

/** Serialises every request that carries the same idempotency key. */
export async function lockKey(tx: Tx, key: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`ops:${key}`}))`);
}

/** The tables whose records carry a running number such as SL-10001. */
const NUMBERED = {
  parties: opsParties,
  suppliers: opsSuppliers,
  products: opsProducts,
  deals: opsDeals,
  requisitions: opsRequisitions,
  cs: opsCs,
  pos: opsPos,
  frs: opsFrs,
  routes: transportRoutes,
};

/**
 * The next running number for one prefix. Records are never deleted, so the highest number plus one
 * is free; the advisory lock keeps two writers from taking the same one. Numbers start at 10001 so
 * they never repeat a number an older browser-saved bill used.
 */
export async function nextOpsId(tx: Tx, prefix: string, list: keyof typeof NUMBERED) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`ops:no:${prefix}`}))`);
  const table = NUMBERED[list];
  const [row] = await tx
    .select({ n: sql<number>`coalesce(max(substring(${table.id} from '[0-9]+$')::int), 10000)` })
    .from(table)
    .where(sql`${table.id} ~ ${`^${prefix}-[0-9]{5,9}$`}`);
  return `${prefix}-${Number(row?.n ?? 10000) + 1}`;
}

/** Refuses a request whose day falls inside a closed month. Reads the closed months inside the transaction. */
export async function dayProblem(tx: Tx, day: string): Promise<string | null> {
  if (!DAY_RE.test(day)) return "Choose a valid date";
  const [latest] = await tx
    .select({ month: closedPeriods.month })
    .from(closedPeriods)
    .orderBy(sql`${closedPeriods.month} desc`)
    .limit(1);
  if (isDateLocked(day, latest?.month ?? null)) return "This accounting period is closed";
  return null;
}

export async function audit(
  tx: Tx,
  actorId: string,
  action: string,
  entityId: string,
  details: Record<string, unknown>,
) {
  await tx.insert(auditLog).values({ actorId, action, entity: "ops", entityId, details });
}

/** Replay check for a keyed write: same payload returns the first result, a different payload is refused. */
export function replayOf(
  existing: { id: string; fingerprint: string } | undefined,
  fingerprint: string,
): OpsResult | null {
  if (!existing) return null;
  if (existing.fingerprint !== fingerprint)
    return fail("This request key was already used for a different entry");
  return { ok: true, id: existing.id, replayed: true };
}

/** Writes one Pending money entry for Finance to approve. Never approved here. */
export async function postPendingMoney(
  tx: Tx,
  input: {
    key: string;
    kind: "income" | "expense";
    day: string;
    account: "Cash" | "Bank" | "Other";
    head: string;
    description: string;
    amount: number;
    campus?: string;
    payee?: string;
    note?: string;
    receivedBy?: string;
    expenseType?: string;
    byId: string;
  },
): Promise<string | null> {
  const [latest] = await tx
    .select({ month: closedPeriods.month })
    .from(closedPeriods)
    .orderBy(sql`${closedPeriods.month} desc`)
    .limit(1);
  const problem = entryProblem(
    { day: input.day, amount: input.amount },
    today(),
    latest?.month ?? null,
  );
  if (problem) return problem;
  await tx.insert(moneyEntries).values({
    id: newId("ME"),
    idempotencyKey: input.key,
    kind: input.kind,
    day: input.day,
    account: input.account,
    head: input.head,
    description: input.description,
    campus: input.campus ?? "",
    payee: input.payee ?? "",
    note: input.note ?? "",
    receivedBy: input.receivedBy ?? "",
    expenseType: input.expenseType ?? "",
    amount: String(round2(input.amount)),
    status: "Pending",
    byId: input.byId,
  });
  return null;
}

// ---------- Store: sales and purchases ----------

/** The Finance entry of a bill payment, in the words the Finance screens already use. */
function dealMoney(
  kind: string,
  dealId: string,
): Pick<
  Parameters<typeof postPendingMoney>[1],
  "kind" | "head" | "description" | "campus" | "payee" | "note" | "receivedBy" | "expenseType"
> {
  const base = { campus: "Main Campus" };
  return kind === "Sale"
    ? {
        ...base,
        kind: "income",
        head: "Store Sale",
        description: `Sale ${dealId}`,
        note: dealId,
        receivedBy: "Store",
      }
    : {
        ...base,
        kind: "expense",
        head: "Store Purchase",
        description: `Purchase ${dealId}`,
        payee: dealId,
        expenseType: "Stock purchase",
      };
}

export interface DealInput {
  kind: "Sale" | "Purchase";
  partyId: string;
  day: string;
  lines: (DealLineInput & { description: string })[];
  extraDiscount: number;
  discType: "৳" | "%";
  paid: number;
  account: "Cash" | "Bank" | "Other";
  idempotencyKey: string;
}

/** A refusal raised after rows were written, so the whole transaction rolls back. */
export class MoneyRefused extends Error {}

/** A value the checks let through but the database cannot hold: said plainly, without the SQL. */
export function badValue(e: unknown): OpsResult {
  if (pgCode(e) === "22008") return fail("Enter a valid date");
  if (pgCode(e) === "22003") return fail("That amount is too large");
  throw e;
}

export function refusedMoney(e: unknown): OpsResult {
  if (e instanceof MoneyRefused) return fail(e.message);
  throw e;
}

/** Records a sale or purchase bill: stock moves, lines and any first payment, all in one transaction. */
export async function recordDeal(input: DealInput, identity: StaffIdentity): Promise<OpsResult> {
  const { db } = getDb();
  const run = db.transaction(async (tx): Promise<OpsResult> => {
    const actor = await loadActor(tx, identity, input.paid > 0 ? ["finance.entry"] : []);
    if (!actor) return fail("You do not have permission for this store action");
    const key = `${input.kind.toLowerCase()}:${input.idempotencyKey}`;
    await lockKey(tx, key);
    const fp = fingerprintOf({ ...input, idempotencyKey: undefined });
    const [prior] = await tx
      .select({ id: opsDeals.id, fingerprint: opsDeals.fingerprint })
      .from(opsDeals)
      .where(eq(opsDeals.idempotencyKey, key));
    const replay = replayOf(prior, fp);
    if (replay) return replay;

    const dayErr = await dayProblem(tx, input.day);
    if (dayErr) return fail(dayErr);
    if (input.day > today()) return fail("Choose a valid date, not in the future");

    // Share lock: the party cannot be removed while this bill is being written.
    const [party] = await tx
      .select({ id: opsParties.id, kind: opsParties.kind })
      .from(opsParties)
      .where(and(eq(opsParties.id, input.partyId), isNull(opsParties.archivedAt)))
      .for("share");
    const wantKind = input.kind === "Sale" ? "Customer" : "Vendor";
    const problem = dealInputProblem({
      kind: input.kind,
      partyFound: party?.kind === wantKind,
      lines: input.lines,
      extraDiscount: input.extraDiscount,
      discType: input.discType,
      paid: input.paid,
    });
    if (problem) return fail(problem);

    // Lock the products this bill touches, in id order, so two bills cannot both take the last unit.
    const productIds = [...new Set(input.lines.map((l) => l.productId))].sort();
    const products = await tx
      .select({ id: opsProducts.id, name: opsProducts.name, qty: opsProducts.qty })
      .from(opsProducts)
      .where(
        and(
          isNull(opsProducts.archivedAt),
          sql`${opsProducts.id} in (${sql.join(
            productIds.map((id) => sql`${id}`),
            sql`, `,
          )})`,
        ),
      )
      .orderBy(opsProducts.id)
      .for("update");
    if (products.length !== productIds.length) return fail("An item was not found");
    if (input.kind === "Sale") {
      const onHand = new Map(products.map((p) => [p.id, { name: p.name, qty: p.qty }]));
      const stockErr = stockProblem(input.lines, onHand);
      if (stockErr) return fail(stockErr);
    }

    const total = dealTotal(input);
    const dealId = await nextOpsId(tx, input.kind === "Sale" ? "SL" : "PU", "deals");
    await tx.insert(opsDeals).values({
      id: dealId,
      kind: input.kind,
      partyId: input.partyId,
      day: input.day,
      extraDiscount: String(input.extraDiscount),
      discType: input.discType,
      total: String(total),
      account: input.account,
      fingerprint: fp,
      idempotencyKey: key,
      byId: actor.employeeId,
    });

    for (const [i, l] of input.lines.entries()) {
      const lineNo = i + 1;
      await tx.insert(opsDealLines).values({
        dealId,
        lineNo,
        productId: l.productId,
        description: l.description,
        qty: l.qty,
        price: String(l.price),
        discount: String(l.discount),
      });
      const delta = input.kind === "Sale" ? -l.qty : l.qty;
      await tx.insert(opsStockMoves).values({
        id: newId("SM"),
        productId: l.productId,
        qty: delta,
        kind: input.kind,
        ref: dealId,
        idempotencyKey: `${key}:${lineNo}`,
        byId: actor.employeeId,
      });
      // A purchase also sets the item's buy price to its first line's price on this bill.
      await tx
        .update(opsProducts)
        .set({
          qty: sql`${opsProducts.qty} + ${delta}`,
          ...(input.kind === "Purchase" &&
          input.lines.findIndex((x) => x.productId === l.productId) === i
            ? { buy: String(l.price) }
            : {}),
          updatedAt: new Date(),
        })
        .where(eq(opsProducts.id, l.productId));
    }

    if (input.paid > 0) {
      const payKey = `${key}:pay1`;
      await tx.insert(opsDealPayments).values({
        id: newId("DP"),
        dealId,
        day: input.day,
        amount: String(input.paid),
        fingerprint: fingerprintOf({ dealId, amount: input.paid }),
        idempotencyKey: payKey,
        byId: actor.employeeId,
      });
      const moneyErr = await postPendingMoney(tx, {
        ...dealMoney(input.kind, dealId),
        key: `ops-pay:${payKey}`,
        day: input.day,
        account: input.account,
        amount: input.paid,
        byId: actor.employeeId,
      });
      // Thrown, not returned: the bill and the stock already written must roll back with it.
      if (moneyErr) throw new MoneyRefused(moneyErr);
    }

    await audit(tx, actor.employeeId, `ops.${input.kind.toLowerCase()}_saved`, dealId, {
      total,
      paid: input.paid,
    });
    return { ok: true, id: dealId };
  });
  return run.catch(refusedMoney).catch(badValue);
}

/** Pays part of a bill's due amount. Refused above what is still due. */
export async function recordDealPayment(
  input: {
    dealId: string;
    amount: number;
    account: "Cash" | "Bank" | "Other";
    idempotencyKey: string;
  },
  identity: StaffIdentity,
): Promise<OpsResult> {
  const { db } = getDb();
  const run = db.transaction(async (tx): Promise<OpsResult> => {
    const actor = await loadActor(tx, identity, ["finance.entry"]);
    if (!actor) return fail("You do not have permission for this payment");
    const key = `pay:${input.idempotencyKey}`;
    await lockKey(tx, key);
    const fp = fingerprintOf({ ...input, idempotencyKey: undefined });
    const [prior] = await tx
      .select({ id: opsDealPayments.id, fingerprint: opsDealPayments.fingerprint })
      .from(opsDealPayments)
      .where(eq(opsDealPayments.idempotencyKey, key));
    const replay = replayOf(prior, fp);
    if (replay) return replay;

    // Lock the bill so two payments cannot both pay the same due amount.
    const [deal] = await tx
      .select()
      .from(opsDeals)
      .where(eq(opsDeals.id, input.dealId))
      .for("update");
    if (!deal) return fail("Bill not found");
    const dayErr = await dayProblem(tx, today());
    if (dayErr) return fail(dayErr);
    const paidRows = await tx
      .select({ amount: opsDealPayments.amount })
      .from(opsDealPayments)
      .where(eq(opsDealPayments.dealId, deal.id));
    const total = Number(deal.total);
    const paid = paidRows.reduce((a, r) => a + Number(r.amount), 0);
    const due = round2(total - paid);
    if (!(round2(input.amount) > 0)) return fail("Amount must be more than 0");
    if (round2(input.amount) > due) return fail(`Amount is more than the ৳${due} still due`);

    await tx.insert(opsDealPayments).values({
      id: newId("DP"),
      dealId: deal.id,
      day: today(),
      amount: String(round2(input.amount)),
      fingerprint: fp,
      idempotencyKey: key,
      byId: actor.employeeId,
    });
    const moneyErr = await postPendingMoney(tx, {
      ...dealMoney(deal.kind, deal.id),
      key: `ops-pay:${key}`,
      day: today(),
      account: input.account,
      amount: input.amount,
      byId: actor.employeeId,
    });
    if (moneyErr) throw new MoneyRefused(moneyErr);
    await audit(tx, actor.employeeId, "ops.deal_paid", deal.id, {
      kind: deal.kind,
      amount: round2(input.amount),
    });
    return { ok: true, id: deal.id };
  });
  return run.catch(refusedMoney);
}
