import { beforeEach, describe, expect, it } from "vitest";
import { freshStorage } from "./test-helpers";
import { staffFixture } from "./test-fixtures";
import type { LeaveRequest } from "./hr-store";

beforeEach(() => void freshStorage());

async function setup() {
  const store = await import("./hr-store");
  const leaveQuota = { Annual: 14, Special: 0, Short: 0, Early: 0 };
  const teacher = staffFixture("EMP-T1", "teacher", { leaveQuota });
  const leaves: LeaveRequest[] = [];
  /** An annual leave request waiting for a decision. */
  const apply = (from: string, days: number, empId = "EMP-T1") => {
    const leave: LeaveRequest = {
      id: `L${leaves.length}`,
      empId,
      type: "Annual",
      from,
      to: from,
      days,
      reason: "",
      contact: "",
      status: "Pending",
      appliedOn: from,
    };
    leaves.push(leave);
    return leave;
  };
  const decide = (leave: LeaveRequest, status: "Approved" | "Rejected", byId: string) => {
    const problem = store.leaveDecisionProblem(leave, status, byId, teacher, leaves);
    if (!problem) leave.status = status;
    return problem;
  };
  return { ...store, teacher, leaves, apply, decide };
}

describe("leave", () => {
  it("counts approved days in the year they start, so the new year starts full", async () => {
    const { teacher, leaves, leaveUsed, leaveLeft, apply, decide } = await setup();
    expect(decide(apply("2026-06-01", 14), "Approved", "EMP-H1")).toBeNull();
    expect(leaveUsed("EMP-T1", leaves, "2026").Annual).toBe(14);
    expect(leaveLeft(teacher, "Annual", leaves, "2026")).toBe(0);
    expect(leaveLeft(teacher, "Annual", leaves, "2027")).toBe(14);
  });
  it("refuses more days than are left", async () => {
    const { apply, decide } = await setup();
    const first = apply("2026-03-01", 10);
    const second = apply("2026-09-01", 10);
    expect(decide(first, "Approved", "EMP-H1")).toBeNull();
    expect(decide(second, "Approved", "EMP-H1")).toMatch(/Only 4 annual/);
    expect(decide(second, "Rejected", "EMP-H1")).toBeNull();
  });
  it("needs another person and an undecided request", async () => {
    const { apply, decide } = await setup();
    const id = apply("2026-03-01", 1);
    expect(decide(apply("2026-03-01", 1, "EMP-H1"), "Approved", "EMP-H1")).toMatch(/your own/);
    expect(decide(id, "Approved", "EMP-H1")).toBeNull();
    expect(decide(id, "Rejected", "EMP-H1")).toMatch(/already decided/);
  });
  it("is asked for within the quota, and short leave for one day", async () => {
    const { teacher, leaveRequestProblem } = await setup();
    const ask = (type: "Annual" | "Short", to: string, days: number) =>
      leaveRequestProblem(teacher, { type, from: "2026-03-01", to, days }, []);
    expect(ask("Annual", "2026-03-14", 14)).toBeNull();
    expect(ask("Annual", "2026-03-15", 15)).toMatch(/Only 14 annual/);
    expect(ask("Short", "2026-03-02", 2)).toMatch(/one day/);
  });
});

describe("permissions", () => {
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
