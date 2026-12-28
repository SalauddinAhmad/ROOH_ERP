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
const school = { name: "", type: "Primary School", phone: "", email: "", address: "" };

describe("School", () => {
  it("adds, edits, and persists", () => {
    ok(settings.saveSchool({ ...school, name: "  New Wing " }));
    const s = getSettings().schools.find((x) => x.name === "New Wing")!;
    ok(settings.saveSchool({ ...s, name: "Renamed Wing" }));
    expect(getSettings().schools.find((x) => x.id === s.id)!.name).toBe("Renamed Wing");
    expect(mem.get("rooh-settings-store-v1")).toContain("Renamed Wing");
  });
  it("rejects empty, duplicate and bad email", () => {
    expect(settings.saveSchool(school)).toMatch(/name/);
    expect(settings.saveSchool({ ...school, name: "rooh international school" })).toMatch(/exists/);
    expect(settings.saveSchool({ ...school, name: "X", email: "bad" })).toMatch(/email/);
  });
  it("never removes the last school", () => {
    const ids = getSettings().schools.map((s) => s.id);
    ok(settings.removeSchool(ids[0]!));
    expect(settings.removeSchool(ids[1]!)).toMatch(/At least one/);
  });
});

describe("Session", () => {
  it("adds and edits without overlap", () => {
    ok(settings.saveSession("2031-01-01", "2031-12-31"));
    const s = getSettings().sessions.find((x) => x.name === "2031-2032")!;
    ok(settings.saveSession("2031-02-01", "2031-12-31", s.id));
    expect(settings.saveSession("2026-06-01", "2026-07-01")).toMatch(/overlap|exists/);
    expect(settings.saveSession("2040-05-01", "2040-01-01")).toMatch(/after/);
  });
  it("switches active session and protects it", () => {
    settings.setActive("S-2027");
    expect(getSettings().activeSession).toBe("S-2027");
    expect(settings.removeSession("S-2027")).toMatch(/active/);
    ok(settings.removeSession("S-2026"));
  });
});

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

describe("ID prefix", () => {
  it("one per type per session, editable, validated", () => {
    expect(settings.savePrefix("Student", "NEW-")).toMatch(/already set/);
    const p = getSettings().prefixes.find((x) => x.type === "Student")!;
    ok(settings.savePrefix("Student", "ris-27-", p.id));
    expect(getSettings().prefixes.find((x) => x.id === p.id)!.prefix).toBe("RIS-27-");
    expect(settings.savePrefix("Employee", "!!", undefined)).toMatch(/Prefix/);
    settings.removePrefix(p.id);
    ok(settings.savePrefix("Student", "RIS-"));
  });
});

describe("Attendance period", () => {
  it("adds, edits, validates times and names", () => {
    ok(settings.savePeriod("Ramadan", "09:00", "14:00"));
    const p = getSettings().periods.find((x) => x.name === "Ramadan")!;
    ok(settings.savePeriod("Ramadan shift", "09:30", "14:00", p.id));
    expect(getSettings().periods.find((x) => x.id === p.id)!.start).toBe("09:30");
    expect(settings.savePeriod("", "09:00", "10:00")).toMatch(/name/);
    expect(settings.savePeriod("Late", "15:00", "10:00")).toMatch(/after/);
    expect(settings.savePeriod("day shift", "10:00", "11:00")).toMatch(/exists/);
    settings.removePeriod(p.id);
    expect(getSettings().periods.some((x) => x.id === p.id)).toBe(false);
  });
});
