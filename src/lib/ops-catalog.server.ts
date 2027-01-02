// Server-only: the store's lists (customers, vendors, suppliers, products) and the reads the store
// screens show. Writes run through guardedWrite (module.operations, idempotency key, audit_log).
// Removing a record archives it, and only when no bill or procurement paper uses it. Bills and
// payments are in ops.server.ts.
import { and, asc, desc, eq, isNull, ne, sql } from "drizzle-orm";
import type { StaffIdentity } from "./auth.server";
import { getDb } from "./db/client.server";
import {
  auditLog,
  opsCsItems,
  opsCsQuotes,
  opsDealLines,
  opsDealPayments,
  opsDeals,
  opsFrLines,
  opsParties,
  opsPos,
  opsProducts,
  opsSuppliers,
} from "./db/schema";
import { serverPermsOf } from "./hr-store";
import { nextOpsId } from "./ops.server";
import {
  opsAuditText,
  partyProblem,
  productProblem,
  round2,
  supplierProblem,
  type Account,
  type OpsData,
  type Party,
  type PartyFields,
  type PartyKind,
  type Payee,
  type ProductFields,
  type SupplierFields,
} from "./ops-rules";
import { allowed, guardedWrite, refuse, type Tx, type WriteResult } from "./staff-write.server";

const PERM = "module.operations" as const;
const AUDIT_ROWS = 1000;

/** One list is changed by one person at a time, so "already saved" checks cannot both pass. */
const lockList = (tx: Tx, list: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`ops:list:${list}`}))`);

/** Removing needs the delete permission, and accountants never remove records. */
export function mayRemove(role: string) {
  const perms = serverPermsOf(role as Parameters<typeof serverPermsOf>[0]);
  if (role === "accountant" || !perms.includes("finance.delete"))
    refuse("You do not have permission to delete accounts records");
}

const found = async (query: PromiseLike<unknown[]>) => (await query).length > 0;

// ---------- Customers and vendors ----------

export function saveParty(
  input: PartyFields & { kind: PartyKind; id?: string | undefined; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(identity, PERM, input.idempotencyKey, "ops.party", input, async (tx) => {
    const problem = partyProblem(input.kind, input);
    if (problem) refuse(problem);
    await lockList(tx, "parties");
    const fields = {
      name: input.name.trim(),
      mobile: input.mobile,
      address: input.address.trim(),
      deliveryAddress: input.deliveryAddress.trim(),
      whatsapp: input.whatsapp.trim(),
      district: input.district.trim(),
      email: input.email.trim(),
      policeStation: input.policeStation.trim(),
      notes: input.notes.trim(),
    };
    const clash = tx
      .select({ id: opsParties.id })
      .from(opsParties)
      .where(
        and(
          eq(opsParties.kind, input.kind),
          eq(opsParties.mobile, fields.mobile),
          isNull(opsParties.archivedAt),
          ne(opsParties.id, input.id ?? ""),
        ),
      );
    if (await found(clash)) refuse("This mobile number is already saved");
    const word = input.kind.toLowerCase();
    if (input.id) {
      const done = await tx
        .update(opsParties)
        .set({ ...fields, updatedAt: new Date() })
        .where(
          and(
            eq(opsParties.id, input.id),
            eq(opsParties.kind, input.kind),
            isNull(opsParties.archivedAt),
          ),
        )
        .returning({ id: opsParties.id });
      if (!done.length) refuse("Record not found");
      return { id: input.id, action: `ops.${word}_updated`, entity: "ops", details: fields };
    }
    const id = await nextOpsId(tx, input.kind === "Customer" ? "CU" : "VN", "parties");
    await tx.insert(opsParties).values({ id, kind: input.kind, ...fields });
    return { id, action: `ops.${word}_added`, entity: "ops", details: { name: fields.name } };
  });
}

export function archiveParty(
  input: { id: string; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "ops.party.archive",
    input,
    async (tx, by, role) => {
      mayRemove(role);
      // Row lock: a bill being written for this party holds a share lock, so one of the two waits.
      const [row] = await tx
        .select({ name: opsParties.name, kind: opsParties.kind })
        .from(opsParties)
        .where(and(eq(opsParties.id, input.id), isNull(opsParties.archivedAt)))
        .for("update");
      if (!row) refuse("Record not found");
      const bills = tx
        .select({ id: opsDeals.id })
        .from(opsDeals)
        .where(eq(opsDeals.partyId, input.id))
        .limit(1);
      if (await found(bills)) refuse("Used in a sale or purchase — cannot delete");
      await tx
        .update(opsParties)
        .set({ archivedAt: new Date(), archivedBy: by })
        .where(eq(opsParties.id, input.id));
      return {
        id: input.id,
        action: `ops.${row.kind.toLowerCase()}_removed`,
        entity: "ops",
        details: { name: row.name },
      };
    },
  );
}

// ---------- Suppliers ----------

export function saveSupplier(
  input: SupplierFields & { id?: string | undefined; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(identity, PERM, input.idempotencyKey, "ops.supplier", input, async (tx) => {
    const problem = supplierProblem(input);
    if (problem) refuse(problem);
    await lockList(tx, "suppliers");
    const fields = {
      category: input.category.trim(),
      name: input.name.trim(),
      phone: input.phone,
      email: input.email.trim(),
      location: input.location.trim(),
      poc: input.poc.trim(),
      pocPhone: input.pocPhone,
    };
    const clash = tx
      .select({ id: opsSuppliers.id })
      .from(opsSuppliers)
      .where(
        and(
          sql`lower(${opsSuppliers.name}) = lower(${fields.name})`,
          isNull(opsSuppliers.archivedAt),
          ne(opsSuppliers.id, input.id ?? ""),
        ),
      );
    if (await found(clash)) refuse("This supplier already exists");
    if (input.id) {
      const done = await tx
        .update(opsSuppliers)
        .set({ ...fields, updatedAt: new Date() })
        .where(and(eq(opsSuppliers.id, input.id), isNull(opsSuppliers.archivedAt)))
        .returning({ id: opsSuppliers.id });
      if (!done.length) refuse("Record not found");
      return { id: input.id, action: "ops.supplier_updated", entity: "ops", details: fields };
    }
    const id = await nextOpsId(tx, "SU", "suppliers");
    await tx.insert(opsSuppliers).values({ id, ...fields });
    return { id, action: "ops.supplier_added", entity: "ops", details: { name: fields.name } };
  });
}

/** Suppliers quoted in a CS, PO or FR/SP stay for the audit trail. */
export function archiveSupplier(
  input: { id: string; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "ops.supplier.archive",
    input,
    async (tx, by, role) => {
      mayRemove(role);
      const [row] = await tx
        .select({ name: opsSuppliers.name })
        .from(opsSuppliers)
        .where(and(eq(opsSuppliers.id, input.id), isNull(opsSuppliers.archivedAt)))
        .for("update");
      if (!row) refuse("Record not found");
      const papers = [
        tx
          .select({ id: opsCsQuotes.csId })
          .from(opsCsQuotes)
          .where(eq(opsCsQuotes.supplierId, input.id))
          .limit(1),
        tx
          .select({ id: opsCsItems.csId })
          .from(opsCsItems)
          .where(eq(opsCsItems.chosenSupplierId, input.id))
          .limit(1),
        tx.select({ id: opsPos.id }).from(opsPos).where(eq(opsPos.supplierId, input.id)).limit(1),
        tx
          .select({ id: opsFrLines.frId })
          .from(opsFrLines)
          .where(eq(opsFrLines.supplierId, input.id))
          .limit(1),
      ];
      for (const paper of papers)
        if (await found(paper)) refuse("Used in a CS, PO or payment — cannot delete");
      await tx
        .update(opsSuppliers)
        .set({ archivedAt: new Date(), archivedBy: by })
        .where(eq(opsSuppliers.id, input.id));
      return {
        id: input.id,
        action: "ops.supplier_removed",
        entity: "ops",
        details: { name: row.name },
      };
    },
  );
}

// ---------- Products ----------

/** Name, description, selling price and re-order level. Stock and buying price change only by bills. */
export function saveProduct(
  input: ProductFields & { id?: string | undefined; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(identity, PERM, input.idempotencyKey, "ops.product", input, async (tx) => {
    const problem = productProblem(input);
    if (problem) refuse(problem);
    await lockList(tx, "products");
    const fields = {
      name: input.name.trim(),
      description: input.description.trim(),
      sell: String(round2(input.sell)),
      reorder: input.reorder,
    };
    const clash = tx
      .select({ id: opsProducts.id })
      .from(opsProducts)
      .where(
        and(
          sql`lower(${opsProducts.name}) = lower(${fields.name})`,
          isNull(opsProducts.archivedAt),
          ne(opsProducts.id, input.id ?? ""),
        ),
      );
    if (await found(clash)) refuse("This product already exists");
    if (input.id) {
      const done = await tx
        .update(opsProducts)
        .set({ ...fields, updatedAt: new Date() })
        .where(and(eq(opsProducts.id, input.id), isNull(opsProducts.archivedAt)))
        .returning({ id: opsProducts.id });
      if (!done.length) refuse("Product not found");
      return { id: input.id, action: "ops.product_updated", entity: "ops", details: fields };
    }
    const id = await nextOpsId(tx, "PR", "products");
    await tx.insert(opsProducts).values({ id, ...fields });
    return { id, action: "ops.product_added", entity: "ops", details: { name: fields.name } };
  });
}

/** Only a product never sold or bought and with no stock can be removed, so history stays whole. */
export function archiveProduct(
  input: { id: string; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "ops.product.archive",
    input,
    async (tx, by, role) => {
      mayRemove(role);
      // The same row lock a bill takes, so the stock cannot change under this check.
      const [row] = await tx
        .select({ name: opsProducts.name, qty: opsProducts.qty })
        .from(opsProducts)
        .where(and(eq(opsProducts.id, input.id), isNull(opsProducts.archivedAt)))
        .for("update");
      if (!row) refuse("Product not found");
      const lines = tx
        .select({ id: opsDealLines.dealId })
        .from(opsDealLines)
        .where(eq(opsDealLines.productId, input.id))
        .limit(1);
      if (await found(lines)) refuse("Used in a sale or purchase — cannot delete");
      if (row.qty > 0) refuse("Product still has stock — cannot delete");
      await tx
        .update(opsProducts)
        .set({ archivedAt: new Date(), archivedBy: by })
        .where(eq(opsProducts.id, input.id));
      return {
        id: input.id,
        action: "ops.product_removed",
        entity: "ops",
        details: { name: row.name },
      };
    },
  );
}

// ---------- Reads ----------

const party = (r: typeof opsParties.$inferSelect): Party => ({
  id: r.id,
  name: r.name,
  address: r.address,
  deliveryAddress: r.deliveryAddress,
  mobile: r.mobile,
  whatsapp: r.whatsapp,
  district: r.district,
  email: r.email,
  policeStation: r.policeStation,
  notes: r.notes,
});

const liveParties = () =>
  getDb()
    .db.select()
    .from(opsParties)
    .where(isNull(opsParties.archivedAt))
    .orderBy(desc(opsParties.createdAt), desc(opsParties.id));
const liveSuppliers = () =>
  getDb()
    .db.select()
    .from(opsSuppliers)
    .where(isNull(opsSuppliers.archivedAt))
    .orderBy(asc(opsSuppliers.name));

/** Everything the store screens show. Null for anyone without Store & Operations access. */
export async function opsData(identity: StaffIdentity): Promise<OpsData | null> {
  if (!(await allowed(identity, PERM))) return null;
  const { db } = getDb();
  const parties = await liveParties();
  const suppliers = await liveSuppliers();
  const products = await db
    .select()
    .from(opsProducts)
    .where(isNull(opsProducts.archivedAt))
    .orderBy(asc(opsProducts.name));
  const deals = await db
    .select()
    .from(opsDeals)
    .orderBy(desc(opsDeals.createdAt), desc(opsDeals.id));
  const lines = await db
    .select()
    .from(opsDealLines)
    .orderBy(asc(opsDealLines.dealId), asc(opsDealLines.lineNo));
  const payments = await db.select().from(opsDealPayments).orderBy(asc(opsDealPayments.createdAt));
  const audit = await db
    .select()
    .from(auditLog)
    .where(eq(auditLog.entity, "ops"))
    .orderBy(desc(auditLog.id))
    .limit(AUDIT_ROWS);
  return {
    customers: parties.filter((p) => p.kind === "Customer").map(party),
    vendors: parties.filter((p) => p.kind === "Vendor").map(party),
    suppliers: suppliers.map((s) => ({
      id: s.id,
      category: s.category,
      name: s.name,
      phone: s.phone,
      email: s.email,
      location: s.location,
      poc: s.poc,
      pocPhone: s.pocPhone,
    })),
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      qty: p.qty,
      buy: Number(p.buy),
      sell: Number(p.sell),
      reorder: p.reorder,
    })),
    deals: deals.map((d) => ({
      id: d.id,
      kind: d.kind as "Sale" | "Purchase",
      partyId: d.partyId,
      date: d.day,
      lines: lines
        .filter((l) => l.dealId === d.id)
        .map((l) => ({
          productId: l.productId,
          description: l.description,
          qty: l.qty,
          price: Number(l.price),
          discount: Number(l.discount),
        })),
      extraDiscount: Number(d.extraDiscount),
      discType: d.discType as "৳" | "%",
      account: d.account as Account,
      byId: d.byId,
      payments: payments
        .filter((p) => p.dealId === d.id)
        .map((p) => ({ date: p.day, amount: Number(p.amount) })),
    })),
    audit: audit.map((a) => ({
      at: a.at.toISOString(),
      byId: a.actorId ?? "",
      action: opsAuditText(a.action, (a.details ?? {}) as Record<string, unknown>),
      ref: a.entityId ?? "",
    })),
  };
}

/** Names and phones of saved suppliers and vendors, for the Finance purchase-bill form. */
export async function listPayees(identity: StaffIdentity): Promise<Payee[] | null> {
  if (!(await allowed(identity, "module.finance"))) return null;
  const suppliers = await liveSuppliers();
  const vendors = (await liveParties()).filter((p) => p.kind === "Vendor");
  return [
    ...suppliers.map((s) => ({ id: s.id, name: s.name, phone: s.phone })),
    ...vendors.map((v) => ({ id: v.id, name: v.name, phone: v.mobile })),
  ];
}
