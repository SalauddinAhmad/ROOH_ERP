// Server-only: the staff directory in the central database. Callers must be signed in with the
// permission already checked (see staff-directory.functions.ts). Every write adds one audit row.
// Columns hold identity and login (name, phone, email, role, login state). The `profile` jsonb holds
// the rest of the full HR record. Name, phone and email are written to both, so they never disagree.
import { eq, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, employees } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import {
  defaultStaffRecord,
  loginToggleProblem,
  roleChangeProblem,
  staffRecordProblem,
  type StaffRecord,
} from "./staff-directory-rules";
import { isRole } from "./hr-store";

export type DirectoryResult = { ok: true } | { ok: false; message: string };

export type DirectoryEntry = {
  hasLogin: boolean;
  loginActive: boolean;
  status: string;
  record: StaffRecord;
};

/** Everyone in the directory, with or without a login. The password hash never leaves the server. */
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
    const stored = (row.profile ?? {}) as Partial<StaffRecord>;
    return {
      hasLogin: row.passwordHash !== null,
      loginActive: row.loginActive,
      status: row.status,
      record: {
        ...defaultStaffRecord(row.employeeId, role),
        ...stored,
        id: row.employeeId,
        role,
        name: row.name,
        phone: row.phone ?? "",
        email: row.email ?? "",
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
  const problem = loginToggleProblem(actor, target);
  if (problem) return { ok: false, message: problem };

  const { db } = getDb();
  return db.transaction(async (tx) => {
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
