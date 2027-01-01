import { describe, expect, it } from "vitest";
import {
  defaultStaffRecord,
  directoryIdProblem,
  mergeServerStaff,
  loginToggleProblem,
  RECORD_MAX_CHARS,
  roleChangeProblem,
  staffRecordProblem,
  toStaffRecord,
} from "./staff-directory-rules";
import type { Employee } from "./staff-data";

const hr = { employeeId: "EMP-010", role: "hr_admin" };
const superAdmin = { employeeId: "EMP-001", role: "super_admin" };
const teacher = { employeeId: "EMP-100", role: "teacher" };

describe("roleChangeProblem", () => {
  // A17 (locked 1 Jan 2027): accountant is a finance-approval role, so only a Super Admin may give it.
  it("stops HR Admin from moving a teacher to accountant", () => {
    expect(roleChangeProblem(hr, teacher, "accountant")).toBe(
      "Only a Super Admin can give this role",
    );
  });

  it("stops HR Admin from giving Head Accountant", () => {
    expect(roleChangeProblem(hr, teacher, "head_accountant")).toBe(
      "Only a Super Admin can give this role",
    );
  });

  it("stops HR Admin from changing a Head Accountant's role", () => {
    expect(roleChangeProblem(hr, { employeeId: "EMP-020", role: "head_accountant" }, "staff")).toBe(
      "Only a Super Admin can change this person's role or login",
    );
  });

  it("lets HR Admin give an ordinary teacher or staff role", () => {
    expect(roleChangeProblem(hr, teacher, "staff")).toBeNull();
    expect(roleChangeProblem(hr, { employeeId: "EMP-101", role: "staff" }, "teacher")).toBeNull();
  });

  it("lets Super Admin give and change Head Accountant and finance roles", () => {
    expect(roleChangeProblem(superAdmin, teacher, "head_accountant")).toBeNull();
    expect(roleChangeProblem(superAdmin, teacher, "accountant")).toBeNull();
    expect(
      roleChangeProblem(superAdmin, { employeeId: "EMP-020", role: "head_accountant" }, "staff"),
    ).toBeNull();
  });

  it("stops HR Admin from promoting themselves (self-edit)", () => {
    expect(roleChangeProblem(hr, hr, "head_accountant")).toBe("You cannot change your own role");
  });

  it("stops HR Admin from granting Super Admin", () => {
    expect(roleChangeProblem(hr, teacher, "super_admin")).toBe(
      "Only a Super Admin can change a Super Admin role",
    );
  });

  it("stops HR Admin from changing a Super Admin's role", () => {
    expect(roleChangeProblem(hr, superAdmin, "staff")).toBe(
      "Only a Super Admin can change a Super Admin role",
    );
  });

  it("lets Super Admin change a Super Admin role", () => {
    expect(
      roleChangeProblem(superAdmin, { employeeId: "EMP-002", role: "super_admin" }, "staff"),
    ).toBeNull();
  });

  it("stops anyone from changing their own role", () => {
    expect(roleChangeProblem(hr, { employeeId: "EMP-010", role: "hr_admin" }, "teacher")).toBe(
      "You cannot change your own role",
    );
  });

  it("rejects a role that does not exist", () => {
    expect(roleChangeProblem(superAdmin, teacher, "principal")).toBe("Unknown role");
  });
});

describe("loginToggleProblem", () => {
  it("lets HR Admin switch off a teacher's login", () => {
    expect(loginToggleProblem(hr, teacher, false)).toBeNull();
  });

  it("stops a person from switching off their own login", () => {
    expect(loginToggleProblem(hr, hr, false)).toBe("You cannot switch off your own login");
  });

  it("stops HR Admin from switching off a Super Admin login", () => {
    expect(loginToggleProblem(hr, superAdmin, false)).toBe(
      "Only a Super Admin can change a Super Admin login",
    );
  });
});

describe("staffRecordProblem (full profile)", () => {
  const base = () => defaultStaffRecord("EMP-100", "teacher");

  it("accepts a default record", () => {
    expect(staffRecordProblem(base())).toBeNull();
  });

  it("accepts a record with a 60,000-character photo and HR file fields", () => {
    const r = {
      ...base(),
      name: "Rahim Uddin",
      profile: { photo: "data:image/jpeg;base64," + "A".repeat(60000), campus: "Campus-1" },
      checklist: [{ id: "c1", title: "Attendance register", proof: "check" }],
      kpis: [{ id: "k1", name: "Results", target: "90%", weight: 40, score: 85 }],
      history: [80, 90, 100],
    };
    expect(staffRecordProblem(r)).toBeNull();
  });

  it("rejects a record over 262144 characters", () => {
    const r = { ...base(), jobSummary: "x".repeat(RECORD_MAX_CHARS) };
    expect(staffRecordProblem(r)).toBe("Staff record is too large");
  });

  it("rejects a checklist item with an unknown proof type", () => {
    const r = { ...base(), checklist: [{ id: "c1", title: "Sign", proof: "video" }] };
    expect(staffRecordProblem(r)).toBe("Checklist items are not valid");
  });

  it("rejects history that is not numbers", () => {
    expect(staffRecordProblem({ ...base(), history: ["80"] })).toBe(
      "History must be a list of numbers",
    );
  });

  it("rejects an unknown role", () => {
    expect(staffRecordProblem({ ...base(), role: "principal" })).toBe("Unknown role");
  });

  it("rejects a record with no employee ID", () => {
    expect(staffRecordProblem({ ...base(), id: "" })).toBe("Employee ID is required");
  });

  it("rejects a leave quota missing a type", () => {
    expect(
      staffRecordProblem({ ...base(), leaveQuota: { Annual: 14, Special: 5, Short: 6 } }),
    ).toBe("Leave quota is not valid");
  });
});

describe("directoryIdProblem", () => {
  it("accepts ROOH-0042 and rejects a space or a 21-character ID", () => {
    expect(directoryIdProblem("ROOH-0042")).toBeNull();
    expect(directoryIdProblem("ROOH 42")).toBe(
      "Employee ID must be 3–20 letters, digits or dashes",
    );
    expect(directoryIdProblem("A".repeat(21))).toBe(
      "Employee ID must be 3–20 letters, digits or dashes",
    );
  });

  it("rejects an ID shorter than 3 characters", () => {
    expect(directoryIdProblem("AB")).toBe("Employee ID must be 3–20 letters, digits or dashes");
  });
});

describe("mergeServerStaff", () => {
  it("a person unknown to this browser gets the server's values and the browser defaults", () => {
    const e = mergeServerStaff(undefined, {
      id: "ROOH-0042",
      role: "teacher",
      name: "Rahim Uddin",
    });
    expect(e.id).toBe("ROOH-0042");
    expect(e.name).toBe("Rahim Uddin");
    expect(e.role).toBe("teacher");
    expect(e.designation).toBe("Teacher");
    expect(e.password).toBe("");
    expect(e.loginActive).toBe(true);
    expect(e.leaveQuota.Annual).toBe(14);
    expect(e.employeeType).toBe("Academic");
  });

  it("a field the server does not hold keeps the browser value", () => {
    const known = {
      ...defaultStaffRecord("ROOH-0042", "teacher"),
      name: "Old name",
      jobSummary: "Browser summary",
      department: "Academic Department",
      password: "browser-only",
      loginActive: false,
    };
    const e = mergeServerStaff(known, { id: "ROOH-0042", role: "hr_admin", name: "Rahim Uddin" });
    expect(e.name).toBe("Rahim Uddin");
    expect(e.role).toBe("hr_admin");
    expect(e.jobSummary).toBe("Browser summary");
    expect(e.department).toBe("Academic Department");
    expect(e.password).toBe("browser-only");
    expect(e.loginActive).toBe(false);
  });

  it("a field the server holds replaces the browser value, even when empty", () => {
    const known = {
      ...defaultStaffRecord("ROOH-0042", "teacher"),
      phone: "01700000000",
      password: "",
      loginActive: true,
    };
    const e = mergeServerStaff(known, {
      id: "ROOH-0042",
      role: "teacher",
      name: "Rahim",
      phone: "",
      jobSummary: "Server summary",
    });
    expect(e.phone).toBe("");
    expect(e.jobSummary).toBe("Server summary");
  });

  it("takes the login state from the server when the person has a login", () => {
    const known = {
      ...defaultStaffRecord("ROOH-0042", "teacher"),
      password: "",
      loginActive: true,
    };
    const off = mergeServerStaff(known, { id: "ROOH-0042", role: "teacher", name: "Rahim" }, false);
    expect(off.loginActive).toBe(false);
    const on = mergeServerStaff(
      { ...known, loginActive: false },
      { id: "ROOH-0042", role: "teacher", name: "Rahim" },
      true,
    );
    expect(on.loginActive).toBe(true);
  });

  it("keeps the browser login state when the person has no login on the server", () => {
    const known = {
      ...defaultStaffRecord("ROOH-0042", "teacher"),
      password: "",
      loginActive: false,
    };
    const e = mergeServerStaff(known, { id: "ROOH-0042", role: "teacher", name: "Rahim" });
    expect(e.loginActive).toBe(false);
  });
});

describe("toStaffRecord", () => {
  it("removes password, passwordHash, loginActive and authVersion before sending", () => {
    const e: Employee = {
      ...defaultStaffRecord("EMP-100", "teacher"),
      password: "",
      passwordHash: "pbkdf2$...",
      loginActive: true,
      authVersion: 3,
    };
    const r = toStaffRecord(e) as Partial<
      Record<"id" | "password" | "passwordHash" | "loginActive" | "authVersion", unknown>
    >;
    expect(r.password).toBeUndefined();
    expect(r.passwordHash).toBeUndefined();
    expect(r.loginActive).toBeUndefined();
    expect(r.authVersion).toBeUndefined();
    expect(r.id).toBe("EMP-100");
  });
});
