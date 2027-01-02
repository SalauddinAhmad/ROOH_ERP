// Server-only: Employee ID, name and active state for the staff pickers of Store & Operations and
// Finance. Nothing else about a person leaves the server here.
import { asc } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { employees } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { allowed } from "./staff-write.server";

export interface StaffName {
  id: string;
  name: string;
  active: boolean;
}

/** Null for anyone who has neither Store & Operations nor Finance access. */
export async function staffNames(identity: StaffIdentity): Promise<StaffName[] | null> {
  if (
    !(await allowed(identity, "module.operations")) &&
    !(await allowed(identity, "module.finance"))
  )
    return null;
  const rows = await getDb()
    .db.select({ id: employees.employeeId, name: employees.name, status: employees.status })
    .from(employees)
    .orderBy(asc(employees.employeeId));
  return rows.map((r) => ({ id: r.id, name: r.name, active: r.status === "active" }));
}
