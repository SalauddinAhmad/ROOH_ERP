import { beforeEach, describe, expect, it, vi } from "vitest";

// The password, lockout and open/closed rules live on the server (guardian-login.server.test.ts).
// These tests cover what this store does with the server's answers, using a small in-memory fake.
const fake = vi.hoisted(() => ({
  pw: new Map<string, string>(),
  fails: new Map<string, number>(),
}));
vi.mock("./guardian-login.functions", () => ({
  setGuardianPasswordFn: async ({ data }: { data: { studentId: string; password: string } }) => {
    if (data.password.length < 6)
      return { ok: false, message: "Password must be at least 6 characters." };
    fake.pw.set(data.studentId, data.password);
    fake.fails.delete(data.studentId);
    return { ok: true };
  },
  setGuardianActiveFn: async () => ({ ok: true }),
  guardianVerifyCodeFn: async () => ({ ok: false, message: "The code is not correct." }),
  listGuardianLoginsFn: async () => ({ rows: [] }),
  guardianSignInFn: async ({ data }: { data: { studentId: string; password: string } }) => {
    const n = fake.fails.get(data.studentId) ?? 0;
    if (n >= 5) return { ok: false, message: "Too many wrong tries. Please wait 5 minutes." };
    if (fake.pw.get(data.studentId) !== data.password) {
      fake.fails.set(data.studentId, n + 1);
      return { ok: false, message: "Student ID or password is incorrect." };
    }
    fake.fails.delete(data.studentId);
    return { ok: true, studentId: data.studentId, phoneVerified: false };
  },
}));

const mem = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  },
});
const { __resetGuardians, canUsePortal, getGuardians, guardians } =
  await import("./guardian-store");
const { forGuardian } = await import("./calendar-store");
const { students } = await import("./student-store");

// An active student record: a guardian can only sign in to a student the school has admitted.
function admittedStudent(id: string, firstName: string) {
  return {
    id,
    branchId: "BR-1",
    buildingId: "MAIN",
    firstName,
    lastName: "Test",
    session: "2026-2027",
    className: "Class 4",
    section: "A",
    house: "Al-Fajr",
    hand: "Right Hand" as const,
    dob: "2016-01-01",
    gender: "Female",
    nationality: "Bangladeshi",
    religion: "Islam",
    birthCert: "",
    fatherName: "Test Father",
    fatherPhone: "01712000001",
    motherName: "Test Mother",
    motherPhone: "01812000001",
    address: "Uttara, Dhaka",
    status: "Active" as const,
    admittedOn: "2026-01-15",
  };
}

describe("guardian logins", () => {
  beforeEach(() => {
    mem.clear();
    __resetGuardians();
    fake.pw.clear();
    fake.fails.clear();
    // The student store keeps its records across tests in this file; importing skips IDs already there.
    students.importStudents([
      admittedStudent("RIS-2026-001", "Asha"),
      admittedStudent("RIS-2026-002", "Rafi"),
      admittedStudent("RIS-2026-003", "Nabil"),
    ]);
  });
  it("signs a student in with the password the office set, and rejects a wrong password", async () => {
    expect(await guardians.setPassword("RIS-2026-001", "123456", "EMP-000")).toBeNull();
    expect(await guardians.signIn("ris-2026-001", "123456")).toEqual({
      studentId: "RIS-2026-001",
      needCode: false,
    });
    expect(await guardians.signIn("RIS-2026-001", "wrong")).toHaveProperty("error");
  });
  it("locks after 5 wrong tries", async () => {
    for (let i = 0; i < 5; i++) await guardians.signIn("RIS-2026-002", "bad");
    expect(await guardians.signIn("RIS-2026-002", "123456")).toEqual({
      error: expect.stringContaining("wait"),
    });
  });
  it("office password replaces the old one", async () => {
    expect(await guardians.setPassword("RIS-2026-003", "12", "EMP-000")).toMatch(/at least/);
    expect(await guardians.setPassword("RIS-2026-003", "garden42", "EMP-000")).toBeNull();
    expect(await guardians.signIn("RIS-2026-003", "123456")).toHaveProperty("error");
    expect(await guardians.signIn("RIS-2026-003", "garden42")).toHaveProperty("studentId");
  });
  it("delete request goes to the office; approval closes the login only", async () => {
    expect(await guardians.setPassword("RIS-2026-001", "123456", "EMP-000")).toBeNull();
    expect(guardians.requestDelete("RIS-2026-001", "no")).toMatch(/reason/);
    expect(guardians.requestDelete("RIS-2026-001", "Moving abroad")).toBeNull();
    expect(guardians.requestDelete("RIS-2026-001", "Moving abroad")).toMatch(/already/);
    expect(canUsePortal("RIS-2026-001")).toBe(true);
    guardians.decideDelete(getGuardians().deleteRequests[0]!.id, "Approved", "EMP-000");
    expect(canUsePortal("RIS-2026-001")).toBe(false);
  });
});

describe("calendar audience for guardians", () => {
  it("hides meetings and staff-only entries, respects class ranges", () => {
    expect(forGuardian({ kind: "Meeting", audience: "All" }, "KG")).toBe(false);
    expect(forGuardian({ kind: "Event", audience: "Teachers" }, "KG")).toBe(false);
    expect(forGuardian({ kind: "Event", audience: "All" }, "KG")).toBe(true);
    expect(forGuardian({ kind: "Tour", audience: "Play to Grade 5" }, "Grade 3")).toBe(true);
    expect(forGuardian({ kind: "Tour", audience: "Play to Grade 5" }, "Grade 7")).toBe(false);
  });
});
