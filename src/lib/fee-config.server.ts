// Server-only: fee types and fee amounts (the price list). Money here is numeric(12,2) and never a float.
// Rules: a new fee type is approved by another person (maker ≠ checker), an accountant never approves,
// a type still used by an amount cannot be removed, and rows are archived, never erased.
// Callers must already be signed in (see fee-config.functions.ts).
import { randomUUID } from "node:crypto";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  auditLog,
  feeAmounts,
  feeConcessions,
  feeDiscountTypes,
  feeFacilities,
  feeFacilityMembers,
  feeSettings,
  feeTypes,
  students,
} from "./db/schema";
import { thisMonth } from "./dates";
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

export const SETTINGS_KEY = "main";
export interface FeeSettingsRow {
  graceDays: number;
  smsProvider: string;
  smsSenderId: string;
  smsApiUrl: string;
  dueTemplate: string;
  smsProfiles: Record<string, { senderId: string; apiUrl: string; username: string }>;
}
export interface FacilityRow {
  id: string;
  name: string;
  amount: number;
  recurring: boolean;
  active: boolean;
  approved: boolean;
  addedBy: string;
  approvedBy: string | null;
  members: { studentId: string; since: string }[];
}
export interface DiscountRow {
  id: string;
  studentId: string;
  typeName: string;
  applicableFor: string;
  mode: "%" | "Fixed";
  value: number;
  status: "Pending" | "Approved" | "Rejected";
  createdOn: string;
  decidedOn: string | null;
  recommendedBy: string | null;
  reason: string;
}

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
  const discountTypes = await db
    .select()
    .from(feeDiscountTypes)
    .where(eq(feeDiscountTypes.archived, false))
    .orderBy(asc(feeDiscountTypes.name));
  const facilities = await db.select().from(feeFacilities).orderBy(asc(feeFacilities.name));
  const members = await db
    .select()
    .from(feeFacilityMembers)
    .where(eq(feeFacilityMembers.active, true));
  const concessions = await db
    .select()
    .from(feeConcessions)
    .where(eq(feeConcessions.archived, false))
    .orderBy(asc(feeConcessions.createdOn));
  const [settings] = await db.select().from(feeSettings).where(eq(feeSettings.id, SETTINGS_KEY));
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
    discountTypes: discountTypes.map((t) => ({ id: t.id, name: t.name })),
    facilities: facilities.map((f): FacilityRow => ({
      id: f.id,
      name: f.name,
      amount: Number(f.amount),
      recurring: f.recurring,
      active: f.active,
      approved: f.approved,
      addedBy: f.addedBy,
      approvedBy: f.approvedBy,
      members: members
        .filter((m) => m.facilityId === f.id)
        .map((m) => ({ studentId: m.studentId, since: m.since })),
    })),
    discounts: concessions.map((c): DiscountRow => ({
      id: c.id,
      studentId: c.studentId,
      typeName: c.discountType,
      applicableFor: c.applicableFor,
      mode: c.mode as DiscountRow["mode"],
      value: Number(c.value),
      status: c.status as DiscountRow["status"],
      createdOn: String(c.createdOn),
      decidedOn: c.decidedOn ? String(c.decidedOn) : null,
      recommendedBy: c.recommendedBy,
      reason: c.reason,
    })),
    settings: settingsRow(settings),
  };
}

const DEFAULT_DUE_TEMPLATE =
  "Dear Guardian, {name} ({id}) has ৳{due} fees due for {months}. Please pay to avoid account lock. - ROOH School";
function settingsRow(row: typeof feeSettings.$inferSelect | undefined): FeeSettingsRow {
  if (!row)
    return {
      graceDays: 5,
      smsProvider: "Not connected",
      smsSenderId: "ROOH",
      smsApiUrl: "",
      dueTemplate: DEFAULT_DUE_TEMPLATE,
      smsProfiles: {},
    };
  return {
    graceDays: row.graceDays,
    smsProvider: row.smsProvider,
    smsSenderId: row.smsSenderId,
    smsApiUrl: row.smsApiUrl,
    dueTemplate: row.dueTemplate,
    smsProfiles: row.smsProfiles as FeeSettingsRow["smsProfiles"],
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

export async function addDiscountType(name: string, actor: StaffIdentity): Promise<ConfigResult> {
  if (!perms(actor).includes("module.fees"))
    return deny("You do not have permission to change fees");
  const clean = name.trim();
  if (clean.length < 2) return deny("Discount type name is too short");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [dup] = await tx
      .select({ id: feeDiscountTypes.id })
      .from(feeDiscountTypes)
      .where(
        and(
          eq(feeDiscountTypes.archived, false),
          sql`lower(${feeDiscountTypes.name}) = lower(${clean})`,
        ),
      )
      .limit(1);
    if (dup) return deny("This discount type already exists");
    const id = `DT-${randomUUID().slice(0, 8).toUpperCase()}`;
    await tx.insert(feeDiscountTypes).values({ id, name: clean });
    await audit(tx, actor, "discount_type.added", id, { name: clean });
    return { ok: true as const, id };
  });
}

export async function removeDiscountType(id: string, actor: StaffIdentity): Promise<ConfigResult> {
  if (!perms(actor).includes("finance.delete") || actor.role === "accountant")
    return deny("You do not have permission to delete accounts records");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(feeDiscountTypes)
      .where(eq(feeDiscountTypes.id, id))
      .for("update");
    if (!row || row.archived) return deny("Discount type not found");
    const [used] = await tx
      .select({ id: feeConcessions.id })
      .from(feeConcessions)
      .where(and(eq(feeConcessions.discountType, row.name), eq(feeConcessions.archived, false)))
      .limit(1);
    if (used) return deny("Students still have this discount");
    await tx
      .update(feeDiscountTypes)
      .set({ archived: true, updatedAt: new Date() })
      .where(eq(feeDiscountTypes.id, id));
    await audit(tx, actor, "discount_type.archived", id, { name: row.name });
    return { ok: true as const, id };
  });
}

export interface FacilityInput {
  id?: string | undefined;
  name: string;
  amount: number;
  recurring: boolean;
  active: boolean;
}

/** A changed amount is a new price, so another person has to approve it again. */
export async function saveFacility(
  input: FacilityInput,
  actor: StaffIdentity,
): Promise<ConfigResult> {
  if (!perms(actor).includes("module.fees"))
    return deny("You do not have permission to change fees");
  const name = input.name.trim();
  if (name.length < 2) return deny("Facility name is too short");
  if (!Number.isFinite(input.amount) || input.amount < 0) return deny("Amount cannot be negative");
  if (input.amount > 9_999_999_999.99) return deny("Amount is too large");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [dup] = await tx
      .select({ id: feeFacilities.id })
      .from(feeFacilities)
      .where(
        and(
          sql`lower(${feeFacilities.name}) = lower(${name})`,
          input.id ? ne(feeFacilities.id, input.id) : sql`true`,
        ),
      )
      .limit(1);
    if (dup) return deny("This facility already exists");
    const values = {
      name,
      recurring: input.recurring,
      active: input.active,
      updatedAt: new Date(),
    };
    if (input.id) {
      const [row] = await tx
        .select()
        .from(feeFacilities)
        .where(eq(feeFacilities.id, input.id))
        .for("update");
      if (!row) return deny("Facility not found");
      const changedPrice = Number(row.amount) !== input.amount;
      await tx
        .update(feeFacilities)
        .set({
          ...values,
          amount: input.amount.toFixed(2),
          ...(changedPrice ? { approved: false, addedBy: actor.employeeId, approvedBy: null } : {}),
        })
        .where(eq(feeFacilities.id, input.id));
      await audit(tx, actor, "facility.updated", input.id, { amount: input.amount, changedPrice });
      return { ok: true as const, id: input.id };
    }
    const id = `FC-${randomUUID().slice(0, 8).toUpperCase()}`;
    await tx.insert(feeFacilities).values({
      id,
      ...values,
      amount: input.amount.toFixed(2),
      approved: false,
      addedBy: actor.employeeId,
    });
    await audit(tx, actor, "facility.added", id, { amount: input.amount });
    return { ok: true as const, id };
  });
}

export async function approveFacility(id: string, actor: StaffIdentity): Promise<ConfigResult> {
  if (!canApprove(actor)) return deny("You do not have approval permission");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(feeFacilities)
      .where(eq(feeFacilities.id, id))
      .for("update");
    if (!row || row.approved) return deny("Already approved or missing");
    if (row.addedBy === actor.employeeId)
      return deny("You added this — another person must approve it");
    await tx
      .update(feeFacilities)
      .set({ approved: true, approvedBy: actor.employeeId, updatedAt: new Date() })
      .where(eq(feeFacilities.id, id));
    await audit(tx, actor, "facility.approved", id, { name: row.name });
    return { ok: true as const, id };
  });
}

/** Enrol a student. Leaving only switches the membership off, so the history stays. */
export async function joinFacility(
  studentId: string,
  facilityId: string,
  actor: StaffIdentity,
): Promise<ConfigResult> {
  if (!perms(actor).includes("module.fees"))
    return deny("You do not have permission to change fees");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [student] = await tx
      .select({ id: students.studentId })
      .from(students)
      .where(eq(students.studentId, studentId));
    if (!student) return deny("Choose a valid student");
    const [facility] = await tx
      .select()
      .from(feeFacilities)
      .where(eq(feeFacilities.id, facilityId))
      .for("update");
    if (!facility) return deny("Facility not found");
    const [member] = await tx
      .select()
      .from(feeFacilityMembers)
      .where(
        and(
          eq(feeFacilityMembers.studentId, studentId),
          eq(feeFacilityMembers.facilityId, facilityId),
        ),
      )
      .for("update");
    if (member?.active) return deny("Already enrolled");
    if (member) {
      await tx
        .update(feeFacilityMembers)
        .set({ active: true, since: thisMonth(), updatedAt: new Date() })
        .where(
          and(
            eq(feeFacilityMembers.studentId, studentId),
            eq(feeFacilityMembers.facilityId, facilityId),
          ),
        );
    } else {
      await tx.insert(feeFacilityMembers).values({ studentId, facilityId, since: thisMonth() });
    }
    await audit(tx, actor, "facility.joined", facilityId, { studentId });
    return { ok: true as const, id: facilityId };
  });
}

export async function leaveFacility(
  studentId: string,
  facilityId: string,
  actor: StaffIdentity,
): Promise<ConfigResult> {
  if (!perms(actor).includes("module.fees"))
    return deny("You do not have permission to change fees");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [member] = await tx
      .select()
      .from(feeFacilityMembers)
      .where(
        and(
          eq(feeFacilityMembers.studentId, studentId),
          eq(feeFacilityMembers.facilityId, facilityId),
        ),
      )
      .for("update");
    if (!member?.active) return deny("Not enrolled");
    await tx
      .update(feeFacilityMembers)
      .set({ active: false, updatedAt: new Date() })
      .where(
        and(
          eq(feeFacilityMembers.studentId, studentId),
          eq(feeFacilityMembers.facilityId, facilityId),
        ),
      );
    await audit(tx, actor, "facility.left", facilityId, { studentId });
    return { ok: true as const, id: facilityId };
  });
}

export async function saveFeeSettings(
  patch: Partial<FeeSettingsRow>,
  actor: StaffIdentity,
): Promise<ConfigResult> {
  if (!perms(actor).includes("module.fees"))
    return deny("You do not have permission to change fees");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [current] = await tx
      .select()
      .from(feeSettings)
      .where(eq(feeSettings.id, SETTINGS_KEY))
      .for("update");
    const merged = { ...settingsRow(current), ...patch };
    const values = {
      graceDays: merged.graceDays,
      smsProvider: merged.smsProvider,
      smsSenderId: merged.smsSenderId,
      smsApiUrl: merged.smsApiUrl,
      dueTemplate: merged.dueTemplate,
      smsProfiles: merged.smsProfiles,
      updatedBy: actor.employeeId,
      updatedAt: new Date(),
    };
    await tx
      .insert(feeSettings)
      .values({ id: SETTINGS_KEY, ...values })
      .onConflictDoUpdate({ target: feeSettings.id, set: values });
    await audit(tx, actor, "fee_settings.saved", SETTINGS_KEY, { graceDays: merged.graceDays });
    return { ok: true as const, id: SETTINGS_KEY };
  });
}
