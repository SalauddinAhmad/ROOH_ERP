import { beforeEach, describe, expect, it } from "vitest";
import {
  __resetWorkflow,
  acknowledge,
  assignRole,
  blockTask,
  canSee,
  createRequest,
  decide,
  editRequest,
  autoComplete,
  endAssignment,
  generateTasks,
  getWorkflow,
  holderOf,
  reviewTask,
  submitTask,
  updateSafetyCase,
  type RoleCode,
} from "./workflow-store";
import { freshStorage } from "./test-helpers";

const D = "2026-10-14";
const START = "2026-01-01";
const KEY = "rooh-workflow-v1";

let memory: Map<string, string>;

beforeEach(() => {
  memory = freshStorage();
  __resetWorkflow();
  // assignRole needs a Chairman or Principal to already exist, so the Chairman is written in once here.
  // Every other post is then given through assignRole itself.
  memory.set(
    KEY,
    JSON.stringify({
      assignments: [
        { id: "RA-1", empId: "EMP-000", role: "CHAIRMAN", scope: "SCHOOL", start: START },
      ],
    }),
  );
  seatStaff();
});

function post(empId: string, role: RoleCode, extra: { dsl?: boolean } = {}) {
  return assignRole("EMP-000", { empId, role, scope: "SCHOOL", start: START, ...extra });
}

/** Class teacher EMP-001; admin officer EMP-002 (also the DSL); Principal EMP-004 (also the DSL). */
function seatStaff() {
  expect(post("EMP-001", "CLASS_TEACHER")).toBeNull();
  expect(post("EMP-002", "ADMIN_OFFICER", { dsl: true })).toBeNull();
  expect(post("EMP-004", "PRINCIPAL", { dsl: true })).toBeNull();
}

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
    expect(reviewTask(t.id, "EMP-004", "returned", "")).toMatch(/comment/);
  });
  it("acknowledge keeps approval pending; reject needs reason", () => {
    createRequest("purchase", "EMP-001", { item: "Whiteboard", amount: "1200" });
    const rq = getWorkflow().requests.find((r) => r.type === "purchase")!;
    expect(decide(rq.id, "EMP-000", "rejected", "")).not.toBeNull();
    createRequest("incident", "EMP-001", { details: "x" });
    const inc = getWorkflow().requests.find((r) => r.type === "incident")!;
    expect(acknowledge(inc.id, "EMP-000")).toBeNull();
    expect(getWorkflow().requests.find((r) => r.id === rq.id)!.approval!.status).toBe("pending");
    expect(getWorkflow().requests.find((r) => r.id === inc.id)!.ack!.status).toBe("acknowledged");
  });
  it("changing an approved amount puts approval back to pending", () => {
    createRequest("purchase", "EMP-002", { item: "Projector", amount: "8000" });
    const rq = getWorkflow().requests.find((r) => r.type === "purchase")!;
    expect(decide(rq.id, "EMP-000", "approved")).toBeNull();
    editRequest(rq.id, "EMP-002", { amount: "9000" });
    expect(getWorkflow().requests.find((r) => r.id === rq.id)!.approval!.status).toBe("pending");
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

describe("R1.1 rules", () => {
  it("discount over policy goes to Chairman, within to Principal", () => {
    createRequest("discount", "EMP-014", { studentId: "RIS-2026-001", percent: "10" });
    expect(getWorkflow().requests[0]!.approval!.approverRole).toBe("PRINCIPAL");
    createRequest("discount", "EMP-014", { studentId: "RIS-2026-001", percent: "50" });
    expect(getWorkflow().requests[0]!.approval!.approverRole).toBe("CHAIRMAN");
  });
  it("a discount request is read only by its maker, its approver and finance", () => {
    createRequest("discount", "EMP-014", { studentId: "RIS-2026-001", percent: "10" });
    const r = getWorkflow().requests[0]!;
    expect(r.confidentiality).toBe("restricted_finance");
    const saved = { ...r, confidentiality: "normal" as const };
    for (const row of [r, saved]) {
      expect(canSee(getWorkflow(), "EMP-014", row)).toBe(true); // maker
      expect(canSee(getWorkflow(), "EMP-004", row)).toBe(true); // Principal approves
      expect(canSee(getWorkflow(), "EMP-000", row)).toBe(true); // Chairman
      expect(canSee(getWorkflow(), "EMP-001", row)).toBe(false); // class teacher
    }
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
    const seat = getWorkflow().assignments.find(
      (a) => a.role === "CLASS_TEACHER" && a.empId === "EMP-001",
    )!;
    const task = getWorkflow().tasks.find((t) => t.templateId === "TT-2")!;
    endAssignment(seat.id, "EMP-000", D);
    const s = getWorkflow();
    expect(s.assignments.find((a) => a.id === seat.id)!.end).toBe(D);
    expect(holderOf(s, "CLASS_TEACHER", "2099-01-01")).toBeUndefined();
    expect(s.tasks.find((t) => t.id === task.id)!.assignee).toBe("EMP-004");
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
