import { describe, it, expect } from "vitest";
import {
  assignableRoles,
  canSeeRequest,
  chairmanView,
  executionStats,
  reviewQueue,
  runsOn,
  workingDaysSince,
  type Viewer,
  type WfTaskView,
  type WorkflowData,
} from "./workflow-rules";

const base = { requesterId: "EMP-101", approverRole: "CHAIRMAN", payload: {} };
const viewer = (over: Partial<Viewer> & { empId: string }): Viewer => ({
  roles: [],
  dsl: false,
  finance: false,
  ...over,
});

describe("canSeeRequest", () => {
  it("normal records are visible to everyone signed in", () => {
    expect(
      canSeeRequest({ ...base, confidentiality: "normal" }, viewer({ empId: "EMP-999" })),
    ).toBe(true);
  });

  it("restricted_finance is hidden from staff with no finance role or workflow role", () => {
    const r = { ...base, confidentiality: "restricted_finance" };
    expect(canSeeRequest(r, viewer({ empId: "EMP-999" }))).toBe(false);
    expect(canSeeRequest(r, viewer({ empId: "EMP-107", roles: ["TEACHER_X"] }))).toBe(false);
  });

  it("restricted_finance is visible to the requester, the approver, the Chairman, the Accounts Officer and finance app roles", () => {
    const r = { ...base, confidentiality: "restricted_finance" };
    expect(canSeeRequest(r, viewer({ empId: "EMP-101" }))).toBe(true);
    expect(canSeeRequest(r, viewer({ empId: "EMP-200", roles: ["CHAIRMAN"] }))).toBe(true);
    expect(canSeeRequest(r, viewer({ empId: "EMP-201", roles: ["CHAIRMAN"] }))).toBe(true);
    expect(canSeeRequest(r, viewer({ empId: "EMP-202", roles: ["ACCOUNTS_OFFICER"] }))).toBe(true);
    expect(canSeeRequest(r, viewer({ empId: "EMP-203", finance: true }))).toBe(true);
    expect(canSeeRequest(r, viewer({ empId: "EMP-204", roles: ["CHAIRMAN"] }))).toBe(true);
  });

  it("restricted_finance: a non-approver workflow role is still refused", () => {
    const r = { ...base, confidentiality: "restricted_finance" };
    expect(canSeeRequest(r, viewer({ empId: "EMP-205", roles: ["PRINCIPAL"] }))).toBe(false);
  });

  it("restricted_hr: the staff member it is about sees it; other staff do not", () => {
    const r = { ...base, confidentiality: "restricted_hr", payload: { staffId: "EMP-101" } };
    expect(canSeeRequest(r, viewer({ empId: "EMP-101" }))).toBe(true);
    expect(canSeeRequest(r, viewer({ empId: "EMP-107" }))).toBe(false);
    expect(canSeeRequest(r, viewer({ empId: "EMP-103", roles: ["PRINCIPAL"] }))).toBe(true);
  });

  it("restricted_safety: the accused never sees it, even as the requester or DSL", () => {
    const r = { ...base, confidentiality: "restricted_safety", payload: { accusedId: "EMP-101" } };
    expect(canSeeRequest(r, viewer({ empId: "EMP-101", dsl: true }))).toBe(false);
    expect(canSeeRequest(r, viewer({ empId: "EMP-108", dsl: true }))).toBe(true);
    expect(canSeeRequest(r, viewer({ empId: "EMP-107" }))).toBe(false);
  });

  it("an unknown confidentiality value fails closed", () => {
    expect(
      canSeeRequest({ ...base, confidentiality: "secret_unknown" }, viewer({ empId: "EMP-101" })),
    ).toBe(false);
  });
});

const task = (over: Partial<WfTaskView>): WfTaskView => ({
  id: "TK-1",
  requestId: null,
  title: "Task",
  expected: "Done",
  role: "CLASS_TEACHER",
  assigneeId: "EMP-101",
  dueOn: "2027-01-04",
  priority: "routine",
  confidentiality: "normal",
  status: "open",
  note: "",
  blockedReason: null,
  blockedTold: null,
  blockedSince: null,
  reviewerRole: null,
  reviewComment: null,
  evidenceType: "note",
  evidenceRequired: true,
  source: "template",
  evidence: [],
  ...over,
});
const data = (over: Partial<WorkflowData>): WorkflowData => ({
  me: "EMP-103",
  today: "2027-01-05",
  roles: ["PRINCIPAL"],
  dsl: false,
  overseer: true,
  canAssign: [],
  canEditTemplates: true,
  openIncidents: 0,
  people: [],
  tasksTruncated: false,
  assignments: [],
  templates: [],
  tasks: [],
  requests: [],
  ...over,
});

describe("workflow selectors and posts", () => {
  it("the owner login may fill only the Chairman and Principal posts", () => {
    expect(assignableRoles([], "super_admin")).toEqual(["CHAIRMAN", "PRINCIPAL"]);
    expect(assignableRoles([], "hr_admin")).toEqual([]);
    expect(assignableRoles(["PRINCIPAL"], "teacher")).toContain("CLASS_TEACHER");
  });

  it("weekly tasks fall on Sunday", () => {
    expect(runsOn("weekly", "2027-01-03")).toBe(true);
    expect(runsOn("weekly", "2027-01-04")).toBe(false);
    expect(runsOn("daily", "2027-01-04")).toBe(true);
  });

  it("3 of 4 tasks done is 75%; a submitted task waiting for review is not done", () => {
    const tasks = [
      task({ id: "a", status: "verified" }),
      task({ id: "b", status: "verified" }),
      task({ id: "c", status: "submitted" }),
      task({ id: "d", status: "submitted", reviewerRole: "SECTION_HEAD" }),
    ];
    expect(executionStats(tasks, "2027-01-01", "2027-01-05", "2027-01-05")).toEqual({
      total: 4,
      done: 3,
      pct: 75,
      overdue: 0,
      blocked: 0,
    });
  });

  it("a vacant reviewer post rolls up to the line manager", () => {
    const tasks = [task({ status: "submitted", reviewerRole: "SECTION_HEAD" })];
    const assignments = [
      {
        id: "AS-1",
        empId: "EMP-103",
        role: "PRINCIPAL",
        scope: "school",
        startsOn: "2000-01-01",
        endsOn: null,
        acting: false,
        dsl: false,
      },
    ];
    expect(reviewQueue(data({ tasks, assignments }))).toHaveLength(1);
    expect(reviewQueue(data({ tasks, assignments, roles: ["ADMIN_OFFICER"] }))).toHaveLength(0);
    expect(reviewQueue(data({ tasks, assignments, me: "EMP-101" }))).toHaveLength(0);
  });

  it("a task blocked for more than 24 hours is urgent; one blocked for 2 hours is not", () => {
    const now = Date.parse("2027-01-05T12:00:00Z");
    const view = chairmanView(
      data({
        tasks: [
          task({ id: "old", status: "blocked", blockedSince: "2027-01-04T10:00:00Z" }),
          task({ id: "new", status: "blocked", blockedSince: "2027-01-05T10:00:00Z" }),
        ],
      }),
      now,
    );
    expect(view.urgent.map((u) => u.id)).toEqual(["old"]);
  });

  it("Fridays are not counted as working days", () => {
    // Thursday noon to Monday noon: Saturday, Sunday and Monday.
    expect(workingDaysSince("2027-01-07T12:00:00Z", new Date("2027-01-11T12:00:00Z"))).toBe(3);
  });
});
