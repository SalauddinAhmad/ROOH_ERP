// Server-only: the one read behind every HR and payroll screen. Who gets what is decided here from the
// database role: everybody their own leave and attendance and the HR lists; leave approvers all leave;
// staff.view all attendance; only module.hr anything about pay, resignations, letters and interviews.
import { eq } from "drizzle-orm";
import type { StaffIdentity } from "./auth.server";
import { getDb } from "./db/client.server";
import { employees } from "./db/schema";
import { serverPermsOf } from "./hr-store";
import { loadHrLists, loadPayrollState, loadPeople } from "./hr-state.server";
import { emptyPayroll, type PayrollState } from "./payroll-store";

export async function hrSnapshot(identity: StaffIdentity): Promise<PayrollState | null> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [actor] = await tx
      .select({ role: employees.role, loginActive: employees.loginActive })
      .from(employees)
      .where(eq(employees.employeeId, identity.employeeId));
    if (!actor?.loginActive) return null;
    const perms = serverPermsOf(actor.role);
    if (perms.includes("module.hr")) return loadPayrollState(tx);

    const me = identity.employeeId;
    const { manual, ...people } = await loadPeople(tx);
    const allLeaves = perms.includes("leave.approve");
    const allDays = perms.includes("staff.view");
    const own = <T>(byId: Record<string, T>): Record<string, T> =>
      byId[me] ? { [me]: byId[me] } : {};
    return {
      ...emptyPayroll(),
      ...(await loadHrLists(tx)),
      people: {
        employees:
          allLeaves || allDays ? people.employees : people.employees.filter((e) => e.id === me),
        leaves: allLeaves ? people.leaves : people.leaves.filter((l) => l.empId === me),
        checkins: allDays ? people.checkins : own(people.checkins),
      },
      manual: allDays ? manual : own(manual),
    };
  });
}
