import { beforeEach, describe, expect, it } from "vitest";
import {
  __resetWorkflow,
  acknowledge,
  blockTask,
  canSee,
  createRequest,
  decide,
  editRequest,
  autoComplete,
  generateTasks,
  getWorkflow,
  reviewTask,
  submitTask,
  updateSafetyCase,
} from "./workflow-store";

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
  it("diary task submits itself with a linked record but still waits for review", () => {
    generateTasks(D);
    expect(autoComplete(D, { diaryWritten: true })).toBe(1);
    const t = getWorkflow().tasks.find((x) => x.templateId === "TT-2")!;
    expect(t.status).toBe("submitted");
    expect(t.source).toBe("auto");
    expect(t.evidence.at(-1)?.type).toBe("linked_record");
    expect(getWorkflow().audit.some((a) => a.entityId === t.id && a.by === "system")).toBe(true);
  });
  it("auto-check never touches verified tasks or other days", () => {
    generateTasks(D);
    expect(autoComplete("2026-10-15", { attendanceTaken: true })).toBe(0);
    autoComplete(D, { attendanceTaken: true });
    expect(autoComplete(D, { attendanceTaken: true })).toBe(0);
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
  it("the accused cannot update the case either", () => {
    createRequest("incident", "EMP-014", {
      details: "x",
      accusedId: holderOf(getWorkflow(), "PRINCIPAL")!,
    });
    const { id } = getWorkflow().requests[0]!;
    const action = { action: "Spoke to the family" };
    expect(updateSafetyCase(id, holderOf(getWorkflow(), "PRINCIPAL")!, action)).toMatch(
      /names you/,
    );
    expect(updateSafetyCase(id, "EMP-000", action)).toBeNull();
  });
  it("a concern about the safeguarding lead goes to the Chairman, without telling the lead", () => {
    const lead = holderOf(getWorkflow(), "PRINCIPAL")!;
    createRequest("incident", "EMP-014", { details: "x", accusedId: lead });
    const s = getWorkflow();
    const { id } = s.requests[0]!;
    expect(s.tasks.filter((t) => t.requestId === id).map((t) => t.assignee)).toEqual(["EMP-000"]);
    expect(s.notices.some((n) => n.ref === id && n.toRole === "PRINCIPAL")).toBe(false);
  });
  it("leave over 3 days goes to the Chairman", () => {
    createRequest("leave", "EMP-001", { from: D, days: "5" });
    expect(getWorkflow().requests[0]!.approval!.approverRole).toBe("CHAIRMAN");
  });
});

import { assignRole, endAssignment, holderOf } from "./workflow-store";
describe("R1.1 rules", () => {
  it("discount over policy goes to Chairman, within to Principal", () => {
    createRequest("discount", "EMP-014", { studentId: "RIS-2026-001", percent: "10" });
    expect(getWorkflow().requests[0]!.approval!.approverRole).toBe("PRINCIPAL");
    createRequest("discount", "EMP-014", { studentId: "RIS-2026-001", percent: "50" });
    expect(getWorkflow().requests[0]!.approval!.approverRole).toBe("CHAIRMAN");
  });
  it("zero-tolerance warning is urgent, Chairman decides, show-cause goes to staff", () => {
    expect(
      createRequest("warning", "EMP-002", {
        staffId: "EMP-001",
        severity: "zero_tolerance",
        details: "x",
      }),
    ).toMatch(/breach/);
    createRequest("warning", "EMP-002", {
      staffId: "EMP-001",
      severity: "zero_tolerance",
      breach: "corporal_punishment",
      details: "x",
    });
    const s = getWorkflow();
    expect(s.requests[0]!.approval!.approverRole).toBe("CHAIRMAN");
    expect(s.tasks.some((t) => t.assignee === "EMP-001" && t.title.includes("show-cause"))).toBe(
      true,
    );
    expect(canSee(s, "EMP-014", s.requests[0]!)).toBe(false);
  });
  it("ending a post keeps history and hands open tasks on", () => {
    expect(
      assignRole("EMP-001", { empId: "EMP-014", role: "PRINCIPAL", scope: "", start: D }),
    ).not.toBeNull();
    generateTasks(D);
    endAssignment("RA-4", "EMP-000", D);
    const s = getWorkflow();
    expect(s.assignments.find((a) => a.id === "RA-4")!.end).toBe(D);
    expect(holderOf(s, "CLASS_TEACHER", "2099-01-01")).toBeUndefined();
  });
});

describe("safeguarding case log", () => {
  it("only DSL can update; action needed; closing locks the case", () => {
    createRequest("incident", "EMP-014", { details: "student hurt in corridor" });
    const r = getWorkflow().requests.find((x) => x.type === "incident")!;
    expect(updateSafetyCase(r.id, "EMP-014", { action: "checked child" })).toMatch(/Only the DSL/);
    expect(updateSafetyCase(r.id, "EMP-002", { action: "" })).toMatch(/action/);
    expect(
      updateSafetyCase(r.id, "EMP-002", {
        action: "Spoke to guardian",
        severity: "High",
        followUp: "2026-10-20",
      }),
    ).toBeNull();
    expect(
      updateSafetyCase(r.id, "EMP-002", { action: "Resolved with parents", close: true }),
    ).toBeNull();
    const c = getWorkflow().requests.find((x) => x.id === r.id)!;
    expect(c.closed).toBe(true);
    expect(c.payload["severity"]).toBe("High");
    expect(updateSafetyCase(r.id, "EMP-002", { action: "more notes" })).toMatch(/closed/);
  });
});
