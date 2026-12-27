import { describe, expect, it } from "vitest";
import { DrizzleQueryError } from "drizzle-orm";
import { safeDbMessage } from "./db/error-message.server";
import { planStaffImport, planStaffLogin } from "./staff-import.server";

const H = "Employee ID,Name,Role,Username,Phone,Email\n";
const db = [{ employeeId: "EMP-001", username: "nusrat" }];

describe("staff list import", () => {
  it("adds new staff and leaves existing records alone", () => {
    const p = planStaffImport(
      "\uFEFF" +
        H +
        "emp-001,Other Name,staff,,,\r\nEMP-050,রহিম উদ্দিন,HR / Admin,Rahim.U,01711-100000,R@School.BD\r\n\r\n",
      db,
    );
    expect(p.errors).toEqual([]);
    expect(p.skipped).toEqual(["emp-001"]);
    expect(p.add).toEqual([
      {
        employeeId: "EMP-050",
        name: "রহিম উদ্দিন",
        role: "hr_admin",
        username: "rahim.u",
        phone: "01711-100000",
        email: "r@school.bd",
      },
    ]);
  });
  it("reads a list saved with semicolons, also when a name holds one", () => {
    const p = planStaffImport('employee_id;name;role\nEMP-051;"Rahim; Uddin";teacher', db);
    expect(p.errors).toEqual([]);
    expect(p.add).toMatchObject([{ employeeId: "EMP-051", name: "Rahim; Uddin" }]);
  });
  it("adds nobody when one row is wrong, and names the row", () => {
    const p = planStaffImport(H + "EMP-050,A,teacher,,,\nEMP-051,B,principal,,,\n", db);
    expect(p.add).toEqual([]);
    expect(p.errors).toEqual([expect.stringMatching(/^Row 3: Role "principal"/)]);
  });
  it("refuses passwords, Super Admins and files that are not UTF-8", () => {
    expect(
      planStaffImport("employee_id,name,role,Password\nE1,A,staff,secret", []).errors[0],
    ).toMatch(/"Password"/);
    expect(planStaffImport(H + "EMP-050,A,super_admin,,,", []).errors[0]).toMatch(/Super Admin/);
    expect(planStaffImport(H + "EMP-050,\uFFFD,staff,,,", []).errors[0]).toMatch(/UTF-8/);
  });
  it("never lets one login name point at two people", () => {
    const err = (rows: string) => planStaffImport(H + rows, db).errors.join();
    expect(err("EMP-050,A,staff,,,\nemp-050,B,staff,,,")).toMatch(/Row 3: .*twice/);
    expect(err("EMP-050,A,staff,NUSRAT,,")).toMatch(/already used/);
    expect(err("EMP-050,A,staff,emp-001,,")).toMatch(/already used/);
    expect(err("nusrat,A,staff,,,")).toMatch(/someone's username/);
    expect(err("EMP-050,A,staff,same,,\nEMP-051,B,staff,same,,")).toMatch(/Row 3: .*already used/);
    expect(err("EMP-050,A,staff,emp-051,,\nEMP-051,B,staff,,,")).toMatch(/Row 3: .*username/);
  });
  it("catches missing columns, empty cells and phones damaged by Excel", () => {
    expect(planStaffImport("name,role\nA,staff", []).errors).toEqual([
      'Column "employee_id" is missing',
    ]);
    const e = planStaffImport(
      H +
        ",A,staff,,,\nEMP-050,,staff,,,\nEMP-051,B,staff,,1711100000,\nEMP-052,C,staff,,8.8E+12,x",
      [],
    ).errors;
    expect(e).toHaveLength(5);
  });
});

describe("staff login command", () => {
  const imported = {
    employeeId: "EMP-050",
    username: "rahim.u",
    loginActive: true,
    status: "active",
  };
  it("a password reset keeps the name and role, and the ID as stored", () => {
    expect(planStaffLogin({ id: "emp-050" }, [imported])).toEqual({
      update: "EMP-050",
      set: {},
      warning: null,
    });
    expect(
      planStaffLogin({ id: "EMP-050", name: "Rahim", role: "teacher", username: "Rahim.T" }, [
        imported,
      ]),
    ).toEqual({
      update: "EMP-050",
      set: { name: "Rahim", role: "teacher", username: "rahim.t" },
      warning: null,
    });
  });
  it("a new person needs a name and a known role", () => {
    expect(planStaffLogin({ id: "EMP-060", name: "A" }, [])).toMatchObject({
      error: expect.stringMatching(/new/),
    });
    expect(planStaffLogin({ id: "EMP-060", name: "A", role: "techer" }, [])).toMatchObject({
      error: expect.stringMatching(/Unknown role/),
    });
    expect(planStaffLogin({ id: "EMP-060", name: "A", role: "super_admin" }, [])).toEqual({
      create: { employeeId: "EMP-060", name: "A", role: "super_admin", username: null },
    });
  });
  it("refuses a name that belongs to someone else", () => {
    expect(planStaffLogin({ id: "RAHIM.U", name: "A", role: "staff" }, [imported])).toMatchObject({
      error: expect.stringMatching(/belongs to EMP-050/),
    });
    expect(
      planStaffLogin({ id: "EMP-051", username: "rahim.u" }, [
        { ...imported, employeeId: "EMP-051", username: null },
        imported,
      ]),
    ).toMatchObject({ error: expect.stringMatching(/belongs to EMP-050/) });
    expect(
      planStaffLogin({ id: "EMP-050" }, [
        imported,
        { ...imported, employeeId: "emp-050", username: null },
      ]),
    ).toMatchObject({ error: expect.stringMatching(/capital/) });
  });
});

describe("resetting a password with staff-login", () => {
  const off = { employeeId: "EMP-020", username: null, loginActive: false, status: "active" };
  it("leaves a turned-off login off and says so, unless --enable is given", () => {
    expect(planStaffLogin({ id: "EMP-020" }, [off])).toEqual({
      update: "EMP-020",
      set: {},
      warning: expect.stringMatching(/--enable/),
    });
    expect(planStaffLogin({ id: "EMP-020", enable: true }, [off])).toEqual({
      update: "EMP-020",
      set: { loginActive: true },
      warning: null,
    });
  });
  it("warns when the person has left", () => {
    expect(
      planStaffLogin({ id: "EMP-020" }, [{ ...off, loginActive: true, status: "resigned" }]),
    ).toMatchObject({ warning: expect.stringMatching(/resigned/) });
  });
  it("refuses an Employee ID the import would refuse", () => {
    expect(planStaffLogin({ id: "EMP 050", name: "A", role: "teacher" }, [])).toMatchObject({
      error: expect.stringMatching(/not allowed/),
    });
  });
});

describe("safeDbMessage", () => {
  it("never shows the parameters of a failed query", () => {
    const e = new DrizzleQueryError(
      "insert into employees",
      ["pbkdf2:aa:bb"],
      new Error("duplicate key"),
    );
    expect(e.message).toContain("pbkdf2");
    expect(safeDbMessage(e)).toBe("duplicate key");
    expect(safeDbMessage(new DrizzleQueryError("q", ["pbkdf2:aa:bb"]))).not.toContain("pbkdf2");
    expect(safeDbMessage(new Error("Password too short"))).toBe("Password too short");
  });
});

describe("staff list files that were saved wrongly", () => {
  const head = "employee_id,name,role,remarks\n";
  it("refuses Bengali names that Excel turned into question marks", () => {
    expect(planStaffImport(`${head}EMP-050,????? ??????,teacher,`, []).errors[0]).toMatch(
      /Row 2: .*CSV UTF-8/,
    );
    expect(planStaffImport(`${head}EMP-050,রহিম উদ্দিন,teacher,`, [])).toMatchObject({
      errors: [],
      add: [{ name: "রহিম উদ্দিন" }],
    });
  });
  it("refuses a stray quote or extra cells, so no person is dropped silently", () => {
    expect(
      planStaffImport(`${head}E1,A,staff,12" pipe\nE2,B,staff,\nE3,C,staff,`, []),
    ).toMatchObject({ add: [], errors: [expect.stringMatching(/wrong place/)] });
    expect(
      planStaffImport(`${head}E1,A,staff,12" pipe\nE2,B,staff,\nE3,C,staff,5" pipe`, []).add,
    ).toEqual([]);
    expect(planStaffImport(`${head}E1,A,staff,x,y`, []).errors[0]).toMatch(/More cells/);
    expect(
      planStaffImport(`\uFEFF${head}E1,"A, Jr",staff,"12"" pipe, new"\r\nE2,B,staff,\r\n`, []),
    ).toMatchObject({ errors: [], add: [{ name: "A, Jr" }, { employeeId: "E2" }] });
  });
  it("names the password column, and allows words that only contain those letters", () => {
    expect(planStaffImport("employee_id,name,role,Login PIN\nE1,A,staff,1", []).errors[0]).toMatch(
      /Login PIN/,
    );
    expect(planStaffImport("employee_id,name,role,Passport No\nE1,A,staff,1", [])).toMatchObject({
      errors: [],
      ignoredColumns: ["Passport No"],
    });
  });
});
