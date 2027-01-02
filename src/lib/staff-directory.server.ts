// Server-only: the staff directory in the central database. Callers must be signed in with the
// permission already checked (see staff-directory.functions.ts). Every write adds one audit row.
// Columns hold identity and login (name, phone, email, role, login state). The `profile` jsonb holds
// the rest of the full HR record. Name, phone and email are written to both, so they never disagree.
import { eq, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, employees } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import {
  directoryIdProblem,
  loginToggleProblem,
  roleChangeProblem,
  staffRecordProblem,
  type ServerStaffRecord,
  type StaffRecord,
} from "./staff-directory-rules";
import { isRole } from "./hr-store";
import { grantRoleProblem } from "./role-grant-rules";
import { lockPayroll } from "./hr-payroll.server";
import { loadPayrollState } from "./hr-state.server";
import { joiningDateProblem } from "./payroll-store";

export type DirectoryResult = { ok: true } | { ok: false; message: string };

export type DirectoryEntry = {
  hasLogin: boolean;
  loginActive: boolean;
  status: string;
  record: ServerStaffRecord;
};

const LOGIN_KEYS = ["password", "passwordHash", "loginActive", "authVersion"];

/**
 * Everyone in the directory, with or without a login. The password hash never leaves the server.
 * Only values the server actually holds are returned (no defaults), so the browser can tell
 * "not saved yet" from "saved as empty". A null phone or email column means never set.
 */
export async function listStaffDirectory(): Promise<DirectoryEntry[]> {
  const { db } = getDb();
  const rows = await db
    .select({
      employeeId: employees.employeeId,
      name: employees.name,
      role: employees.role,
      phone: employees.phone,
      email: employees.email,
      passwordHash: employees.passwordHash,
      loginActive: employees.loginActive,
      status: employees.status,
      profile: employees.profile,
    })
    .from(employees)
    .orderBy(employees.employeeId);
  return rows.map((row) => {
    const role = isRole(row.role) ? row.role : "staff";
    const stored: Record<string, unknown> = { ...(row.profile ?? {}) };
    for (const key of LOGIN_KEYS) delete stored[key];
    return {
      hasLogin: row.passwordHash !== null,
      loginActive: row.loginActive,
      status: row.status,
      record: {
        ...(stored as Partial<StaffRecord>),
        id: row.employeeId,
        role,
        name: row.name,
        ...(row.phone !== null ? { phone: row.phone } : {}),
        ...(row.email !== null ? { email: row.email } : {}),
      },
    };
  });
}

async function findTarget(employeeId: string) {
  const { db } = getDb();
  const [row] = await db
    .select({ employeeId: employees.employeeId, role: employees.role })
    .from(employees)
    .where(eq(employees.employeeId, employeeId))
    .limit(1);
  return row ?? null;
}

/**
 * Adds a new person to the directory with no login. A login is created separately (staff-accounts).
 * The ID must be new: a duplicate is refused, never overwritten.
 */
export async function createStaffDirectory(
  input: unknown,
  actor: StaffIdentity,
): Promise<DirectoryResult> {
  const problem = staffRecordProblem(input);
  if (problem) return { ok: false, message: problem };
  const record = input as StaffRecord;
  const idProblem = directoryIdProblem(record.id);
  if (idProblem) return { ok: false, message: idProblem };
  // The role in a new record is a grant like any other: HR cannot create a Super Admin-only role.
  const roleProblem = grantRoleProblem(actor.role, record.role);
  if (roleProblem) return { ok: false, message: roleProblem };

  const { id: _id, role, ...profile } = record;
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(employees)
      .values({
        employeeId: record.id,
        name: record.name.trim(),
        role,
        phone: record.phone.trim(),
        email: record.email.trim(),
        profile,
      })
      .onConflictDoNothing({ target: employees.employeeId })
      .returning({ employeeId: employees.employeeId });
    if (inserted.length === 0)
      return { ok: false as const, message: "This Employee ID is already in the directory" };
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "employee.directory_create",
      entity: "employee",
      entityId: record.id,
      details: { role },
    });
    return { ok: true as const };
  });
}

/**
 * Saves the full record. Role and login are not changed here; they have their own functions.
 * The record's id and role stay in their own columns; the rest goes into the profile jsonb.
 */
export async function updateStaffProfile(
  employeeId: string,
  input: unknown,
  actor: StaffIdentity,
): Promise<DirectoryResult> {
  const problem = staffRecordProblem(input);
  if (problem) return { ok: false, message: problem };
  const record = input as StaffRecord;
  if (record.id !== employeeId) return { ok: false, message: "Employee ID does not match" };

  const target = await findTarget(employeeId);
  if (!target) return { ok: false, message: "No staff with this Employee ID" };

  const { id: _id, role: _role, ...profile } = record;
  const { db } = getDb();
  return db.transaction(async (tx) => {
    // A joining date after a last working day starts a new job, so the old one must be finished first.
    await lockPayroll(tx);
    const state = await loadPayrollState(tx);
    const before = state.people!.employees.find((e) => e.id === employeeId);
    if (before && before.joined !== record.joined) {
      const problem = joiningDateProblem(employeeId, record.joined, state);
      if (problem) return { ok: false as const, message: problem };
    }
    await tx
      .update(employees)
      .set({
        name: record.name.trim(),
        phone: record.phone.trim(),
        email: record.email.trim(),
        profile,
      })
      .where(eq(employees.employeeId, employeeId));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "employee.profile_update",
      entity: "employee",
      entityId: employeeId,
      details: {},
    });
    return { ok: true as const };
  });
}

export async function changeStaffRole(
  employeeId: string,
  newRole: string,
  actor: StaffIdentity,
): Promise<DirectoryResult> {
  const target = await findTarget(employeeId);
  if (!target) return { ok: false, message: "No staff with this Employee ID" };
  const problem = roleChangeProblem(actor, target, newRole);
  if (problem) return { ok: false, message: problem };

  const { db } = getDb();
  return db.transaction(async (tx) => {
    // authVersion goes up so the person's open sessions are re-checked against the new role.
    await tx
      .update(employees)
      .set({ role: newRole, authVersion: sql`${employees.authVersion} + 1` })
      .where(eq(employees.employeeId, employeeId));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "employee.role_change",
      entity: "employee",
      entityId: employeeId,
      details: { from: target.role, to: newRole },
    });
    return { ok: true as const };
  });
}

export async function setStaffLoginActive(
  employeeId: string,
  active: boolean,
  actor: StaffIdentity,
): Promise<DirectoryResult> {
  const target = await findTarget(employeeId);
  if (!target) return { ok: false, message: "No staff with this Employee ID" };
  const problem = loginToggleProblem(actor, target, active);
  if (problem) return { ok: false, message: problem };

  const { db } = getDb();
  return db.transaction(async (tx) => {
    // The same lock as the Settings login screen: two people cannot disable each other at once.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('st_list:login'))`);
    const [me] = await tx
      .select({ loginActive: employees.loginActive })
      .from(employees)
      .where(eq(employees.employeeId, actor.employeeId));
    if (me && !me.loginActive) return { ok: false as const, message: "Your login is not active" };
    await tx
      .update(employees)
      .set({ loginActive: active, authVersion: sql`${employees.authVersion} + 1` })
      .where(eq(employees.employeeId, employeeId));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "employee.login_toggle",
      entity: "employee",
      entityId: employeeId,
      details: { active },
    });
    return { ok: true as const };
  });
}
