import { beforeEach, describe, expect, it } from "vitest";
import { __resetWorkflow, acknowledge, blockTask, canSee, createRequest, decide, editRequest, generateTasks, getWorkflow, reviewTask, submitTask } from "./workflow-store";

beforeEach(() => __resetWorkflow());
const D = "2026-10-14";

describe("workflow rules", () => {
  it("required evidence blocks submit", () => {
    generateTasks(D);
    const t = getWorkflow().tasks.find((x) => x.templateId === "TT-2")!;
    expect(submitTask(t.id, "EMP-001", { value: "" })).toMatch(/evidence/);
  });
  it("blocking needs reason and who was told", () => {
    generateTasks(D);
    const t = getWorkflow().tasks.find((x) => x.templateId === "TT-2")!;
    expect(blockTask(t.id, "EMP-001", "no wifi", "")).not.toBeNull();
  });
  it("attendance task auto-completes when attendance exists", () => {
    generateTasks(D, { attendanceTaken: true });
    expect(getWorkflow().tasks.find((x) => x.templateId === "TT-1")!.status).toBe("submitted");
  });
  it("return without comment is refused", () => {
    generateTasks(D);
    const t = getWorkflow().tasks.find((x) => x.templateId === "TT-3")!;
    submitTask(t.id, "EMP-002", { value: "3" });
    expect(reviewTask(t.id, "EMP-002", "returned", "")).not.toBeNull();
  });
  it("acknowledge keeps approval pending; reject needs reason", () => {
    expect(decide("RQ-1", "EMP-000", "rejected", "")).not.toBeNull();
    createRequest("incident", "EMP-001", { details: "x" });
    const inc = getWorkflow().requests[0]!;
    acknowledge(inc.id, "EMP-000");
    expect(getWorkflow().requests.find((r) => r.id === "RQ-1")!.approval!.status).toBe("pending");
  });
  it("changing an approved amount puts approval back to pending", () => {
    expect(decide("RQ-1", "EMP-000", "approved")).toBeNull();
    editRequest("RQ-1", "EMP-002", { amount: "9000" });
    expect(getWorkflow().requests.find((r) => r.id === "RQ-1")!.approval!.status).toBe("pending");
  });
  it("accused staff cannot see the incident", () => {
    createRequest("incident", "EMP-014", { details: "x", accusedId: "EMP-001" });
    const s = getWorkflow();
    expect(canSee(s, "EMP-001", s.requests[0]!)).toBe(false);
    expect(canSee(s, "EMP-000", s.requests[0]!)).toBe(true);
  });
  it("leave over 3 days goes to the Chairman", () => {
    createRequest("leave", "EMP-001", { from: D, days: "5" });
    expect(getWorkflow().requests[0]!.approval!.approverRole).toBe("CHAIRMAN");
  });
});
