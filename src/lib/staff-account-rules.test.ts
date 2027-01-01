import { describe, expect, it } from "vitest";
import { accountInputProblem, accountRoleProblem } from "./staff-account-rules";

const ok = { employeeId: "EMP-050", name: "Rahim Uddin", role: "hr_admin", username: "rahim.u" };

describe("staff login input", () => {
  it("accepts a normal HR login with a username", () => {
    expect(accountInputProblem(ok)).toBeNull();
  });
  it("accepts a login with no username", () => {
    expect(accountInputProblem({ ...ok, username: null })).toBeNull();
  });
  it("refuses an Employee ID with spaces or symbols", () => {
    expect(accountInputProblem({ ...ok, employeeId: "EMP 050" })).toMatch(/Employee ID/);
    expect(accountInputProblem({ ...ok, employeeId: "EMP/050" })).toMatch(/Employee ID/);
  });
  it("refuses a name shorter than 2 characters", () => {
    expect(accountInputProblem({ ...ok, name: " A " })).toBe("Name is required");
  });
  it("refuses a role that is not in the system", () => {
    expect(accountInputProblem({ ...ok, role: "principal" })).toBe("Unknown role");
  });
  it("refuses a username with capitals or spaces", () => {
    expect(accountInputProblem({ ...ok, username: "Rahim U" })).toMatch(/Username/);
  });
});

describe("who may give a Super Admin login", () => {
  it("lets a Super Admin create or reset another Super Admin", () => {
    expect(accountRoleProblem("super_admin", "super_admin")).toBeNull();
  });
  it("stops an HR admin from creating a Super Admin", () => {
    expect(accountRoleProblem("hr_admin", "super_admin")).toMatch(/Only a Super Admin/);
  });
  it("lets an HR admin create an ordinary teacher or staff login", () => {
    expect(accountRoleProblem("hr_admin", "teacher")).toBeNull();
    expect(accountRoleProblem("hr_admin", "staff")).toBeNull();
  });
  it("stops an HR admin from resetting a Head Accountant's login", () => {
    expect(accountRoleProblem("hr_admin", "head_accountant")).toBe(
      "Only a Super Admin can change this person's role or login",
    );
  });
  it("stops an HR admin from resetting an accountant's login (finance-approval role)", () => {
    expect(accountRoleProblem("hr_admin", "accountant")).toBe(
      "Only a Super Admin can change this person's role or login",
    );
  });
});
