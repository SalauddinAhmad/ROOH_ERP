import { beforeEach, describe, expect, it } from "vitest";

const mem = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  },
});
const { __resetSettings, settings } = await import("./settings-store");
const { __resetHR, findEmployee, getEmployee, hr, permsOf } = await import("./hr-store");
const {
  applyServerCheck,
  clearSession,
  endStaffSession,
  isServerSession,
  ownsStaffSession,
  saveServerStaffSession,
  saveSession,
  saveStaffSession,
  serverSessionEnded,
  staffSessionValid,
} = await import("./session");
const { seedStaff, staffFixture } = await import("./test-fixtures");
const { getFees, clearFeeCache } = await import("./fee-store");
beforeEach(() => {
  mem.clear();
  __resetSettings();
  __resetHR();
});

describe("staff login made by the central server", () => {
  // The app ships with no staff or logins: the Managing Director and one teacher are created here.
  beforeEach(async () => {
    await seedStaff([
      staffFixture("EMP-000", "super_admin", { name: "Managing Director" }),
      staffFixture("EMP-001", "teacher", { name: "Test Teacher" }),
    ]);
    const error = await settings.saveUser(
      { empId: "EMP-001", username: "teacher.rooh", role: "Teacher", active: true },
      "TeachPass1234",
      true,
    );
    expect(error).toBeNull();
  });

  it("lets in staff this browser has never seen, without a demo password", async () => {
    expect(
      saveServerStaffSession({ employeeId: "EMP-900", name: "New Teacher", role: "teacher" }),
    ).toBe(true);
    expect(staffSessionValid("EMP-900")).toBe(true);
    expect(isServerSession()).toBe(true);
    expect(getEmployee("EMP-900")).toMatchObject({ name: "New Teacher", role: "teacher" });
    expect(await findEmployee("EMP-900", "")).toBeNull();
    expect(await findEmployee("EMP-900", "123456")).toBeNull();
  });
  it("uses the server's name and role, and the lowest access for an unknown one", () => {
    saveServerStaffSession({ employeeId: "EMP-001", name: "x", role: "accountant" });
    expect(getEmployee("EMP-001")).toMatchObject({ role: "accountant", name: "x" });
    saveServerStaffSession({ employeeId: "EMP-001", name: "x", role: "boss" });
    expect(permsOf(getEmployee("EMP-001")!)).toEqual([]);
  });
  it("lets the server's answer replace an off flag this browser remembered", () => {
    // Turned off, seen by this browser, then turned on again on the server.
    hr.upsertEmployee({ ...getEmployee("EMP-001")!, loginActive: false });
    expect(saveStaffSession("EMP-001")).toBe(false);
    expect(saveServerStaffSession({ employeeId: "EMP-001", name: "x", role: "teacher" })).toBe(
      true,
    );
    expect(getEmployee("EMP-001")!.loginActive).toBe(true);
    expect(staffSessionValid("EMP-001")).toBe(true);
    expect(permsOf(getEmployee("EMP-001")!).length).toBeGreaterThan(0);
  });
  it("does not let the browser-only user list block a server login", () => {
    expect(settings.toggleUser("EMP-001")).toBeNull();
    expect(saveStaffSession("EMP-001")).toBe(false);
    expect(saveServerStaffSession({ employeeId: "EMP-001", name: "x", role: "teacher" })).toBe(
      true,
    );
    expect(staffSessionValid("EMP-001")).toBe(true);
    // Only the server ends this session.
    expect(applyServerCheck({ status: "signed-out" }, "EMP-001")).toBe(false);
    expect(ownsStaffSession("EMP-001")).toBe(false);
  });
  it("keeps the remembered off flag when only a name or role is copied from the server", () => {
    hr.upsertEmployee({ ...getEmployee("EMP-001")!, loginActive: false });
    hr.syncServerStaff({ employeeId: "EMP-001", name: "y", role: "staff" });
    expect(getEmployee("EMP-001")).toMatchObject({ name: "y", loginActive: false });
  });
  it("demo login and sign out drop the server mark", () => {
    const me = { employeeId: "EMP-001", name: "x", role: "teacher" };
    saveServerStaffSession(me);
    saveStaffSession("EMP-000");
    expect(isServerSession()).toBe(false);
    saveServerStaffSession(me);
    clearSession();
    expect(isServerSession()).toBe(false);
  });
  it("ends only when the server says so, never because of an outage", () => {
    const employee = { employeeId: "EMP-001", name: "x", role: "teacher" };
    expect(serverSessionEnded({ status: "signed-out" }, "EMP-001")).toBe(true);
    expect(serverSessionEnded({ status: "ok", employee }, "EMP-002")).toBe(true);
    expect(serverSessionEnded({ status: "ok", employee }, "EMP-001")).toBe(false);
    expect(serverSessionEnded({ status: "error" }, "EMP-001")).toBe(false);
    expect(serverSessionEnded({ status: "no-db" }, "EMP-001")).toBe(false);
  });
  it("an old tab never ends the login another person made later", () => {
    const a = { employeeId: "EMP-001", name: "A", role: "teacher" },
      b = { employeeId: "EMP-900", name: "B", role: "teacher" };
    saveServerStaffSession(a);
    saveServerStaffSession(b);
    expect(applyServerCheck({ status: "ok", employee: b }, "EMP-001")).toBe(false);
    expect(applyServerCheck({ status: "signed-out" }, "EMP-001")).toBe(false);
    endStaffSession("EMP-001");
    expect(ownsStaffSession("EMP-900") && isServerSession()).toBe(true);
    expect(applyServerCheck({ status: "ok", employee: b }, "EMP-900")).toBe(true);
    expect(applyServerCheck({ status: "error" }, "EMP-900")).toBe(true);
    expect(applyServerCheck({ status: "signed-out" }, "EMP-900")).toBe(false);
    expect(ownsStaffSession("EMP-900")).toBe(false);
  });
  it("leaves a demo login alone, and marks a server login made before the mark existed", () => {
    saveStaffSession("EMP-001");
    for (const status of ["no-db", "signed-out", "error"] as const)
      expect(applyServerCheck({ status }, "EMP-001")).toBe(true);
    expect(isServerSession()).toBe(false);
    expect(
      applyServerCheck(
        { status: "ok", employee: { employeeId: "EMP-001", name: "A", role: "teacher" } },
        "EMP-001",
      ),
    ).toBe(true);
    expect(isServerSession()).toBe(true);
  });
  it("a guardian login ends the staff login in this browser", () => {
    saveServerStaffSession({ employeeId: "EMP-001", name: "A", role: "teacher" });
    saveSession("RIS-2026-001");
    expect(ownsStaffSession("EMP-001") || isServerSession()).toBe(false);
    expect(mem.get("rooh-portal-student")).toBe("RIS-2026-001");
  });
  it("keeps the server's role after a reload, and does not write over another tab's changes", () => {
    hr.syncServerStaff({ employeeId: "EMP-014", name: "Karim", role: "staff" });
    const other = JSON.parse(mem.get("rooh-hr-store-v2")!);
    other.financeLimit = 777;
    mem.set("rooh-hr-store-v2", JSON.stringify(other));
    hr.syncServerStaff({ employeeId: "EMP-900", name: "New", role: "teacher" });
    expect(JSON.parse(mem.get("rooh-hr-store-v2")!).financeLimit).toBe(777);
    expect(getEmployee("EMP-014")).toMatchObject({ role: "staff", name: "Karim" });
  });
  it("an open login ends when it is turned off or its password changes", () => {
    saveStaffSession("EMP-001");
    expect(staffSessionValid("EMP-001")).toBe(true);
    settings.toggleUser("EMP-001");
    expect(staffSessionValid("EMP-001")).toBe(false);
    settings.toggleUser("EMP-001");
    mem.set("rooh-staff-session-version", "99");
    expect(staffSessionValid("EMP-001")).toBe(false);
  });
});

describe("fee records cached in this browser", () => {
  const KEY = "rooh-fee-store-v1";
  const cached = JSON.stringify({ invoices: [{ id: "IN-1", studentId: "S-1", amount: 5500 }] });
  beforeEach(() => {
    clearFeeCache();
    mem.set(KEY, cached);
    expect(getFees().invoices).toHaveLength(1);
  });

  it("are forgotten on sign-out", () => {
    clearSession();
    expect(mem.has(KEY)).toBe(false);
    expect(getFees().invoices).toEqual([]);
  });

  it("are forgotten when somebody else signs in, staff or guardian", () => {
    saveServerStaffSession({ employeeId: "EMP-900", name: "HR", role: "hr_admin" });
    expect(getFees().invoices).toEqual([]);
    mem.set(KEY, cached);
    saveSession("S-2");
    expect(mem.has(KEY)).toBe(false);
  });
});
