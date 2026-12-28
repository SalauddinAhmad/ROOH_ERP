// Imports real staff from a CSV file into the employees table.
// Run on the server, with DATABASE_URL set in the environment (never paste it in chat):
//   bun scripts/import-employees.ts path/to/staff.csv
// Dry run first (checks the file, writes nothing):
//   bun scripts/import-employees.ts path/to/staff.csv --check
import { readFileSync } from "node:fs";
import { parseEmployeeCsv } from "../src/lib/employee-csv";

const [file, flag] = process.argv.slice(2);
if (!file) {
  console.error("Usage: bun scripts/import-employees.ts <staff.csv> [--check]");
  process.exit(1);
}

const parsed = parseEmployeeCsv(readFileSync(file, "utf8"));
if (parsed.errors.length) {
  console.error("The file has problems. Nothing was written:");
  for (const e of parsed.errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log(`${parsed.rows.length} staff rows look correct.`);
if (flag === "--check") process.exit(0);

if (!process.env["DATABASE_URL"]) {
  console.error("DATABASE_URL is not set. Nothing was written.");
  process.exit(1);
}

const { importEmployees } = await import("../src/lib/employee-import.server");
const result = await importEmployees(parsed.rows, "cli:import-employees");
console.log(`Added: ${result.added.length}. Already present (skipped): ${result.skipped.length}.`);
for (const a of result.added) {
  if (a.password) console.log(`  ${a.employeeId} generated password: ${a.password}`);
}
if (result.added.some((a) => a.password)) {
  console.log(
    "Generated passwords are shown only now. Give each person theirs and keep this output private.",
  );
}
