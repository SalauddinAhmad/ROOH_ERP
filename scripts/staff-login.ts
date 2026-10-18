// Create or reset a staff login in the central database (run on the VPS).
// Usage: bun scripts/staff-login.ts EMP-000 "Munaem Billah" super_admin
// The password is typed at the prompt and never stored in shell history.
import { getDb } from "../src/lib/db/client.server";
import { employees } from "../src/lib/db/schema";
import { hashPassword } from "../src/lib/auth.server";
import { sql } from "drizzle-orm";

const [id, name, role = "staff", username] = process.argv.slice(2);
if (!id || !name) { console.error('Usage: bun scripts/staff-login.ts EMP-ID "Full Name" role [username]'); process.exit(1); }
const pw = prompt("New password (min 8 chars):")?.trim() ?? "";
if (pw.length < 8) { console.error("Password too short"); process.exit(1); }
const { db, sql: conn } = getDb();
const passwordHash = await hashPassword(pw);
await db.insert(employees).values({ employeeId: id, name, role, username: username ?? null, passwordHash })
  .onConflictDoUpdate({ target: employees.employeeId, set: { name, role, passwordHash, loginActive: true, authVersion: sql`${employees.authVersion} + 1` } });
console.log(`✅ Login ready for ${id} (old sessions signed out)`);
await conn.end();
