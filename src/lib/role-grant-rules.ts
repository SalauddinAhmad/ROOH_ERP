// Who may give a role, and who may change the role or login of someone who already holds one (A17).
// Locked rule (1 Jan 2027): only a Super Admin may give or change Super Admin, Head Accountant,
// or any finance-approval role. HR may give only ordinary teacher and staff roles.
// Pure: no database here, so these rules are tested directly.
import { FINANCE_APP_ROLES } from "./workflow-rules";

/** Roles only a Super Admin may give, or change in someone who already holds them. */
export const SUPER_ADMIN_ONLY_ROLES: readonly string[] = [
  "super_admin",
  "head_accountant",
  // Handles cash at the counter: HR must not create one or take over its login.
  "canteen_cashier",
  ...FINANCE_APP_ROLES,
];

/** Roles any non-Super Admin manager may give. */
export const HR_GRANTABLE_ROLES: readonly string[] = ["teacher", "staff"];

/** Giving a role: a new login, a role change, or a new directory record. Returns a refusal or null. */
export function grantRoleProblem(actorRole: string, newRole: string): string | null {
  if (actorRole === "super_admin") return null;
  if (SUPER_ADMIN_ONLY_ROLES.includes(newRole)) return "Only a Super Admin can give this role";
  if (!HR_GRANTABLE_ROLES.includes(newRole)) return "HR can give only teacher or staff roles";
  return null;
}

/** Changing the role or login of someone who already holds a Super Admin-only role. */
export function holderRoleProblem(actorRole: string, currentRole: string): string | null {
  if (actorRole === "super_admin") return null;
  if (SUPER_ADMIN_ONLY_ROLES.includes(currentRole))
    return "Only a Super Admin can change this person's role or login";
  return null;
}

/**
 * The roles this actor may pick in a role selector. Derived from grantRoleProblem, so the screen
 * and the server can never disagree about who may be given which role.
 */
export function assignableRolesFor<R extends string>(
  actorRole: string,
  allRoles: readonly R[],
): R[] {
  return allRoles.filter((role) => grantRoleProblem(actorRole, role) === null);
}
