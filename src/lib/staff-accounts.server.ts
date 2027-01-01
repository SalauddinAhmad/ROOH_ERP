// Server-only: staff login accounts in the central database. Callers must already be signed in
// with the staff.manage permission (see staff-accounts.functions.ts). Passwords are shown once, stored only as a hash.
import { eq, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, employees } from "./db/schema";
import { hashPassword, type StaffIdentity } from "./auth.server";
import { randomPassword } from "./employee-import.server";
import { accountInputProblem, accountRoleProblem } from "./staff-account-rules";
import { grantRoleProblem } from "./role-grant-rules";

export type StaffAccountInput = {
  employeeId: string;
  name: string;
  role: string;
  username: string | null;
};

export type StaffAccountResult =
  { ok: true; employeeId: string; password: string } | { ok: false; message: string };

/** Staff with a server login. No password hash is returned. */
export async function listStaffAccounts() {
  const { db } = getDb();
  return db
    .select({
      employeeId: employees.employeeId,
      name: employees.name,
      username: employees.username,
      role: employees.role,
      loginActive: employees.loginActive,
      status: employees.status,
    })
    .from(employees)
    .orderBy(employees.employeeId);
}

export async function createStaffAccount(
  input: StaffAccountInput,
  actor: StaffIdentity,
): Promise<StaffAccountResult> {
  const problem =
    accountInputProblem(input) ??
    accountRoleProblem(actor.role, input.role) ??
    grantRoleProblem(actor.role, input.role);
  if (problem) return { ok: false, message: problem };

  const { db } = getDb();
  if (input.username) {
    const [taken] = await db
      .select({ id: employees.employeeId })
      .from(employees)
      .where(eq(employees.username, input.username))
      .limit(1);
    if (taken) return { ok: false, message: "This username is already used" };
  }

  const password = randomPassword();
  const passwordHash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(employees)
      .values({
        employeeId: input.employeeId,
        name: input.name.trim(),
        username: input.username,
        role: input.role,
        passwordHash,
      })
      .onConflictDoNothing({ target: employees.employeeId })
      .returning({ id: employees.employeeId });
    if (inserted.length === 0)
      return { ok: false as const, message: "This Employee ID already has a login" };
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "employee.account_create",
      entity: "employee",
      entityId: input.employeeId,
      details: { role: input.role },
    });
    return { ok: true as const, employeeId: input.employeeId, password };
  });
}

export async function resetStaffAccountPassword(
  employeeId: string,
  actor: StaffIdentity,
): Promise<StaffAccountResult> {
  const { db } = getDb();
  const [target] = await db
    .select({ role: employees.role })
    .from(employees)
    .where(eq(employees.employeeId, employeeId))
    .limit(1);
  if (!target) return { ok: false, message: "No login for this Employee ID" };
  const problem = accountRoleProblem(actor.role, target.role);
  if (problem) return { ok: false, message: problem };

  const password = randomPassword();
  const passwordHash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(employees)
      .set({ passwordHash, authVersion: sql`${employees.authVersion} + 1` })
      .where(eq(employees.employeeId, employeeId))
      .returning({ id: employees.employeeId });
    if (updated.length === 0)
      return { ok: false as const, message: "No login for this Employee ID" };
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "employee.password_reset",
      entity: "employee",
      entityId: employeeId,
      details: {},
    });
    return { ok: true as const, employeeId, password };
  });
}
