// Pure rules for creating and resetting staff server logins. No database here, so they are tested directly.
import { isRole } from "./hr-store";
import { holderRoleProblem } from "./role-grant-rules";

export const EMPLOYEE_ID_PATTERN = /^[A-Za-z0-9-]{3,20}$/;
export const USERNAME_PATTERN = /^[a-z0-9._-]{3,30}$/;

/** Checks what a manager typed for a new login. Returns the problem in English, or null when it is fine. */
export function accountInputProblem(input: {
  employeeId: string;
  name: string;
  role: string;
  username: string | null;
}): string | null {
  if (!EMPLOYEE_ID_PATTERN.test(input.employeeId))
    return "Employee ID must be 3–20 letters, digits or dashes";
  if (input.name.trim().length < 2) return "Name is required";
  if (!isRole(input.role)) return "Unknown role";
  if (input.username !== null && !USERNAME_PATTERN.test(input.username))
    return "Username must be 3–30 lowercase letters, digits, dots, dashes or underscores";
  return null;
}

/** Only a Super Admin can create or reset a Super Admin login. Other managers stop here. */
export function accountRoleProblem(actorRole: string, targetRole: string): string | null {
  if (targetRole === "super_admin" && actorRole !== "super_admin")
    return "Only a Super Admin can manage a Super Admin login";
  // Reset (or any change) of a login that already holds a Super Admin-only role.
  return holderRoleProblem(actorRole, targetRole);
}
