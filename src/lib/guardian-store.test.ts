import { beforeEach, describe, expect, it, vi } from "vitest";

// The password, lockout and open/closed rules live on the server (guardian-login.server.test.ts).
// These tests cover what this store does with the server's answers, using a small in-memory fake.
const fake = vi.hoisted(() => ({
  pw: new Map<string, string>(),
  fails: new Map<string, number>(),
  active: new Map<string, boolean>(),
  requests: [] as {
    id: string;
    studentId: string;
    reason: string;
    status: string;
    requestedAt: string;
    decidedBy: string | null;
    decidedAt: string | null;
  }[],
}));
vi.mock("./guardian-login.functions", () => ({
  setGuardianPasswordFn: async ({ data }: { data: { studentId: string; password: string } }) => {
    if (data.password.length < 6)
      return { ok: false, message: "Password must be at least 6 characters." };
    fake.pw.set(data.studentId, data.password);
    fake.fails.delete(data.studentId);
    fake.active.set(data.studentId, true);
    return { ok: true };
  },
  setGuardianActiveFn: async () => ({ ok: true }),
  guardianVerifyCodeFn: async () => ({ ok: false, message: "The code is not correct." }),
  listGuardianLoginsFn: async () => ({
    rows: [...fake.active].map(([studentId, active]) => ({
      studentId,
      active,
      phoneVerified: false,
      updatedAt: "2026-01-15T00:00:00.000Z",
    })),
  }),
  requestGuardianDeleteFn: async ({ data }: { data: { reason: string } }) => {
    const r = data.reason.trim();
    if (r.length < 5) return { ok: false, message: "Please write a short reason" };
    const studentId = "RIS-2026-001";
    if (fake.requests.some((x) => x.studentId === studentId && x.status === "Pending"))
      return { ok: false, message: "A request is already waiting for the office" };
    fake.requests.unshift({
      id: "DR-" + (fake.requests.length + 1),
      studentId,
      reason: r,
      status: "Pending",
      requestedAt: "2026-01-20T00:00:00.000Z",
      decidedBy: null,
      decidedAt: null,
    });
    return { ok: true, id: fake.requests[0]!.id };
  },
  listGuardianDeleteRequestsFn: async () => ({ rows: fake.requests }),
  decideGuardianDeleteFn: async ({
    data,
  }: {
    data: { id: string; decision: "Approved" | "Rejected" };
  }) => {
    const req = fake.requests.find((x) => x.id === data.id);
    if (!req) return { ok: false, message: "Request not found" };
    if (req.status !== "Pending") return { ok: false, message: "This request was already decided" };
    req.status = data.decision;
    req.decidedBy = "EMP-000";
    req.decidedAt = "2026-01-21T00:00:00.000Z";
    if (data.decision === "Approved") fake.active.set(req.studentId, false);
    return { ok: true };
  },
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
const {
  __resetGuardians,
  canUsePortal,
  getGuardians,
  guardians,
  refreshGuardianDeletes,
  refreshGuardians,
} = await import("./guardian-store");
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
    fake.active.clear();
    fake.requests.length = 0;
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
    expect(await guardians.requestDelete("no")).toMatch(/reason/);
    expect(await guardians.requestDelete("Moving abroad")).toBeNull();
    expect(await guardians.requestDelete("Moving abroad")).toMatch(/already/);
    await refreshGuardianDeletes();
    expect(getGuardians().deleteRequests).toHaveLength(1);
    expect(getGuardians().deleteRequests[0]).toMatchObject({
      studentId: "RIS-2026-001",
      reason: "Moving abroad",
      status: "Pending",
    });
    await refreshGuardians();
    expect(canUsePortal("RIS-2026-001")).toBe(true);
    expect(
      await guardians.decideDelete(getGuardians().deleteRequests[0]!.id, "Approved"),
    ).toBeNull();
    expect(getGuardians().deleteRequests[0]!.status).toBe("Approved");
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
