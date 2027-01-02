import { beforeEach, describe, expect, it } from "vitest";

// Minimal browser storage so the store persists like in the app.
const mem = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  },
});
const { settings, getSettings, __resetSettings } = await import("./settings-store");
const { findEmployee, getEmployee, __resetHR } = await import("./hr-store");
const { saveStaffSession, staffSessionValid } = await import("./session");
const { seedStaff, staffFixture } = await import("./test-fixtures");

beforeEach(() => {
  mem.clear();
  __resetSettings();
  __resetHR();
});
const ok = (r: string | null) => expect(r).toBeNull();
describe("User logins", () => {
  // The app ships with no staff or logins: the Managing Director and one teacher are created here.
  beforeEach(async () => {
    await seedStaff([
      staffFixture("EMP-000", "super_admin", { name: "Managing Director" }),
      staffFixture("EMP-001", "teacher", { name: "Test Teacher" }),
      staffFixture("EMP-002", "staff", { name: "Test Staff" }),
    ]);
    ok(
      await settings.saveUser(
        { empId: "EMP-000", username: "md.rooh", role: "Super Admin", active: true },
        "MdPass1234",
        true,
      ),
    );
    ok(
      await settings.saveUser(
        { empId: "EMP-001", username: "teacher.rooh", role: "Teacher", active: true },
        "TeachPass1234",
        true,
      ),
    );
  });
  it("creates, edits, toggles, removes", async () => {
    ok(
      await settings.saveUser(
        { empId: "EMP-002", username: "Teacher.One", role: "Teacher", active: true },
        "secret123",
        true,
      ),
    );
    expect(getSettings().users.find((u) => u.empId === "EMP-002")!.username).toBe("teacher.one");
    ok(
      await settings.saveUser(
        { empId: "EMP-002", username: "teacher.two", role: "Staff", active: true },
        "",
        false,
      ),
    );
    settings.toggleUser("EMP-002");
    expect(getSettings().users.find((u) => u.empId === "EMP-002")!.active).toBe(false);
    ok(settings.removeUser("EMP-002"));
    expect(JSON.stringify(getSettings())).not.toContain("secret123");
  });
  it("enforces unique username, one login per employee, password and MD protection", async () => {
    expect(
      await settings.saveUser(
        { empId: "EMP-002", username: "md.rooh", role: "Teacher", active: true },
        "secret123",
        true,
      ),
    ).toMatch(/taken/);
    expect(
      await settings.saveUser(
        { empId: "EMP-001", username: "other.name", role: "Teacher", active: true },
        "secret123",
        true,
      ),
    ).toMatch(/already has/);
    expect(
      await settings.saveUser(
        { empId: "EMP-002", username: "short.pw", role: "Teacher", active: true },
        "123",
        true,
      ),
    ).toMatch(/8 characters/);
    expect(
      await settings.saveUser(
        { empId: "EMP-002", username: "a b", role: "Teacher", active: true },
        "secret123",
        true,
      ),
    ).toMatch(/Username/);
    expect(
      await settings.saveUser(
        { empId: "EMP-099", username: "ghost.user", role: "Teacher", active: true },
        "",
        false,
      ),
    ).toMatch(/not found/);
    expect(settings.removeUser("EMP-000")).toMatch(/cannot/);
  });
  it("applies a new password without storing it in plaintext", async () => {
    ok(
      await settings.saveUser(
        { empId: "EMP-002", username: "new.account", role: "Teacher", active: true },
        "NewPass123",
        true,
      ),
    );
    expect((await findEmployee("EMP-002", "NewPass123"))?.id).toBe("EMP-002");
    expect(await findEmployee("EMP-002", "123456")).toBeNull();
    expect(mem.get("rooh-hr-store-v2")).not.toContain("NewPass123");
  });
  it("keeps the password on blank edit and uses the same employee role for permissions", async () => {
    ok(
      await settings.saveUser(
        { empId: "EMP-002", username: "new.account", role: "Teacher", active: true },
        "NewPass123",
        true,
      ),
    );
    ok(
      await settings.saveUser(
        { empId: "EMP-002", username: "new.account", role: "Accountant", active: true },
        "",
        false,
      ),
    );
    expect((await findEmployee("EMP-002", "NewPass123"))?.role).toBe("accountant");
    expect(getEmployee("EMP-002")?.role).toBe("accountant");
  });
  it("disabled and removed accounts cannot use Employee ID fallback", async () => {
    ok(
      await settings.saveUser(
        { empId: "EMP-002", username: "new.account", role: "Teacher", active: true },
        "NewPass123",
        true,
      ),
    );
    settings.toggleUser("EMP-002");
    expect(await findEmployee("EMP-002", "NewPass123")).toBeNull();
    settings.toggleUser("EMP-002");
    expect((await findEmployee("EMP-002", "NewPass123"))?.id).toBe("EMP-002");
    settings.removeUser("EMP-002");
    expect(await findEmployee("EMP-002", "123456")).toBeNull();
    expect(await findEmployee("EMP-002", "NewPass123")).toBeNull();
  });
  it("password reset revokes the existing session", async () => {
    saveStaffSession("EMP-001");
    expect(staffSessionValid("EMP-001")).toBe(true);
    ok(
      await settings.saveUser(
        { empId: "EMP-001", username: "teacher.rooh", role: "Teacher", active: true },
        "ResetPass123",
        false,
      ),
    );
    expect(staffSessionValid("EMP-001")).toBe(false);
    expect(await findEmployee("EMP-001", "123456")).toBeNull();
    expect((await findEmployee("EMP-001", "ResetPass123"))?.id).toBe("EMP-001");
  });
  it("protects the Managing Director from disabling or demotion", async () => {
    expect(settings.toggleUser("EMP-000")).toMatch(/cannot/);
    expect(
      await settings.saveUser(
        { empId: "EMP-000", username: "md.rooh", role: "Staff", active: true },
        "",
        false,
      ),
    ).toMatch(/Super Admin/);
  });
});
