// Server-only: store, deals and procurement chain (Batch 3). Every write runs in one transaction.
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
  financeSettings,
  moneyEntries,
  opsCs,
  opsCsItems,
  opsCsQuotes,
  opsDealLines,
  opsDealPayments,
  opsDeals,
  opsFrLines,
  opsFrs,
  opsParties,
  opsPoLines,
  opsPos,
  opsProducts,
  opsRequisitionLines,
  opsRequisitions,
  opsStockMoves,
  opsSuppliers,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf, type Permission } from "./hr-store";
import { approvalProblem, DEFAULT_APPROVAL_LIMIT, isDateLocked } from "./finance-controls-rules";
import { entryProblem } from "./finance-ledger-rules";
import { today } from "./dates";
import {
  csItemsProblem,
  csStepProblem,
  dealInputProblem,
  dealTotal,
  frProblem,
  frTotal,
  makerCheckerProblem,
  poStepProblem,
  poTotal,
  round2,
  spProblem,
  stockProblem,
  type DealLineInput,
} from "./ops-rules";

export type OpsResult =
  { ok: true; id?: string; replayed?: boolean } | { ok: false; message: string };

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["db"]["transaction"]>[0]>[0];
const fail = (message: string): OpsResult => ({ ok: false, message });
const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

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
async function loadActor(tx: Tx, identity: StaffIdentity, extra: Permission[] = []) {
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
async function lockKey(tx: Tx, key: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`ops:${key}`}))`);
}

/** The tables whose records carry a running number such as SL-10001. */
const NUMBERED = {
  parties: opsParties,
  suppliers: opsSuppliers,
  products: opsProducts,
  deals: opsDeals,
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
async function dayProblem(tx: Tx, day: string): Promise<string | null> {
  if (!DAY_RE.test(day)) return "Choose a valid date";
  const [latest] = await tx
    .select({ month: closedPeriods.month })
    .from(closedPeriods)
    .orderBy(sql`${closedPeriods.month} desc`)
    .limit(1);
  if (isDateLocked(day, latest?.month ?? null)) return "This accounting period is closed";
  return null;
}

async function audit(
  tx: Tx,
  actorId: string,
  action: string,
  entityId: string,
  details: Record<string, unknown>,
) {
  await tx.insert(auditLog).values({ actorId, action, entity: "ops", entityId, details });
}

/** Replay check for a keyed write: same payload returns the first result, a different payload is refused. */
function replayOf(
  existing: { id: string; fingerprint: string } | undefined,
  fingerprint: string,
): OpsResult | null {
  if (!existing) return null;
  if (existing.fingerprint !== fingerprint)
    return fail("This request key was already used for a different entry");
  return { ok: true, id: existing.id, replayed: true };
}

/** Writes one Pending money entry for Finance to approve. Never approved here. */
async function postPendingMoney(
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
class MoneyRefused extends Error {}

function refusedMoney(e: unknown): OpsResult {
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
  return run.catch(refusedMoney);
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

// ---------- Procurement: requisition → CS → PO → FR → SP ----------

export interface RequisitionInput {
  type: "Academic" | "Admin";
  requester: string;
  designation: string;
  campus: string;
  location: string;
  priority: "Urgent" | "Regular";
  expected: string;
  lines: { item: string; description: string; qty: number; unit: string }[];
  idempotencyKey: string;
}

export async function createRequisition(
  input: RequisitionInput,
  identity: StaffIdentity,
): Promise<OpsResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return fail("You do not have permission for this store action");
    const key = `mr:${input.idempotencyKey}`;
    await lockKey(tx, key);
    const fp = fingerprintOf({ ...input, idempotencyKey: undefined });
    const [prior] = await tx
      .select({ id: opsRequisitions.id, fingerprint: opsRequisitions.fingerprint })
      .from(opsRequisitions)
      .where(eq(opsRequisitions.idempotencyKey, key));
    const replay = replayOf(prior, fp);
    if (replay) return replay;

    if (!input.requester.trim()) return fail("Requester is required");
    if (!input.location.trim()) return fail("Location is required");
    if (!DAY_RE.test(input.expected) || input.expected < today())
      return fail("Expected date cannot be in the past");
    if (!input.lines.length) return fail("Add at least one item");
    for (const l of input.lines) {
      if (!l.item.trim()) return fail("Each item needs a name");
      if (!Number.isInteger(l.qty) || l.qty <= 0)
        return fail("Quantity must be a whole number above 0");
    }

    const id = newId("MR");
    await tx.insert(opsRequisitions).values({
      id,
      type: input.type,
      requester: input.requester.trim(),
      designation: input.designation,
      campus: input.campus,
      location: input.location.trim(),
      priority: input.priority,
      expected: input.expected,
      status: "Pending",
      createdOn: today(),
      fingerprint: fp,
      idempotencyKey: key,
      byId: actor.employeeId,
    });
    for (const [i, l] of input.lines.entries()) {
      await tx.insert(opsRequisitionLines).values({
        reqId: id,
        lineNo: i + 1,
        item: l.item.trim(),
        description: l.description,
        qty: l.qty,
        unit: l.unit,
      });
    }
    await audit(tx, actor.employeeId, "ops.requisition_raised", id, { lines: input.lines.length });
    return { ok: true, id };
  });
}

/** Approve or reject a requisition. Maker ≠ checker: the person who raised it cannot decide it. */
export async function decideRequisition(
  input: { id: string; decision: "Approved" | "Rejected" },
  identity: StaffIdentity,
): Promise<OpsResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return fail("You do not have permission for this store action");
    const [req] = await tx
      .select()
      .from(opsRequisitions)
      .where(eq(opsRequisitions.id, input.id))
      .for("update");
    if (!req) return fail("Requisition not found");
    if (req.status === input.decision) return { ok: true, id: req.id, replayed: true };
    if (req.status !== "Pending") return fail("Only a pending requisition can be decided");
    const sod = makerCheckerProblem(req.byId, actor.employeeId);
    if (sod) return fail(sod);
    await tx
      .update(opsRequisitions)
      .set({ status: input.decision, checkedBy: actor.employeeId })
      .where(eq(opsRequisitions.id, req.id));
    await audit(
      tx,
      actor.employeeId,
      `ops.requisition_${input.decision.toLowerCase()}`,
      req.id,
      {},
    );
    return { ok: true, id: req.id };
  });
}

export interface CsInput {
  reqId: string;
  items: {
    item: string;
    description: string;
    qty: number;
    unit: string;
    chosenSupplierId: string;
    quotes: { supplierId: string; brand: string; price: number; delivery: string }[];
  }[];
  idempotencyKey: string;
}

export async function createCs(input: CsInput, identity: StaffIdentity): Promise<OpsResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return fail("You do not have permission for this store action");
    const key = `cs:${input.idempotencyKey}`;
    await lockKey(tx, key);
    const fp = fingerprintOf({ ...input, idempotencyKey: undefined });
    const [prior] = await tx
      .select({ id: opsCs.id, fingerprint: opsCs.fingerprint })
      .from(opsCs)
      .where(eq(opsCs.idempotencyKey, key));
    const replay = replayOf(prior, fp);
    if (replay) return replay;

    const [req] = await tx
      .select()
      .from(opsRequisitions)
      .where(eq(opsRequisitions.id, input.reqId))
      .for("update");
    const stepErr = csStepProblem(req?.status);
    if (stepErr) return fail(stepErr);

    const supplierIds = [
      ...new Set(
        input.items.flatMap((it) => [it.chosenSupplierId, ...it.quotes.map((q) => q.supplierId)]),
      ),
    ];
    const known = await tx
      .select({ id: opsSuppliers.id })
      .from(opsSuppliers)
      .where(
        and(
          isNull(opsSuppliers.archivedAt),
          sql`${opsSuppliers.id} in (${sql.join(
            supplierIds.map((s) => sql`${s}`),
            sql`, `,
          )})`,
        ),
      )
      .for("share");
    if (known.length !== supplierIds.length) return fail("A supplier was not found");

    const problem = csItemsProblem(
      input.items.map((it) => ({
        item: it.item,
        chosenSupplierId: it.chosenSupplierId,
        quotes: it.quotes.map((q) => ({ supplierId: q.supplierId, price: q.price })),
      })),
    );
    if (problem) return fail(problem);

    const csId = newId("CS");
    await tx.insert(opsCs).values({
      id: csId,
      reqId: input.reqId,
      day: today(),
      status: "Pending",
      fingerprint: fp,
      idempotencyKey: key,
      byId: actor.employeeId,
    });
    for (const [i, it] of input.items.entries()) {
      const itemNo = i + 1;
      await tx.insert(opsCsItems).values({
        csId,
        itemNo,
        item: it.item,
        description: it.description,
        qty: it.qty,
        unit: it.unit,
        chosenSupplierId: it.chosenSupplierId,
      });
      for (const [j, q] of it.quotes.entries()) {
        await tx.insert(opsCsQuotes).values({
          csId,
          itemNo,
          quoteNo: j + 1,
          supplierId: q.supplierId,
          brand: q.brand,
          price: String(q.price),
          delivery: q.delivery,
        });
      }
    }
    await tx
      .update(opsRequisitions)
      .set({ status: "CS Done" })
      .where(eq(opsRequisitions.id, input.reqId));
    await audit(tx, actor.employeeId, "ops.cs_created", csId, { reqId: input.reqId });
    return { ok: true, id: csId };
  });
}

/** Approve or reject a CS. Rejecting returns its requisition to Approved so it can be quoted again. */
export async function decideCs(
  input: { id: string; decision: "Approved" | "Rejected" },
  identity: StaffIdentity,
): Promise<OpsResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return fail("You do not have permission for this store action");
    const [cs] = await tx.select().from(opsCs).where(eq(opsCs.id, input.id)).for("update");
    if (!cs) return fail("Comparative statement not found");
    if (cs.status === input.decision) return { ok: true, id: cs.id, replayed: true };
    if (cs.status !== "Pending") return fail("Only a pending CS can be decided");
    const sod = makerCheckerProblem(cs.byId, actor.employeeId);
    if (sod) return fail(sod);
    await tx.select().from(opsRequisitions).where(eq(opsRequisitions.id, cs.reqId)).for("update");
    await tx
      .update(opsCs)
      .set({ status: input.decision, checkedBy: actor.employeeId })
      .where(eq(opsCs.id, cs.id));
    if (input.decision === "Rejected") {
      await tx
        .update(opsRequisitions)
        .set({ status: "Approved" })
        .where(eq(opsRequisitions.id, cs.reqId));
    }
    await audit(tx, actor.employeeId, `ops.cs_${input.decision.toLowerCase()}`, cs.id, {});
    return { ok: true, id: cs.id };
  });
}

export interface PoInput {
  csId: string;
  type: "Purchase Order" | "Work Order";
  supplierId: string;
  location: string;
  contact: string;
  poc: string;
  startDate: string;
  endDate: string;
  vatPct: number;
  taxPct: number;
  terms: string;
  lines: { item: string; description: string; brand: string; qty: number; amount: number }[];
  idempotencyKey: string;
}

/** Issues a PO against an approved CS, to the supplier chosen in that CS. */
export async function createPo(input: PoInput, identity: StaffIdentity): Promise<OpsResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return fail("You do not have permission for this store action");
    const key = `po:${input.idempotencyKey}`;
    await lockKey(tx, key);
    const fp = fingerprintOf({ ...input, idempotencyKey: undefined });
    const [prior] = await tx
      .select({ id: opsPos.id, fingerprint: opsPos.fingerprint })
      .from(opsPos)
      .where(eq(opsPos.idempotencyKey, key));
    const replay = replayOf(prior, fp);
    if (replay) return replay;

    const [cs] = await tx.select().from(opsCs).where(eq(opsCs.id, input.csId)).for("update");
    if (!cs) return fail("Comparative statement not found");
    const [req] = await tx
      .select()
      .from(opsRequisitions)
      .where(eq(opsRequisitions.id, cs.reqId))
      .for("update");
    if (!req || req.status !== "CS Done")
      return fail("This requisition is already ordered or not ready");
    const chosen = await tx
      .select({ supplierId: opsCsItems.chosenSupplierId })
      .from(opsCsItems)
      .where(eq(opsCsItems.csId, cs.id));
    const stepErr = poStepProblem({
      csStatus: cs.status,
      supplierId: input.supplierId,
      chosenSupplierIds: chosen.map((c) => c.supplierId),
    });
    if (stepErr) return fail(stepErr);

    if (!input.lines.length) return fail("Add at least one item");
    for (const l of input.lines) {
      if (!Number.isInteger(l.qty) || l.qty <= 0)
        return fail("Quantity must be a whole number above 0");
      if (!(l.amount > 0)) return fail("Amount must be more than 0");
    }
    if (!(input.vatPct >= 0 && input.vatPct <= 50) || !(input.taxPct >= 0 && input.taxPct <= 50))
      return fail("VAT and tax must be between 0% and 50%");
    if (input.endDate < input.startDate) return fail("End date cannot be before the start date");

    const poId = newId("PO");
    await tx.insert(opsPos).values({
      id: poId,
      type: input.type,
      day: today(),
      csId: cs.id,
      reqId: cs.reqId,
      supplierId: input.supplierId,
      location: input.location,
      contact: input.contact,
      poc: input.poc,
      startDate: input.startDate,
      endDate: input.endDate,
      vatPct: String(input.vatPct),
      taxPct: String(input.taxPct),
      terms: input.terms,
      status: "Open",
      fingerprint: fp,
      idempotencyKey: key,
      byId: actor.employeeId,
    });
    for (const [i, l] of input.lines.entries()) {
      await tx.insert(opsPoLines).values({
        poId,
        lineNo: i + 1,
        item: l.item,
        description: l.description,
        brand: l.brand,
        qty: l.qty,
        amount: String(round2(l.amount)),
      });
    }
    await tx
      .update(opsRequisitions)
      .set({ status: "Ordered" })
      .where(eq(opsRequisitions.id, cs.reqId));
    await audit(tx, actor.employeeId, "ops.po_issued", poId, { csId: cs.id });
    return { ok: true, id: poId };
  });
}

/** Marks a PO as received. Supplier payments are refused until this is done. */
export async function receivePo(
  input: { id: string },
  identity: StaffIdentity,
): Promise<OpsResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return fail("You do not have permission for this store action");
    const [po] = await tx.select().from(opsPos).where(eq(opsPos.id, input.id)).for("update");
    if (!po) return fail("Purchase order not found");
    if (po.status === "Received") return { ok: true, id: po.id, replayed: true };
    if (po.status !== "Open") return fail("Only an open purchase order can be received");
    await tx.update(opsPos).set({ status: "Received" }).where(eq(opsPos.id, po.id));
    await audit(tx, actor.employeeId, "ops.po_received", po.id, {});
    return { ok: true, id: po.id };
  });
}

export interface FrInput {
  poId: string;
  expected: string;
  lines: { item: string; campus: string; mop: "CASH" | "CHEQUE"; amount: number; remark: string }[];
  idempotencyKey: string;
}

/** Fund requisition against a PO: total of all non-rejected FRs may not exceed the PO total. */
export async function createFr(input: FrInput, identity: StaffIdentity): Promise<OpsResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return fail("You do not have permission for this store action");
    const key = `fr:${input.idempotencyKey}`;
    await lockKey(tx, key);
    const fp = fingerprintOf({ ...input, idempotencyKey: undefined });
    const [prior] = await tx
      .select({ id: opsFrs.id, fingerprint: opsFrs.fingerprint })
      .from(opsFrs)
      .where(eq(opsFrs.idempotencyKey, key));
    const replay = replayOf(prior, fp);
    if (replay) return replay;

    const [po] = await tx.select().from(opsPos).where(eq(opsPos.id, input.poId)).for("update");
    const poLines = po
      ? await tx
          .select({ amount: opsPoLines.amount })
          .from(opsPoLines)
          .where(eq(opsPoLines.poId, po.id))
      : [];
    const poAmount = poTotal({
      lines: poLines.map((l) => ({ amount: Number(l.amount) })),
      vatPct: Number(po?.vatPct ?? 0),
      taxPct: Number(po?.taxPct ?? 0),
    });
    const [sumRow] = await tx
      .select({ total: sql<string>`coalesce(sum(${opsFrLines.amount}), 0)` })
      .from(opsFrLines)
      .innerJoin(opsFrs, eq(opsFrs.id, opsFrLines.frId))
      .where(
        and(
          eq(opsFrs.poId, input.poId),
          eq(opsFrs.kind, "FR"),
          sql`${opsFrs.status} <> 'Rejected'`,
        ),
      );
    if (input.lines.some((l) => !(l.amount > 0))) return fail("Amount must be more than 0");
    const total = frTotal({ lines: input.lines });
    const problem = frProblem({
      poFound: Boolean(po),
      alreadyRequested: Number(sumRow?.total ?? 0),
      total,
      poTotal: poAmount,
    });
    if (problem) return fail(problem);
    if (!po) return fail("Purchase order not found");
    const dayErr = await dayProblem(tx, today());
    if (dayErr) return fail(dayErr);

    const frId = newId("FR");
    await tx.insert(opsFrs).values({
      id: frId,
      kind: "FR",
      reqId: po.reqId,
      poId: po.id,
      day: today(),
      expected: input.expected,
      status: "Pending",
      fingerprint: fp,
      idempotencyKey: key,
      byId: actor.employeeId,
    });
    for (const [i, l] of input.lines.entries()) {
      await tx.insert(opsFrLines).values({
        frId,
        lineNo: i + 1,
        item: l.item,
        campus: l.campus,
        supplierId: po.supplierId,
        mop: l.mop,
        amount: String(round2(l.amount)),
        remark: l.remark,
      });
    }
    await audit(tx, actor.employeeId, "ops.fr_raised", frId, { poId: po.id, total });
    return { ok: true, id: frId };
  });
}

export interface SpInput {
  frId: string;
  expected: string;
  lines: {
    item: string;
    campus: string;
    supplierId: string;
    mop: "CASH" | "CHEQUE";
    amount: number;
    remark: string;
  }[];
  idempotencyKey: string;
}

/** Supplier payment against an approved FR. Refused until goods are received and only up to the FR amount. */
export async function createSp(input: SpInput, identity: StaffIdentity): Promise<OpsResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return fail("You do not have permission for this store action");
    const key = `sp:${input.idempotencyKey}`;
    await lockKey(tx, key);
    const fp = fingerprintOf({ ...input, idempotencyKey: undefined });
    const [prior] = await tx
      .select({ id: opsFrs.id, fingerprint: opsFrs.fingerprint })
      .from(opsFrs)
      .where(eq(opsFrs.idempotencyKey, key));
    const replay = replayOf(prior, fp);
    if (replay) return replay;

    // Lock the FR so two payments cannot both spend the same approved amount.
    const [fr] = await tx.select().from(opsFrs).where(eq(opsFrs.id, input.frId)).for("update");
    if (!fr) return fail("Fund requisition not found");
    const [po] = fr.poId
      ? await tx.select().from(opsPos).where(eq(opsPos.id, fr.poId))
      : [undefined];
    const frLines = await tx
      .select({ amount: opsFrLines.amount })
      .from(opsFrLines)
      .where(eq(opsFrLines.frId, fr.id));
    const [spentRow] = await tx
      .select({ total: sql<string>`coalesce(sum(${opsFrLines.amount}), 0)` })
      .from(opsFrLines)
      .innerJoin(opsFrs, eq(opsFrs.id, opsFrLines.frId))
      .where(
        and(eq(opsFrs.frId, fr.id), eq(opsFrs.kind, "SP"), sql`${opsFrs.status} <> 'Rejected'`),
      );
    if (input.lines.some((l) => !(l.amount > 0))) return fail("Amount must be more than 0");
    const total = frTotal({ lines: input.lines });
    const problem = spProblem({
      frKind: fr.kind,
      frStatus: fr.status,
      poStatus: po?.status,
      spentOnFr: Number(spentRow?.total ?? 0),
      total,
      frTotal: frTotal({ lines: frLines.map((l) => ({ amount: Number(l.amount) })) }),
    });
    if (problem) return fail(problem);
    const dayErr = await dayProblem(tx, today());
    if (dayErr) return fail(dayErr);

    const spId = newId("SP");
    await tx.insert(opsFrs).values({
      id: spId,
      kind: "SP",
      reqId: fr.reqId,
      poId: fr.poId,
      frId: fr.id,
      day: today(),
      expected: input.expected,
      status: "Pending",
      fingerprint: fp,
      idempotencyKey: key,
      byId: actor.employeeId,
    });
    for (const [i, l] of input.lines.entries()) {
      await tx.insert(opsFrLines).values({
        frId: spId,
        lineNo: i + 1,
        item: l.item,
        campus: l.campus,
        supplierId: l.supplierId,
        mop: l.mop,
        amount: String(round2(l.amount)),
        remark: l.remark,
      });
    }
    await audit(tx, actor.employeeId, "ops.sp_raised", spId, { frId: fr.id, total });
    return { ok: true, id: spId };
  });
}

/**
 * Decides an FR or SP. Approving an FR moves no money. Approving an SP posts one Pending expense per
 * line for Finance to approve, and needs finance.approve within the approval limit. Maker ≠ checker.
 */
export async function decideFr(
  input: { id: string; decision: "Approved" | "Rejected" },
  identity: StaffIdentity,
): Promise<OpsResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return fail("You do not have permission for this store action");
    const [fr] = await tx.select().from(opsFrs).where(eq(opsFrs.id, input.id)).for("update");
    if (!fr) return fail("Request not found");
    if (fr.status === input.decision) return { ok: true, id: fr.id, replayed: true };
    if (fr.status !== "Pending") return fail("Only a pending request can be decided");
    const sod = makerCheckerProblem(fr.byId, actor.employeeId);
    if (sod) return fail(sod);

    const lines = await tx
      .select({
        lineNo: opsFrLines.lineNo,
        item: opsFrLines.item,
        campus: opsFrLines.campus,
        supplierId: opsFrLines.supplierId,
        mop: opsFrLines.mop,
        amount: opsFrLines.amount,
      })
      .from(opsFrLines)
      .where(eq(opsFrLines.frId, fr.id));

    if (input.decision === "Approved" && fr.kind === "SP") {
      if (!actor.perms.includes("finance.entry") || !actor.perms.includes("finance.approve"))
        return fail("Only Finance can approve a supplier payment");
      const [setting] = await tx
        .select({ approvalLimit: financeSettings.approvalLimit })
        .from(financeSettings)
        .where(eq(financeSettings.id, 1));
      const limit = setting ? Number(setting.approvalLimit) : DEFAULT_APPROVAL_LIMIT;
      const total = frTotal({ lines: lines.map((l) => ({ amount: Number(l.amount) })) });
      const limitErr = approvalProblem(actor, total, limit);
      if (limitErr) return fail(limitErr);
      for (const l of lines) {
        const moneyErr = await postPendingMoney(tx, {
          key: `ops-sp:${fr.id}:${l.lineNo}`,
          kind: "expense",
          day: today(),
          account: l.mop === "CASH" ? "Cash" : "Bank",
          head: "Procurement",
          description: `${l.item} · ${fr.id}`,
          amount: Number(l.amount),
          campus: l.campus,
          payee: l.supplierId,
          byId: actor.employeeId,
        });
        if (moneyErr) return fail(moneyErr);
      }
    }

    await tx
      .update(opsFrs)
      .set({ status: input.decision, checkedBy: actor.employeeId })
      .where(eq(opsFrs.id, fr.id));
    await audit(
      tx,
      actor.employeeId,
      `ops.${fr.kind.toLowerCase()}_${input.decision.toLowerCase()}`,
      fr.id,
      {},
    );
    return { ok: true, id: fr.id };
  });
}
