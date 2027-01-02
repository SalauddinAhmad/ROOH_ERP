// Server-only: the procurement chain, requisition → CS → PO → FR → SP, and the reads its screens
// show. Every write runs in one transaction with the row it decides on locked first, so two people
// cannot both order, fund or pay the same thing. Supplier, quantities and prices of an order come
// from the approved CS, and the payee of a payment is the order's supplier, never the browser's word.
// Money moves only when a supplier payment is approved, as Pending entries for Finance.
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { StaffIdentity } from "./auth.server";
import { today } from "./dates";
import { getDb } from "./db/client.server";
import {
  employees,
  financeSettings,
  opsCs,
  opsCsItems,
  opsCsQuotes,
  opsFrLines,
  opsFrs,
  opsPoLines,
  opsPos,
  opsRequisitionLines,
  opsRequisitions,
  opsSuppliers,
} from "./db/schema";
import { approvalProblem, DEFAULT_APPROVAL_LIMIT } from "./finance-controls-rules";
import {
  audit,
  dayProblem,
  DAY_RE,
  fail,
  fingerprintOf,
  loadActor,
  lockKey,
  MoneyRefused,
  nextOpsId,
  postPendingMoney,
  refusedMoney,
  replayOf,
  type OpsResult,
  type Tx,
  badValue,
} from "./ops.server";
import {
  chairmanProblem,
  csItemsProblem,
  csStepProblem,
  frProblem,
  frTotal,
  makerCheckerProblem,
  poLinesFromCs,
  poStepProblem,
  poTotal,
  round2,
  spProblem,
  unorderedSuppliers,
  type CsItem,
  type ProcurementData,
} from "./ops-rules";
import { allowed } from "./staff-write.server";

const NO_ACCESS = "You do not have permission for this store action";
type Decision = "Approved" | "Rejected";

// ---------- Requisition ----------

export interface RequisitionInput {
  type: "Academic" | "Admin";
  designation: string;
  campus: string;
  location: string;
  priority: "Urgent" | "Regular";
  expected: string;
  docName?: string | undefined;
  lines: { item: string; description: string; qty: number; unit: string }[];
  idempotencyKey: string;
}

export async function createRequisition(
  input: RequisitionInput,
  identity: StaffIdentity,
): Promise<OpsResult> {
  const { db } = getDb();
  const run = db.transaction(async (tx): Promise<OpsResult> => {
    const actor = await loadActor(tx, identity);
    if (!actor) return fail(NO_ACCESS);
    const key = `mr:${input.idempotencyKey}`;
    await lockKey(tx, key);
    const fp = fingerprintOf({ ...input, idempotencyKey: undefined });
    const [prior] = await tx
      .select({ id: opsRequisitions.id, fingerprint: opsRequisitions.fingerprint })
      .from(opsRequisitions)
      .where(eq(opsRequisitions.idempotencyKey, key));
    const replay = replayOf(prior, fp);
    if (replay) return replay;

    if (!input.location.trim()) return fail("Location is required");
    if (!DAY_RE.test(input.expected) || input.expected < today())
      return fail("Expected date cannot be in the past");
    if (!input.lines.length) return fail("Add at least one item");
    for (const l of input.lines) {
      if (!l.item.trim()) return fail("Each item needs a name");
      if (!Number.isInteger(l.qty) || l.qty <= 0)
        return fail("Quantity must be a whole number above 0");
    }

    // The requester is the signed-in person, whatever name a browser might send.
    const [person] = await tx
      .select({ name: employees.name })
      .from(employees)
      .where(eq(employees.employeeId, actor.employeeId));
    const id = await nextOpsId(tx, "MR", "requisitions");
    await tx.insert(opsRequisitions).values({
      id,
      type: input.type,
      requester: person?.name ?? actor.employeeId,
      designation: input.designation,
      campus: input.campus,
      location: input.location.trim(),
      priority: input.priority,
      expected: input.expected,
      docName: input.docName ?? "",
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
  return run.catch(badValue);
}

/** Approve or reject a requisition. The Chairman decides, and never one they raised. */
export async function decideRequisition(
  input: { id: string; decision: Decision },
  identity: StaffIdentity,
): Promise<OpsResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return fail(NO_ACCESS);
    const [req] = await tx
      .select()
      .from(opsRequisitions)
      .where(eq(opsRequisitions.id, input.id))
      .for("update");
    if (!req) return fail("Requisition not found");
    const refused = chairmanProblem(actor.role);
    if (refused) return fail(refused);
    if (req.status === input.decision) return { ok: true, id: req.id, replayed: true };
    if (req.status !== "Pending") return fail("Only a pending requisition can be decided");
    const sod = makerCheckerProblem(req.byId, actor.employeeId);
    if (sod) return fail(sod);
    await tx
      .update(opsRequisitions)
      .set({ status: input.decision, checkedBy: actor.employeeId, updatedAt: new Date() })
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

// ---------- Comparative statement ----------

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

/** Quotes for an approved requisition, item by item in the requisition's own order. */
export async function createCs(input: CsInput, identity: StaffIdentity): Promise<OpsResult> {
  const { db } = getDb();
  const run = db.transaction(async (tx): Promise<OpsResult> => {
    const actor = await loadActor(tx, identity);
    if (!actor) return fail(NO_ACCESS);
    const key = `cs:${input.idempotencyKey}`;
    await lockKey(tx, key);
    const fp = fingerprintOf({ ...input, idempotencyKey: undefined });
    const [prior] = await tx
      .select({ id: opsCs.id, fingerprint: opsCs.fingerprint })
      .from(opsCs)
      .where(eq(opsCs.idempotencyKey, key));
    const replay = replayOf(prior, fp);
    if (replay) return replay;

    // Locked before the status check: only one CS can be open for a requisition.
    const [req] = await tx
      .select()
      .from(opsRequisitions)
      .where(eq(opsRequisitions.id, input.reqId))
      .for("update");
    const stepErr = csStepProblem(req?.status);
    if (stepErr) return fail(stepErr);

    const asked = await tx
      .select()
      .from(opsRequisitionLines)
      .where(eq(opsRequisitionLines.reqId, input.reqId))
      .orderBy(asc(opsRequisitionLines.lineNo));
    const same =
      asked.length === input.items.length &&
      asked.every((l, i) => input.items[i]?.item === l.item && input.items[i]?.qty === l.qty);
    if (!same) return fail("The items must be the ones on the requisition");

    const problem = csItemsProblem(input.items);
    if (problem) return fail(problem);

    const supplierIds = [
      ...new Set(input.items.flatMap((it) => it.quotes.map((q) => q.supplierId))),
    ];
    // Share lock: a supplier being quoted cannot be removed meanwhile.
    const known = await tx
      .select({ id: opsSuppliers.id })
      .from(opsSuppliers)
      .where(and(isNull(opsSuppliers.archivedAt), inArray(opsSuppliers.id, supplierIds)))
      .for("share");
    if (known.length !== supplierIds.length) return fail("A supplier was not found");

    const csId = await nextOpsId(tx, "CS", "cs");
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
      const line = asked[i]!;
      await tx.insert(opsCsItems).values({
        csId,
        itemNo,
        item: line.item,
        description: line.description,
        qty: line.qty,
        unit: line.unit,
        chosenSupplierId: it.chosenSupplierId,
      });
      for (const [j, q] of it.quotes.entries()) {
        await tx.insert(opsCsQuotes).values({
          csId,
          itemNo,
          quoteNo: j + 1,
          supplierId: q.supplierId,
          brand: q.brand,
          price: String(round2(q.price)),
          delivery: q.delivery,
        });
      }
    }
    await tx
      .update(opsRequisitions)
      .set({ status: "CS Done", updatedAt: new Date() })
      .where(eq(opsRequisitions.id, input.reqId));
    await audit(tx, actor.employeeId, "ops.cs_created", csId, { reqId: input.reqId });
    return { ok: true, id: csId };
  });
  return run.catch(badValue);
}

/** Approve or reject a CS. Rejecting returns its requisition to Approved so it can be quoted again. */
export async function decideCs(
  input: { id: string; decision: Decision },
  identity: StaffIdentity,
): Promise<OpsResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return fail(NO_ACCESS);
    const [cs] = await tx.select().from(opsCs).where(eq(opsCs.id, input.id)).for("update");
    if (!cs) return fail("Comparative statement not found");
    const refused = chairmanProblem(actor.role);
    if (refused) return fail(refused);
    if (cs.status === input.decision) return { ok: true, id: cs.id, replayed: true };
    if (cs.status !== "Pending") return fail("Only a pending CS can be decided");
    const sod = makerCheckerProblem(cs.byId, actor.employeeId);
    if (sod) return fail(sod);
    await tx.select().from(opsRequisitions).where(eq(opsRequisitions.id, cs.reqId)).for("update");
    await tx
      .update(opsCs)
      .set({ status: input.decision, checkedBy: actor.employeeId, updatedAt: new Date() })
      .where(eq(opsCs.id, cs.id));
    if (input.decision === "Rejected") {
      await tx
        .update(opsRequisitions)
        .set({ status: "Approved", updatedAt: new Date() })
        .where(eq(opsRequisitions.id, cs.reqId));
    }
    await audit(tx, actor.employeeId, `ops.cs_${input.decision.toLowerCase()}`, cs.id, {});
    return { ok: true, id: cs.id };
  });
}

/** The items of one CS with their quotes, in the words the screens and the rules use. */
async function csItems(tx: Tx, csId: string): Promise<CsItem[]> {
  const items = await tx
    .select()
    .from(opsCsItems)
    .where(eq(opsCsItems.csId, csId))
    .orderBy(asc(opsCsItems.itemNo));
  const quotes = await tx
    .select()
    .from(opsCsQuotes)
    .where(eq(opsCsQuotes.csId, csId))
    .orderBy(asc(opsCsQuotes.quoteNo));
  return items.map((it) => ({
    item: it.item,
    description: it.description,
    qty: it.qty,
    unit: it.unit,
    chosen: it.chosenSupplierId,
    quotes: quotes
      .filter((q) => q.itemNo === it.itemNo)
      .map((q) => ({
        supplierId: q.supplierId,
        brand: q.brand,
        price: Number(q.price),
        delivery: q.delivery,
      })),
  }));
}

// ---------- Purchase / work order ----------

export interface PoInput {
  csId: string;
  type: "Purchase Order" | "Work Order";
  supplierId: string;
  location: string;
  startDate: string;
  endDate: string;
  vatPct: number;
  taxPct: number;
  terms: string;
  idempotencyKey: string;
}

/**
 * Issues one supplier's order from an approved CS. The lines are the items chosen for that supplier
 * at the quoted price. The requisition becomes Ordered once every chosen supplier has an order.
 */
export async function createPo(input: PoInput, identity: StaffIdentity): Promise<OpsResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return fail(NO_ACCESS);
    const key = `po:${input.idempotencyKey}`;
    await lockKey(tx, key);
    const fp = fingerprintOf({ ...input, idempotencyKey: undefined });
    const [prior] = await tx
      .select({ id: opsPos.id, fingerprint: opsPos.fingerprint })
      .from(opsPos)
      .where(eq(opsPos.idempotencyKey, key));
    const replay = replayOf(prior, fp);
    if (replay) return replay;

    // The CS lock makes "no order yet for this supplier" hold until this order is written.
    const [cs] = await tx.select().from(opsCs).where(eq(opsCs.id, input.csId)).for("update");
    if (!cs) return fail("Comparative statement not found");
    const [req] = await tx
      .select()
      .from(opsRequisitions)
      .where(eq(opsRequisitions.id, cs.reqId))
      .for("update");
    if (!req) return fail("Requisition not found");
    const items = await csItems(tx, cs.id);
    const ordered = (
      await tx.select({ id: opsPos.supplierId }).from(opsPos).where(eq(opsPos.csId, cs.id))
    ).map((p) => p.id);
    const stepErr = poStepProblem({
      csStatus: cs.status,
      supplierId: input.supplierId,
      chosenSupplierIds: items.map((i) => i.chosen),
      orderedSupplierIds: ordered,
    });
    if (stepErr) return fail(stepErr);
    if (!(input.vatPct >= 0 && input.vatPct <= 50) || !(input.taxPct >= 0 && input.taxPct <= 50))
      return fail("VAT and tax must be between 0% and 50%");
    if (input.endDate < input.startDate) return fail("End date cannot be before the start date");

    const [supplier] = await tx
      .select({ phone: opsSuppliers.phone, poc: opsSuppliers.poc })
      .from(opsSuppliers)
      .where(eq(opsSuppliers.id, input.supplierId));
    const poId = await nextOpsId(tx, "PO", "pos");
    await tx.insert(opsPos).values({
      id: poId,
      type: input.type,
      day: today(),
      csId: cs.id,
      reqId: cs.reqId,
      supplierId: input.supplierId,
      location: input.location.trim(),
      contact: supplier?.phone ?? "",
      poc: supplier?.poc ?? "",
      startDate: input.startDate,
      endDate: input.endDate,
      vatPct: String(input.vatPct),
      taxPct: String(input.taxPct),
      terms: input.terms.trim(),
      status: "Open",
      fingerprint: fp,
      idempotencyKey: key,
      byId: actor.employeeId,
    });
    const lines = poLinesFromCs(items, input.supplierId);
    for (const [i, l] of lines.entries()) {
      await tx.insert(opsPoLines).values({
        poId,
        lineNo: i + 1,
        item: l.item,
        description: l.description,
        brand: l.brand,
        qty: l.qty,
        amount: String(l.amount),
      });
    }
    if (!unorderedSuppliers(items, [...ordered, input.supplierId]).length) {
      await tx
        .update(opsRequisitions)
        .set({ status: "Ordered", updatedAt: new Date() })
        .where(eq(opsRequisitions.id, cs.reqId));
    }
    await audit(tx, actor.employeeId, "ops.po_issued", poId, {
      csId: cs.id,
      total: poTotal({ lines, vatPct: input.vatPct, taxPct: input.taxPct }),
    });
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
    if (!actor) return fail(NO_ACCESS);
    const [po] = await tx.select().from(opsPos).where(eq(opsPos.id, input.id)).for("update");
    if (!po) return fail("Purchase order not found");
    if (po.status === "Received") return { ok: true, id: po.id, replayed: true };
    if (po.status !== "Open") return fail("Only an open purchase order can be received");
    await tx
      .update(opsPos)
      .set({ status: "Received", updatedAt: new Date() })
      .where(eq(opsPos.id, po.id));
    await audit(tx, actor.employeeId, "ops.po_received", po.id, {});
    return { ok: true, id: po.id };
  });
}

// ---------- Fund requisition and supplier payment ----------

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
    if (!actor) return fail(NO_ACCESS);
    const key = `fr:${input.idempotencyKey}`;
    await lockKey(tx, key);
    const fp = fingerprintOf({ ...input, idempotencyKey: undefined });
    const [prior] = await tx
      .select({ id: opsFrs.id, fingerprint: opsFrs.fingerprint })
      .from(opsFrs)
      .where(eq(opsFrs.idempotencyKey, key));
    const replay = replayOf(prior, fp);
    if (replay) return replay;

    // Locked before the FR sum: two requests cannot both use the room left on the order.
    const [po] = await tx.select().from(opsPos).where(eq(opsPos.id, input.poId)).for("update");
    if (!po) return fail("Create a purchase order before a fund requisition");
    const poLines = await tx
      .select({ item: opsPoLines.item, amount: opsPoLines.amount })
      .from(opsPoLines)
      .where(eq(opsPoLines.poId, po.id));
    const [sumRow] = await tx
      .select({ total: sql<string>`coalesce(sum(${opsFrLines.amount}), 0)` })
      .from(opsFrLines)
      .innerJoin(opsFrs, eq(opsFrs.id, opsFrLines.frId))
      .where(
        and(eq(opsFrs.poId, po.id), eq(opsFrs.kind, "FR"), sql`${opsFrs.status} <> 'Rejected'`),
      );
    if (!input.lines.length || input.lines.some((l) => !(l.amount > 0)))
      return fail("Amount must be more than 0");
    if (input.lines.some((l) => !poLines.some((p) => p.item === l.item)))
      return fail("Each line must be an item on the order");
    const total = frTotal({ lines: input.lines });
    const problem = frProblem({
      poFound: true,
      alreadyRequested: Number(sumRow?.total ?? 0),
      total,
      poTotal: poTotal({
        lines: poLines.map((l) => ({ amount: Number(l.amount) })),
        vatPct: Number(po.vatPct),
        taxPct: Number(po.taxPct),
      }),
    });
    if (problem) return fail(problem);
    const dayErr = await dayProblem(tx, today());
    if (dayErr) return fail(dayErr);

    const frId = await nextOpsId(tx, "FR", "frs");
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

/**
 * Supplier payment against an approved FR. Refused until goods are received, only up to the FR
 * amount, and only to the supplier of the order.
 */
export async function createSp(input: SpInput, identity: StaffIdentity): Promise<OpsResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await loadActor(tx, identity);
    if (!actor) return fail(NO_ACCESS);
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
    if (!input.lines.length || input.lines.some((l) => !(l.amount > 0)))
      return fail("Amount must be more than 0");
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
    if (!po) return fail("Purchase order not found");
    if (input.lines.some((l) => l.supplierId !== po.supplierId))
      return fail("Payment must go to the supplier of the order");
    const dayErr = await dayProblem(tx, today());
    if (dayErr) return fail(dayErr);

    const spId = await nextOpsId(tx, "SP", "frs");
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
        supplierId: po.supplierId,
        mop: l.mop,
        amount: String(round2(l.amount)),
        remark: l.remark,
      });
    }
    await audit(tx, actor.employeeId, "ops.sp_raised", spId, { frId: fr.id, total });
    return { ok: true, id: spId };
  });
}

/** One Pending expense per line of an approved supplier payment, paid to the order's supplier. */
async function postSpMoney(tx: Tx, sp: typeof opsFrs.$inferSelect, approverId: string) {
  const lines = await tx
    .select()
    .from(opsFrLines)
    .where(eq(opsFrLines.frId, sp.id))
    .orderBy(asc(opsFrLines.lineNo));
  for (const l of lines) {
    const [supplier] = await tx
      .select({ name: opsSuppliers.name })
      .from(opsSuppliers)
      .where(eq(opsSuppliers.id, l.supplierId));
    const problem = await postPendingMoney(tx, {
      key: `ops-sp:${sp.id}:${l.lineNo}`,
      kind: "expense",
      day: today(),
      account: l.mop === "CASH" ? "Cash" : "Bank",
      head: "Procurement",
      description: `${sp.id} · ${l.item}`,
      amount: Number(l.amount),
      campus: l.campus,
      payee: supplier?.name ?? l.supplierId,
      expenseType: sp.poId ?? "Supplier payment",
      byId: approverId,
    });
    // Thrown, not returned: lines already posted must roll back with this one.
    if (problem) throw new MoneyRefused(problem);
  }
}

/**
 * Decides an FR or SP, both the Super Admin's decision. An FR moves no money. Approving an SP posts
 * one Pending expense per line for Finance to approve; neither the person who raised the SP nor its
 * approver may approve that entry. Nobody decides their own.
 */
export async function decideFr(
  input: { id: string; decision: Decision },
  identity: StaffIdentity,
): Promise<OpsResult> {
  const { db } = getDb();
  const run = db.transaction(async (tx): Promise<OpsResult> => {
    const actor = await loadActor(tx, identity);
    if (!actor) return fail(NO_ACCESS);
    const [fr] = await tx.select().from(opsFrs).where(eq(opsFrs.id, input.id)).for("update");
    if (!fr) return fail("Request not found");
    if (fr.kind === "FR") {
      const refused = chairmanProblem(actor.role);
      if (refused) return fail(refused);
    } else if (!actor.perms.includes("finance.approve"))
      return fail("Only Finance can decide a supplier payment");
    if (fr.status === input.decision) return { ok: true, id: fr.id, replayed: true };
    if (fr.status !== "Pending") return fail("Only a pending request can be decided");
    const sod = makerCheckerProblem(fr.byId, actor.employeeId);
    if (sod) return fail(sod);
    // Supplier payments stay with the Super Admin, as before the server move; widening it is the
    // owner's decision.
    if (fr.kind === "SP" && actor.role !== "super_admin")
      return fail("Only the Super Admin can decide a supplier payment");

    if (input.decision === "Approved" && fr.kind === "SP") {
      if (!actor.perms.includes("finance.entry"))
        return fail("Only Finance can approve a supplier payment");
      const [setting] = await tx
        .select({ approvalLimit: financeSettings.approvalLimit })
        .from(financeSettings)
        .where(eq(financeSettings.id, 1));
      const limit = setting ? Number(setting.approvalLimit) : DEFAULT_APPROVAL_LIMIT;
      const amounts = await tx
        .select({ amount: opsFrLines.amount })
        .from(opsFrLines)
        .where(eq(opsFrLines.frId, fr.id));
      const total = frTotal({ lines: amounts.map((l) => ({ amount: Number(l.amount) })) });
      const limitErr = approvalProblem(actor, total, limit);
      if (limitErr) return fail(limitErr);
      await postSpMoney(tx, fr, actor.employeeId);
    }

    await tx
      .update(opsFrs)
      .set({ status: input.decision, checkedBy: actor.employeeId, updatedAt: new Date() })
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
  return run.catch(refusedMoney);
}

// ---------- Reads ----------

/** Every procurement paper, newest first. Null for anyone without Store & Operations access. */
export async function procurementData(identity: StaffIdentity): Promise<ProcurementData | null> {
  if (!(await allowed(identity, "module.operations"))) return null;
  const { db } = getDb();
  const reqs = await db
    .select()
    .from(opsRequisitions)
    .orderBy(desc(opsRequisitions.createdAt), desc(opsRequisitions.id));
  const reqLines = await db
    .select()
    .from(opsRequisitionLines)
    .orderBy(asc(opsRequisitionLines.lineNo));
  const cs = await db.select().from(opsCs).orderBy(desc(opsCs.createdAt), desc(opsCs.id));
  const items = await db.select().from(opsCsItems).orderBy(asc(opsCsItems.itemNo));
  const quotes = await db.select().from(opsCsQuotes).orderBy(asc(opsCsQuotes.quoteNo));
  const pos = await db.select().from(opsPos).orderBy(desc(opsPos.createdAt), desc(opsPos.id));
  const poLines = await db.select().from(opsPoLines).orderBy(asc(opsPoLines.lineNo));
  const frs = await db.select().from(opsFrs).orderBy(desc(opsFrs.createdAt), desc(opsFrs.id));
  const frLines = await db.select().from(opsFrLines).orderBy(asc(opsFrLines.lineNo));
  return {
    requisitions: reqs.map((r) => ({
      id: r.id,
      type: r.type as "Academic" | "Admin",
      requester: r.requester,
      designation: r.designation,
      campus: r.campus,
      location: r.location,
      priority: r.priority as "Urgent" | "Regular",
      expected: r.expected,
      docName: r.docName,
      status: r.status as ProcurementData["requisitions"][number]["status"],
      createdOn: r.createdOn,
      byId: r.byId,
      checkedBy: r.checkedBy ?? "",
      lines: reqLines
        .filter((l) => l.reqId === r.id)
        .map((l) => ({ item: l.item, description: l.description, qty: l.qty, unit: l.unit })),
    })),
    cs: cs.map((c) => ({
      id: c.id,
      reqId: c.reqId,
      date: c.day,
      status: c.status as "Pending" | "Approved" | "Rejected",
      byId: c.byId,
      checkedBy: c.checkedBy ?? "",
      items: items
        .filter((it) => it.csId === c.id)
        .map((it) => ({
          item: it.item,
          description: it.description,
          qty: it.qty,
          unit: it.unit,
          chosen: it.chosenSupplierId,
          quotes: quotes
            .filter((q) => q.csId === c.id && q.itemNo === it.itemNo)
            .map((q) => ({
              supplierId: q.supplierId,
              brand: q.brand,
              price: Number(q.price),
              delivery: q.delivery,
            })),
        })),
    })),
    pos: pos.map((p) => ({
      id: p.id,
      type: p.type as "Purchase Order" | "Work Order",
      date: p.day,
      csId: p.csId,
      reqId: p.reqId,
      supplierId: p.supplierId,
      location: p.location,
      contact: p.contact,
      poc: p.poc,
      start: p.startDate,
      end: p.endDate,
      vatPct: Number(p.vatPct),
      taxPct: Number(p.taxPct),
      terms: p.terms,
      status: p.status as "Open" | "Received" | "Closed",
      byId: p.byId,
      lines: poLines
        .filter((l) => l.poId === p.id)
        .map((l) => ({
          item: l.item,
          description: l.description,
          brand: l.brand,
          qty: l.qty,
          amount: Number(l.amount),
        })),
    })),
    frs: frs.map((f) => ({
      id: f.id,
      kind: f.kind as "FR" | "SP",
      reqId: f.reqId,
      poId: f.poId ?? "",
      frId: f.frId ?? "",
      date: f.day,
      expected: f.expected,
      status: f.status as "Pending" | "Approved" | "Rejected",
      byId: f.byId,
      checkedBy: f.checkedBy ?? "",
      lines: frLines
        .filter((l) => l.frId === f.id)
        .map((l) => ({
          item: l.item,
          campus: l.campus,
          supplierId: l.supplierId,
          mop: l.mop as "CASH" | "CHEQUE",
          amount: Number(l.amount),
          remark: l.remark,
        })),
    })),
  };
}
