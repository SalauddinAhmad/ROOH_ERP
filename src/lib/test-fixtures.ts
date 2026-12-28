// Tests only. Builds staff records for the test that needs them. The app ships with no demo staff,
// so each test file seeds the people it uses through this module, with concrete values.
import type { Employee, Role } from "./staff-data";

export function staffFixture(id: string, role: Role, overrides: Partial<Employee> = {}): Employee {
  return {
    id,
    role,
    employeeType: "Academic",
    phone: "+880 1700-000000",
    email: `${id.toLowerCase()}@test.invalid`,
    workingHours: "08:00-16:00",
    leaveQuota: { Annual: 10, Special: 5, Short: 5, Early: 5 },
    password: "",
    name: `Test ${id}`,
    designation: "Test designation",
    department: "Test department",
    reportsTo: "",
    joined: "2020-01-01",
    jobSummary: "",
    responsibilities: [],
    checklist: [],
    kpis: [],
    history: [],
    ...overrides,
  };
}

/** Puts the given staff into the browser HR store and returns them. */
export async function seedStaff(staff: Employee[]): Promise<Employee[]> {
  const { hr } = await import("./hr-store");
  for (const e of staff) hr.upsertEmployee(e);
  return staff;
}
