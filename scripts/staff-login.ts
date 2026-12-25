// Create or reset a staff login in the central database (run on the VPS).
// New person:      bun scripts/staff-login.ts EMP-000 "Munaem Billah" super_admin [username]
// Password reset:  bun scripts/staff-login.ts EMP-000      (name and role stay as they are)
// The password is typed at the prompt and never stored in shell history.
import { eq, sql } from "drizzle-orm";
import { getDb } from "../src/lib/db/client.server";
import { employees } from "../src/lib/db/schema";
import { hashPassword } from "../src/lib/auth.server";
import { planStaffLogin } from "../src/lib/staff-import.server";

const [id, name, role, username] = process.argv.slice(2);
if (!id?.trim()) {
  console.error('Usage: bun scripts/staff-login.ts EMP-ID ["Full Name" role [username]]');
  process.exit(1);
}
const typed = { id, name, role, username };
// Checks what was typed before the database is opened.
const early = planStaffLogin(typed, [{ employeeId: id, username: null }]);
if ("error" in early) {
  console.error(early.error);
  process.exit(1);
}
const { db, sql: conn } = getDb();
try {
  const names = [id, username ?? id].map((s) => s.trim().toLowerCase());
  const matches = await db
    .select({ employeeId: employees.employeeId, username: employees.username })
    .from(employees)
    .where(
      sql`lower(${employees.employeeId}) in (${names[0]}, ${names[1]}) or lower(${employees.username}) in (${names[0]}, ${names[1]})`,
    );
  const plan = planStaffLogin(typed, matches);
  if ("error" in plan) throw new Error(plan.error);
  const pw = prompt("New password (min 8 chars):")?.trim() ?? "";
  if (pw.length < 8) throw new Error("Password too short");
  const passwordHash = await hashPassword(pw);
  if ("create" in plan) await db.insert(employees).values({ ...plan.create, passwordHash });
  else
    await db
      .update(employees)
      .set({
        ...plan.set,
        passwordHash,
        loginActive: true,
        authVersion: sql`${employees.authVersion} + 1`,
      })
      .where(eq(employees.employeeId, plan.update));
  console.log(
    `✅ Login ready for ${"create" in plan ? plan.create.employeeId : plan.update} (old sessions signed out)`,
  );
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await conn.end();
}
