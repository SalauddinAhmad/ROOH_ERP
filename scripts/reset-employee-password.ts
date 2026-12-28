export {};
// Gives one existing employee a new password and signs out their sessions.
// Run on the server, with DATABASE_URL set in the environment (never paste it in chat):
//   bun scripts/reset-employee-password.ts EMP000
// The new password is printed once. Save it; it cannot be shown again.
const employeeId = process.argv[2];
if (!employeeId) {
  console.error("Usage: bun scripts/reset-employee-password.ts <EmployeeID>");
  process.exit(1);
}
if (!process.env["DATABASE_URL"]) {
  console.error("DATABASE_URL is not set. Nothing was changed.");
  process.exit(1);
}

const { resetEmployeePassword } = await import("../src/lib/employee-import.server");
const result = await resetEmployeePassword(employeeId, "cli:reset-employee-password");
if (!result) {
  console.error(`No employee with ID ${employeeId}. Nothing was changed.`);
  process.exit(1);
}
console.log(`${result.employeeId} new password: ${result.password}`);
console.log("Shown only now. Keep this output private.");
