// Create or reset a staff login in the central database (run on the VPS).
// New person:      bun scripts/staff-login.ts EMP-000 "Munaem Billah" super_admin [username]
// Password reset:  bun scripts/staff-login.ts EMP-000      (name and role stay as they are)
// Turn on again:   bun scripts/staff-login.ts EMP-000 --enable
// The password is typed at the prompt and never stored in shell history. Every run is written to audit_log.
import { eq, sql } from "drizzle-orm";
import { getDb } from "../src/lib/db/client.server";
import { safeDbMessage } from "../src/lib/db/error-message.server";
import { auditLog, employees } from "../src/lib/db/schema";
import { hashPassword } from "../src/lib/auth.server";
import { planStaffLogin } from "../src/lib/staff-import.server";

const args = process.argv.slice(2);
const flags = args.filter((a) => a.startsWith("--"));
const [id, name, role, username] = args.filter((a) => !a.startsWith("--"));
if (!id?.trim() || flags.some((f) => f !== "--enable")) {
  console.error(
    'Usage: bun scripts/staff-login.ts EMP-ID ["Full Name" role [username]] [--enable]',
  );
  process.exit(1);
}
const typed = { id, name, role, username, enable: flags.includes("--enable") };
// Checks what was typed before the database is opened.
const early = planStaffLogin(typed, [
  { employeeId: id, username: null, loginActive: true, status: "active" },
]);
if ("error" in early) {
  console.error(early.error);
  process.exit(1);
}
const { db, sql: conn } = getDb();
try {
  const names = [id, username ?? id].map((s) => s.trim().toLowerCase());
  const matches = await db
    .select({
      employeeId: employees.employeeId,
      username: employees.username,
      loginActive: employees.loginActive,
      status: employees.status,
    })
    .from(employees)
    .where(
      sql`lower(${employees.employeeId}) in (${names[0]}, ${names[1]}) or lower(${employees.username}) in (${names[0]}, ${names[1]})`,
    );
  const plan = planStaffLogin(typed, matches);
  if ("error" in plan) throw new Error(plan.error);
  const pw = prompt("New password (min 8 chars):")?.trim() ?? "";
  if (pw.length < 8) throw new Error("Password too short");
  const passwordHash = await hashPassword(pw);

  const employeeId = "create" in plan ? plan.create.employeeId : plan.update;
  await db.transaction(async (tx) => {
    if ("create" in plan) await tx.insert(employees).values({ ...plan.create, passwordHash });
    else
      await tx
        .update(employees)
        .set({ ...plan.set, passwordHash, authVersion: sql`${employees.authVersion} + 1` })
        .where(eq(employees.employeeId, plan.update));
    // Never the password or its hash.
    await tx.insert(auditLog).values({
      actorId: null,
      action: "create" in plan ? "staff.login-create" : "staff.login-reset",
      entity: "employee",
      entityId: employeeId,
      details: {
        ...("create" in plan ? { role: plan.create.role } : plan.set),
        by: "scripts/staff-login.ts",
      },
    });
  });
  const warning = "warning" in plan ? plan.warning : null;
  if (warning) console.warn(`⚠️ Password saved for ${employeeId}, but: ${warning}`);
  else console.log(`✅ Login ready for ${employeeId} (old sessions signed out)`);
} catch (e) {
  console.error(safeDbMessage(e));
  process.exitCode = 1;
} finally {
  await conn.end();
}
