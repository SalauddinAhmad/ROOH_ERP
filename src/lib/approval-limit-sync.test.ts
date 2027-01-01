import { beforeEach, describe, expect, it, vi } from "vitest";

const read = vi.fn();
vi.mock("./finance-controls.functions", () => ({ getApprovalLimitFn: read }));

const head = { employeeId: "HAC-1", role: "head_accountant", loginActive: true } as never;

describe("the browser approval check uses the server's limit", () => {
  beforeEach(() => {
    vi.resetModules();
    read.mockReset();
  });

  const load = async () => ({
    ...(await import("./approval-limit-sync")),
    ...(await import("./hr-store")),
  });

  it("lets an approver through up to a raised server limit", async () => {
    const { refreshApprovalLimit, approvalCheck } = await load();
    expect(approvalCheck(head, 40000)).toContain("Above your approval limit");
    read.mockResolvedValue({ approvalLimit: 50000 });
    await refreshApprovalLimit();
    expect(approvalCheck(head, 40000)).toBeNull();
    expect(approvalCheck(head, 50001)).toContain("৳50,000");
  });

  it("uses the starting figure when none is saved, and keeps the last one if the read fails", async () => {
    const { refreshApprovalLimit, applyServerApprovalLimit, approvalCheck } = await load();
    applyServerApprovalLimit(50000);
    read.mockResolvedValue({ approvalLimit: null });
    await refreshApprovalLimit();
    expect(approvalCheck(head, 25001)).toContain("৳25,000");
    applyServerApprovalLimit(10000);
    read.mockRejectedValue(new Error("offline"));
    await refreshApprovalLimit();
    expect(approvalCheck(head, 10001)).toContain("৳10,000");
  });
});
