// Server-only: fee types and fee amounts (the price list). Money here is numeric(12,2) and never a float.
// Rules: a new fee type is approved by another person (maker ≠ checker), an accountant never approves,
// a type still used by an amount cannot be removed, and rows are archived, never erased.
// Callers must already be signed in (see fee-config.functions.ts).
import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, feeAmounts, feeTypes } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";

export type ConfigResult = { ok: true; id?: string } | { ok: false; message: string };
const deny = (message: string): { ok: false; message: string } => ({ ok: false, message });

export interface FeeTypeRow {
  id: string;
  name: string;
  approved: boolean;
  addedBy: string;
  approvedBy: string | null;
}
export interface FeeAmountRow {
  id: string;
  scope: "Global" | "Specific";
  branchId: string;
  typeName: string;
  className: string;
  description: string;
  amount: number;
  recurring: boolean;
  active: boolean;
}
export interface FeeAmountInput {
  id?: string | undefined;
  scope: "Global" | "Specific";
  branchId: string;
  typeName: string;
  className: string;
  description: string;
  amount: number;
  recurring: boolean;
  active: boolean;
}

const perms = (actor: StaffIdentity) => serverPermsOf(actor.role);
/** Price approval: needs finance.approve, and an accountant never approves (same rule as the screens). */
const canApprove = (actor: StaffIdentity) =>
  actor.role !== "accountant" && perms(actor).includes("finance.approve");

export async function loadFeeConfig(actor: StaffIdentity) {
  if (!perms(actor).includes("module.fees")) return deny("You do not have permission to view fees");
  const { db } = getDb();
  const types = await db
    .select()
    .from(feeTypes)
    .where(eq(feeTypes.archived, false))
    .orderBy(asc(feeTypes.name));
  const amounts = await db
    .select()
    .from(feeAmounts)
    .orderBy(asc(feeAmounts.typeName), asc(feeAmounts.className));
  return {
    ok: true as const,
    types: types.map((t): FeeTypeRow => ({
      id: t.id,
      name: t.name,
      approved: t.approved,
      addedBy: t.addedBy,
      approvedBy: t.approvedBy,
    })),
    amounts: amounts.map((a): FeeAmountRow => ({
      id: a.id,
      scope: a.scope as FeeAmountRow["scope"],
      branchId: a.branchId,
      typeName: a.typeName,
      className: a.className,
      description: a.description,
      amount: Number(a.amount),
      recurring: a.recurring,
      active: a.active,
    })),
  };
}

async function audit(
  tx: Pick<ReturnType<typeof getDb>["db"], "insert">,
  actor: StaffIdentity,
  action: string,
  entityId: string,
  details: Record<string, unknown>,
) {
  await tx.insert(auditLog).values({
    actorId: actor.employeeId,
    action,
    entity: "fee_config",
    entityId,
    details,
  });
}

export async function addFeeType(name: string, actor: StaffIdentity): Promise<ConfigResult> {
  if (!perms(actor).includes("module.fees"))
    return deny("You do not have permission to change fees");
  const clean = name.trim();
  if (clean.length < 2) return deny("Fee type name is too short");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [dup] = await tx
      .select({ id: feeTypes.id })
      .from(feeTypes)
      .where(and(eq(feeTypes.archived, false), sql`lower(${feeTypes.name}) = lower(${clean})`))
      .limit(1);
    if (dup) return deny("This fee type already exists");
    const id = `FT-${randomUUID().slice(0, 8).toUpperCase()}`;
    await tx
      .insert(feeTypes)
      .values({ id, name: clean, approved: false, addedBy: actor.employeeId });
    await audit(tx, actor, "fee_type.added", id, { name: clean });
    return { ok: true as const, id };
  });
}

/** The person who added a type cannot approve it. Approval is a separate act by another person. */
export async function approveFeeType(id: string, actor: StaffIdentity): Promise<ConfigResult> {
  if (!canApprove(actor)) return deny("You do not have approval permission");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(feeTypes).where(eq(feeTypes.id, id)).for("update");
    if (!row || row.archived || row.approved) return deny("Already approved or missing");
    if (row.addedBy === actor.employeeId)
      return deny("You added this — another person must approve it");
    await tx
      .update(feeTypes)
      .set({ approved: true, approvedBy: actor.employeeId, updatedAt: new Date() })
      .where(eq(feeTypes.id, id));
    await audit(tx, actor, "fee_type.approved", id, { name: row.name });
    return { ok: true as const, id };
  });
}

/** A type still used by any fee amount cannot be removed. The row is archived, not erased. */
export async function removeFeeType(id: string, actor: StaffIdentity): Promise<ConfigResult> {
  if (!perms(actor).includes("finance.delete") || actor.role === "accountant")
    return deny("You do not have permission to delete accounts records");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(feeTypes).where(eq(feeTypes.id, id)).for("update");
    if (!row || row.archived) return deny("Fee type not found");
    const [used] = await tx
      .select({ id: feeAmounts.id })
      .from(feeAmounts)
      .where(eq(feeAmounts.typeName, row.name))
      .limit(1);
    if (used) return deny("Fee amounts still use this type");
    await tx
      .update(feeTypes)
      .set({ archived: true, updatedAt: new Date() })
      .where(eq(feeTypes.id, id));
    await audit(tx, actor, "fee_type.archived", id, { name: row.name });
    return { ok: true as const, id };
  });
}

function checkAmount(input: FeeAmountInput): string | null {
  if (input.scope === "Specific" && !input.className) return "Select a class for a specific fee";
  if (!Number.isFinite(input.amount) || input.amount <= 0) return "Amount must be more than 0";
  if (input.amount > 9_999_999_999.99) return "Amount is too large";
  if (!input.typeName.trim()) return "Choose a fee type";
  return null;
}

export async function saveFeeAmount(
  input: FeeAmountInput,
  actor: StaffIdentity,
): Promise<ConfigResult> {
  if (!perms(actor).includes("module.fees"))
    return deny("You do not have permission to change fees");
  const problem = checkAmount(input);
  if (problem) return deny(problem);
  const { db } = getDb();
  const values = {
    scope: input.scope,
    branchId: input.branchId,
    typeName: input.typeName.trim(),
    className: input.scope === "Global" ? "" : input.className,
    description: input.description.slice(0, 300),
    amount: input.amount.toFixed(2),
    recurring: input.recurring,
    active: input.active,
    updatedAt: new Date(),
  };
  return db.transaction(async (tx) => {
    if (input.id) {
      const [row] = await tx
        .select({ id: feeAmounts.id })
        .from(feeAmounts)
        .where(eq(feeAmounts.id, input.id))
        .for("update");
      if (!row) return deny("Fee amount not found");
      await tx.update(feeAmounts).set(values).where(eq(feeAmounts.id, input.id));
      await audit(tx, actor, "fee_amount.updated", input.id, { amount: values.amount });
      return { ok: true as const, id: input.id };
    }
    const id = `FI-${randomUUID().slice(0, 8).toUpperCase()}`;
    await tx.insert(feeAmounts).values({ id, ...values });
    await audit(tx, actor, "fee_amount.added", id, { amount: values.amount });
    return { ok: true as const, id };
  });
}

export async function toggleFeeAmount(id: string, actor: StaffIdentity): Promise<ConfigResult> {
  if (!perms(actor).includes("module.fees"))
    return deny("You do not have permission to change fees");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(feeAmounts).where(eq(feeAmounts.id, id)).for("update");
    if (!row) return deny("Fee amount not found");
    await tx
      .update(feeAmounts)
      .set({ active: !row.active, updatedAt: new Date() })
      .where(eq(feeAmounts.id, id));
    await audit(tx, actor, "fee_amount.toggled", id, { active: !row.active });
    return { ok: true as const, id };
  });
}
