// Load the school's staff list into the central database (run on the VPS, take a backup first).
// Check only:  bun scripts/staff-import.ts staff.csv
// Really add:  bun scripts/staff-import.ts staff.csv --apply
// Columns: employee_id, name, role, and optionally username, phone, email. No passwords:
// set each person's first password with scripts/staff-login.ts. Keep the CSV outside the Git folder.
import { readFile } from "node:fs/promises";
import { getDb } from "../src/lib/db/client.server";
import { safeDbMessage } from "../src/lib/db/error-message.server";
import { auditLog, employees } from "../src/lib/db/schema";
import { planStaffImport } from "../src/lib/staff-import.server";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const file = args.find((a) => !a.startsWith("--"));
if (!file || args.some((a) => a.startsWith("--") && a !== "--apply")) {
  console.error("Usage: bun scripts/staff-import.ts staff.csv [--apply]");
  process.exit(1);
}
const csv = await readFile(file, "utf8");
const { db, sql: conn } = getDb();
try {
  await db.transaction(async (tx) => {
    const existing = await tx
      .select({ employeeId: employees.employeeId, username: employees.username })
      .from(employees);
    const plan = planStaffImport(csv, existing);
    if (plan.ignoredColumns.length)
      console.log(`Columns not used: ${plan.ignoredColumns.join(", ")}`);
    if (plan.errors.length) {
      console.error(`❌ Nothing was added. Fix these first:\n${plan.errors.join("\n")}`);
      process.exitCode = 1;
      return;
    }
    console.log(
      `New: ${plan.add.length} · already there, left as they are: ${plan.skipped.length}`,
    );
    for (const r of plan.add) console.log(`  + ${r.employeeId}  ${r.name}  (${r.role})`);
    if (!apply) {
      console.log("Check only. Run again with --apply to add them.");
      return;
    }
    if (!plan.add.length) return;
    await tx.insert(employees).values(plan.add);
    await tx.insert(auditLog).values(
      plan.add.map((r) => ({
        actorId: null,
        action: "staff.import",
        entity: "employee",
        entityId: r.employeeId,
        details: { role: r.role, by: "scripts/staff-import.ts" },
      })),
    );
    console.log("Adding…");
  });
  if (apply && !process.exitCode) console.log("✅ Done.");
} catch (e) {
  console.error(`❌ Nothing was added. ${safeDbMessage(e)}`);
  process.exitCode = 1;
} finally {
  await conn.end();
}
