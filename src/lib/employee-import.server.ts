// Server-only: writes checked staff rows into the employees table, one audit line per new person.
// Used by scripts/import-employees.ts. Existing Employee IDs are never overwritten.
import { eq, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, employees } from "./db/schema";
import { hashPassword } from "./auth.server";
import type { EmployeeRow } from "./employee-csv";

export type ImportResult = {
  added: { employeeId: string; password: string | null }[];
  skipped: string[];
};

/** A random password for rows that had none. Shown once by the script, stored only as a hash. */
export function randomPassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export async function importEmployees(rows: EmployeeRow[], actorId: string): Promise<ImportResult> {
  const { db } = getDb();
  const result: ImportResult = { added: [], skipped: [] };
  for (const row of rows) {
    const generated = row.password ? null : randomPassword();
    const passwordHash = await hashPassword(row.password ?? generated!);
    await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(employees)
        .values({
          employeeId: row.employeeId,
          name: row.name,
          username: row.username,
          role: row.role,
          branchId: row.branchId,
          phone: row.phone,
          email: row.email,
          passwordHash,
        })
        .onConflictDoNothing({ target: employees.employeeId })
        .returning({ id: employees.employeeId });
      if (inserted.length === 0) {
        result.skipped.push(row.employeeId);
        return;
      }
      await tx.insert(auditLog).values({
        actorId,
        action: "employee.import",
        entity: "employee",
        entityId: row.employeeId,
        details: { role: row.role, branchId: row.branchId },
      });
      result.added.push({ employeeId: row.employeeId, password: generated });
    });
  }
  return result;
}

/**
 * Gives an existing employee a new random password and signs out their sessions
 * (auth_version bump). Returns the new password once; only its hash is stored.
 */
export async function resetEmployeePassword(
  employeeId: string,
  actorId: string,
): Promise<{ employeeId: string; password: string } | null> {
  const { db } = getDb();
  const password = randomPassword();
  const passwordHash = await hashPassword(password);
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(employees)
      .set({ passwordHash, authVersion: sql`${employees.authVersion} + 1` })
      .where(eq(employees.employeeId, employeeId))
      .returning({ id: employees.employeeId });
    if (updated.length === 0) return null;
    await tx.insert(auditLog).values({
      actorId,
      action: "employee.password_reset",
      entity: "employee",
      entityId: employeeId,
      details: {},
    });
    return { employeeId, password };
  });
}
