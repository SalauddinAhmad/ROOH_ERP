// Shared write path for Batch 5 modules (talent, front office, admission leads).
// Every write is one transaction: a per-key advisory lock, the idempotency check (same key and same
// payload fingerprint replays the stored result; same key with a different payload is refused),
// the actor check against the database (active login holding the module permission), the rule
// check, then the write and one audit_log row. A refusal throws Refuse and rolls everything back.
import { eq, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, employees, writeKeys } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { fingerprintOf } from "./ops.server";
import { serverPermsOf, type Permission } from "./hr-store";

export type WriteResult =
  { ok: true; id: string; replayed?: boolean } | { ok: false; message: string };

type Db = ReturnType<typeof getDb>["db"];
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export class Refuse extends Error {}

/** Stops the transaction with a message the user can read. */
export function refuse(message: string): never {
  throw new Refuse(message);
}

/** Drizzle wraps driver errors; the Postgres SQLSTATE sits on the error or on its cause. */
export function pgCode(e: unknown): string | undefined {
  const direct = (e as { code?: unknown })?.code;
  if (typeof direct === "string") return direct;
  const cause = (e as { cause?: { code?: unknown } })?.cause;
  return typeof cause?.code === "string" ? cause.code : undefined;
}

export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;

/** Fingerprint of a payload without its idempotency key. */
export function payloadFingerprint(scope: string, input: object): string {
  const { idempotencyKey: _key, ...rest } = input as { idempotencyKey?: unknown };
  void _key;
  return fingerprintOf({ scope, ...rest });
}

export interface WriteBody {
  id: string;
  action: string;
  entity: string;
  details: Record<string, unknown>;
}

/**
 * Runs one write under a permission. `body` may throw refuse(); it receives the transaction, the
 * verified actor's Employee ID and their role. A null permission means any active login may try; the
 * body must then check that the record is the actor's own.
 */
export async function guardedWrite(
  identity: StaffIdentity,
  perm: Permission | null,
  idempotencyKey: string,
  scope: string,
  payload: object,
  body: (tx: Tx, actorId: string, role: string) => Promise<WriteBody>,
): Promise<WriteResult> {
  const fingerprint = payloadFingerprint(scope, payload);
  const { db } = getDb();
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"b5:" + idempotencyKey}))`);
      // Permission first: a revoked user gets no replay of a stored result.
      const [actor] = await tx
        .select({
          employeeId: employees.employeeId,
          role: employees.role,
          loginActive: employees.loginActive,
        })
        .from(employees)
        .where(eq(employees.employeeId, identity.employeeId));
      if (!actor || !actor.loginActive) refuse("Your login is not active");
      if (perm && !serverPermsOf(actor.role).includes(perm))
        refuse("You do not have access to this section");
      const [prev] = await tx
        .select({ fingerprint: writeKeys.fingerprint, resultId: writeKeys.resultId })
        .from(writeKeys)
        .where(eq(writeKeys.key, idempotencyKey));
      if (prev) {
        if (prev.fingerprint !== fingerprint)
          refuse("This request key was already used for a different entry");
        return { ok: true as const, id: prev.resultId, replayed: true };
      }

      const done = await body(tx, actor.employeeId, actor.role);
      await tx.insert(writeKeys).values({
        key: idempotencyKey,
        scope,
        fingerprint,
        resultId: done.id,
      });
      await tx.insert(auditLog).values({
        actorId: actor.employeeId,
        action: done.action,
        entity: done.entity,
        entityId: done.id,
        details: done.details,
      });
      return { ok: true as const, id: done.id };
    });
  } catch (e) {
    if (e instanceof Refuse) return { ok: false, message: e.message };
    if (pgCode(e) === "23505") return { ok: false, message: "This record already exists" };
    if (pgCode(e) === "23514") return { ok: false, message: "The entry breaks a school rule" };
    // 22008: a date that matches the shape but is not a real calendar day (e.g. 2026-02-30).
    if (pgCode(e) === "22008") return { ok: false, message: "Enter a valid date" };
    throw e;
  }
}

/** Read guard: active login whose database role holds the permission. Same check as a write. */
export async function allowed(
  identity: StaffIdentity,
  perm: Permission,
  /** Pass the transaction when asking inside one. */
  conn?: Tx,
): Promise<boolean> {
  const [actor] = await (conn ?? getDb().db)
    .select({ role: employees.role, loginActive: employees.loginActive })
    .from(employees)
    .where(eq(employees.employeeId, identity.employeeId));
  return !!actor && actor.loginActive && serverPermsOf(actor.role).includes(perm);
}

/** Whether an Employee ID exists and has an active login. */
export async function activeEmployee(tx: Tx, employeeId: string): Promise<boolean> {
  const [row] = await tx
    .select({ loginActive: employees.loginActive })
    .from(employees)
    .where(eq(employees.employeeId, employeeId));
  return !!row && row.loginActive;
}
