import { beforeEach, describe, expect, it } from "vitest";
import { freshStorage } from "./test-helpers";

beforeEach(() => void freshStorage());

async function setup() {
  const store = await import("./hr-store");
  const base = store.getHR().employees[0]!;
  const leaveQuota = { Annual: 14, Special: 0, Short: 0, Early: 0 };
  store.hr.upsertEmployee({ ...base, id: "EMP-T1", role: "teacher", leaveQuota });
  store.hr.upsertEmployee({ ...base, id: "EMP-H1", role: "hr_admin", leaveQuota });
  /** Applies for annual leave and returns the request's ID. */
  const apply = (from: string, days: number, empId = "EMP-T1") => {
    store.hr.applyLeave({ empId, type: "Annual", from, to: from, days, reason: "", contact: "" });
    return store.getHR().leaves[0]!.id;
  };
  return { ...store, apply };
}

describe("leave", () => {
  it("counts approved days in the year they start, so the new year starts full", async () => {
    const { hr, getHR, getEmployee, leaveUsed, leaveLeft, apply } = await setup();
    expect(hr.decideLeave(apply("2026-06-01", 14), "Approved", "EMP-H1")).toBeNull();
    const { leaves } = getHR();
    const teacher = getEmployee("EMP-T1")!;
    expect(leaveUsed("EMP-T1", leaves, "2026").Annual).toBe(14);
    expect(leaveLeft(teacher, "Annual", leaves, "2026")).toBe(0);
    expect(leaveLeft(teacher, "Annual", leaves, "2027")).toBe(14);
  });
  it("refuses more days than are left", async () => {
    const { hr, apply } = await setup();
    const first = apply("2026-03-01", 10);
    const second = apply("2026-09-01", 10);
    expect(hr.decideLeave(first, "Approved", "EMP-H1")).toBeNull();
    expect(hr.decideLeave(second, "Approved", "EMP-H1")).toMatch(/Only 4 annual/);
    expect(hr.decideLeave(second, "Rejected", "EMP-H1")).toBeNull();
  });
  it("needs permission, another person and an undecided request", async () => {
    const { hr, apply } = await setup();
    const id = apply("2026-03-01", 1);
    expect(hr.decideLeave(id, "Approved", "EMP-T1")).toMatch(/permission/);
    expect(hr.decideLeave(apply("2026-03-01", 1, "EMP-H1"), "Approved", "EMP-H1")).toMatch(
      /your own/,
    );
    expect(hr.decideLeave(id, "Approved", "EMP-H1")).toBeNull();
    expect(hr.decideLeave(id, "Rejected", "EMP-H1")).toMatch(/already decided/);
  });
});

describe("branches and permissions", () => {
  it("keeps a branch with students and the last branch", async () => {
    const { hr, getHR } = await setup();
    hr.addBranch("Second campus", "Uttara");
    const [first, ...others] = getHR().branches;
    expect(hr.removeBranch(first!.id, 3)).toMatch(/3 student/);
    for (const branch of others) expect(hr.removeBranch(branch.id, 0)).toBeNull();
    expect(hr.removeBranch(first!.id, 0)).toMatch(/at least one/);
  });
  it("a permission taken from accountants stays off after reopening the page", async () => {
    const memory = freshStorage();
    const { hr } = await import("./hr-store");
    hr.setRolePerm("accountant", "finance.entry", false);
    const saved = [...memory];
    const reopened = freshStorage();
    for (const [key, value] of saved) reopened.set(key, value);
    const { getHR } = await import("./hr-store");
    expect(getHR().rolePerms.accountant).not.toContain("finance.entry");
  });
});
