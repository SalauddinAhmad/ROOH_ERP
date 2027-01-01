import { describe, expect, it } from "vitest";
import {
  grantRoleProblem,
  holderRoleProblem,
  HR_GRANTABLE_ROLES,
  SUPER_ADMIN_ONLY_ROLES,
} from "./role-grant-rules";
import { FINANCE_APP_ROLES } from "./workflow-rules";

const ONLY_SUPER = "Only a Super Admin can give this role";
const HR_LIMIT = "HR can give only teacher or staff roles";
const CHANGE_HOLDER = "Only a Super Admin can change this person's role or login";

describe("which roles are Super Admin only (A17)", () => {
  it("covers Super Admin, Head Accountant and every finance-approval role", () => {
    expect(SUPER_ADMIN_ONLY_ROLES).toEqual(
      expect.arrayContaining(["super_admin", "head_accountant", ...FINANCE_APP_ROLES]),
    );
    expect(SUPER_ADMIN_ONLY_ROLES).toContain("accountant");
  });

  it("lets HR give only teacher and staff", () => {
    expect([...HR_GRANTABLE_ROLES].sort()).toEqual(["staff", "teacher"]);
  });
});

describe("HR Admin giving a role", () => {
  it.each(["super_admin", "head_accountant", "accountant"])("refuses %s", (role) => {
    expect(grantRoleProblem("hr_admin", role)).toBe(ONLY_SUPER);
  });

  it("refuses hr_admin too: HR may give only teacher or staff", () => {
    expect(grantRoleProblem("hr_admin", "hr_admin")).toBe(HR_LIMIT);
  });

  it("refuses an unknown role string", () => {
    expect(grantRoleProblem("hr_admin", "principal")).toBe(HR_LIMIT);
  });

  it.each(["teacher", "staff"])("allows %s", (role) => {
    expect(grantRoleProblem("hr_admin", role)).toBeNull();
  });
});

describe("Super Admin giving a role", () => {
  it.each(["super_admin", "head_accountant", "accountant", "hr_admin", "teacher", "staff"])(
    "allows %s",
    (role) => {
      expect(grantRoleProblem("super_admin", role)).toBeNull();
    },
  );
});

describe("changing the holder of a Super Admin-only role", () => {
  it.each(["super_admin", "head_accountant", "accountant"])(
    "HR Admin cannot change a %s holder",
    (role) => {
      expect(holderRoleProblem("hr_admin", role)).toBe(CHANGE_HOLDER);
    },
  );

  it.each(["teacher", "staff", "hr_admin"])("HR Admin can change a %s holder", (role) => {
    expect(holderRoleProblem("hr_admin", role)).toBeNull();
  });

  it("Super Admin can change any holder", () => {
    expect(holderRoleProblem("super_admin", "head_accountant")).toBeNull();
    expect(holderRoleProblem("super_admin", "super_admin")).toBeNull();
  });
});

describe("escalation paths closed by these rules", () => {
  it("HR cannot promote a teacher to Head Accountant", () => {
    expect(grantRoleProblem("hr_admin", "head_accountant")).toBe(ONLY_SUPER);
  });

  it("HR cannot move a Head Accountant to a lower role and back", () => {
    // Demotion is a change of a protected holder, so HR is refused at the first step.
    expect(holderRoleProblem("hr_admin", "head_accountant")).toBe(CHANGE_HOLDER);
  });
});
