// Server-only: income and expense heads, and the check every hand-entered money row passes. A head is
// switched on or off, never deleted. Posts made by other modules (fees, store, procurement, petty
// cash, Karz, payroll, canteen) name their own fixed heads and do not go through this list.
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, financeHeads } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { pgCode } from "./staff-write.server";
import {
  billHeadName,
  newHeadProblem,
  type FinanceHeads,
  type HeadKind,
  type NewHead,
} from "./finance-heads-rules";

export type HeadResult = { ok: true } | { ok: false; message: string };

type Db = ReturnType<typeof getDb>["db"];
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const NO_ACCESS: HeadResult = {
  ok: false,
  message: "You do not have permission to change finance heads",
};
const DUPLICATE = (kind: HeadKind) => `This ${kind} head already exists`;
const unusable = (kind: HeadKind) =>
  `This ${kind} head is not in the list or is switched off. Choose an active head.`;

/** Every head, in the order they were added. */
export async function listFinanceHeads(): Promise<FinanceHeads> {
  const { db } = getDb();
  const rows = await db
    .select()
    .from(financeHeads)
    .orderBy(asc(financeHeads.createdAt), asc(financeHeads.id));
  return {
    income: rows
      .filter((r) => r.kind === "income")
      .map((r) => ({
        id: r.id,
        name: r.name,
        type: r.type === "Student" ? "Student" : "General",
        price: Number(r.price),
        active: r.active,
      })),
    expense: rows
      .filter((r) => r.kind === "expense")
      .map((r) => ({
        id: r.id,
        name: r.name,
        parent: r.parent,
        type: r.type === "CAPEX" ? "CAPEX" : "OPEX",
        active: r.active,
      })),
  };
}

export async function addFinanceHead(
  input: NewHead,
  actor: StaffIdentity,
  id: string,
): Promise<HeadResult> {
  if (!serverPermsOf(actor.role).includes("finance.entry")) return NO_ACCESS;
  const problem = newHeadProblem(input);
  if (problem) return { ok: false, message: problem };
  const name = input.name.trim();
  const { db } = getDb();
  try {
    return await db.transaction(async (tx): Promise<HeadResult> => {
      // Held before the duplicate check, so two people cannot add the same name together.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('finance_heads'))`);
      let parent = input.parent.trim();
      if (parent) {
        const top = await topHead(tx, "expense", parent);
        if (!top?.active) return { ok: false, message: "Choose an active parent head" };
        parent = top.name;
      }
      const [same] = await tx
        .select({ id: financeHeads.id })
        .from(financeHeads)
        .where(
          and(
            eq(financeHeads.kind, input.kind),
            sql`lower(${financeHeads.parent}) = lower(${parent})`,
            sql`lower(${financeHeads.name}) = lower(${name})`,
          ),
        );
      if (same) return { ok: false, message: DUPLICATE(input.kind) };
      const price = input.kind === "income" ? input.price : 0;
      await tx.insert(financeHeads).values({
        id,
        kind: input.kind,
        name,
        parent,
        type: input.type,
        price: price.toFixed(2),
        createdBy: actor.employeeId,
      });
      await tx.insert(auditLog).values({
        actorId: actor.employeeId,
        action: "finance.head_added",
        entity: "finance_heads",
        entityId: id,
        details: { kind: input.kind, name, parent, type: input.type, price },
      });
      return { ok: true };
    });
  } catch (e) {
    if (pgCode(e) === "23505") return { ok: false, message: DUPLICATE(input.kind) };
    throw e;
  }
}

/** Switches a head on or off. Sending the state it already has changes nothing. */
export async function setFinanceHeadActive(
  id: string,
  active: boolean,
  actor: StaffIdentity,
): Promise<HeadResult> {
  if (!serverPermsOf(actor.role).includes("finance.entry")) return NO_ACCESS;
  const { db } = getDb();
  return db.transaction(async (tx): Promise<HeadResult> => {
    const [head] = await tx
      .select()
      .from(financeHeads)
      .where(eq(financeHeads.id, id))
      .for("update");
    if (!head) return { ok: false, message: "Head not found" };
    if (head.active === active) return { ok: true };
    await tx
      .update(financeHeads)
      .set({ active, updatedAt: new Date() })
      .where(eq(financeHeads.id, id));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: active ? "finance.head_activated" : "finance.head_deactivated",
      entity: "finance_heads",
      entityId: id,
      details: { kind: head.kind, name: head.name, parent: head.parent },
    });
    return { ok: true };
  });
}

/** One head by name, share-locked so it cannot be switched off before the caller's row is saved. */
async function headNamed(tx: Tx, kind: HeadKind, parent: string, name: string) {
  const [row] = await tx
    .select()
    .from(financeHeads)
    .where(
      and(
        eq(financeHeads.kind, kind),
        sql`lower(${financeHeads.parent}) = lower(${parent.trim()})`,
        sql`lower(${financeHeads.name}) = lower(${name.trim()})`,
      ),
    )
    .for("share");
  return row;
}
const topHead = (tx: Tx, kind: HeadKind, name: string) => headNamed(tx, kind, "", name);

/**
 * The head (and sub-head) of a hand-entered income or expense, spelled as the list has them. Only an
 * active head of the same kind is accepted.
 */
export async function entryHead(
  tx: Tx,
  kind: HeadKind,
  head: string,
  subHead: string,
): Promise<{ head: string; subHead: string } | { problem: string }> {
  const top = await topHead(tx, kind, head);
  if (!top?.active) return { problem: unusable(kind) };
  if (!subHead.trim()) return { head: top.name, subHead: "" };
  const sub = await headNamed(tx, kind, top.name, subHead);
  if (!sub?.active) return { problem: unusable(kind) };
  return { head: top.name, subHead: sub.name };
}

/** The expense head of a purchase bill ("Parent / Sub" for a sub-head), or null when not usable. */
export async function billHead(tx: Tx, value: string): Promise<string | null> {
  const rows = await tx
    .select({ name: financeHeads.name, parent: financeHeads.parent })
    .from(financeHeads)
    .where(and(eq(financeHeads.kind, "expense"), eq(financeHeads.active, true)))
    .for("share");
  const wanted = value.trim().toLowerCase();
  const found = rows.find((r) => billHeadName(r).toLowerCase() === wanted);
  return found ? billHeadName(found) : null;
}
