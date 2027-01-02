import { describe, it, expect, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// A Section Head is no overseer, yet leave of 3 days or less is theirs to decide.
const data = {
  me: "EMP-102",
  today: "2027-01-02",
  roles: ["SECTION_HEAD"],
  overseer: false,
  tasks: [],
  requests: [
    {
      id: "RQ-1",
      type: "leave",
      title: "Leave: 2 days from 2027-02-01",
      payload: { from: "2027-02-01", days: "2" },
      requesterId: "EMP-101",
      approverRole: "SECTION_HEAD",
      approvalStatus: "pending",
      ackToRole: null,
      ackStatus: "none",
      priority: "routine",
      closed: false,
      createdAt: "2027-01-02T04:00:00.000Z",
    },
  ],
};
const mine = vi.hoisted(() => ({ me: "EMP-102" }));

vi.mock("./workflow-ui", () => ({
  useMyWorkflow: () => ({ data: { ...data, me: mine.me }, failed: false }),
  useAction: () => ({ busy: false, run: vi.fn() }),
  useWfName: () => (id: string) => id,
  btn: "",
  inp: "",
  StatusPill: () => null,
  WorkflowState: () => null,
}));
vi.mock("@/lib/workflow-client", () => ({
  workflow: {},
  refreshSafetyCases: vi.fn(),
  useSafetyCases: vi.fn(),
}));

describe("decisions of an approver who is not an overseer", () => {
  it("shows the Section Head the leave request with its Approve button", async () => {
    const { PendingDecisions } = await import("./workflow-requests-ui");
    mine.me = "EMP-102";
    const html = renderToStaticMarkup(createElement(PendingDecisions));
    expect(html).toContain("My decisions (1)");
    expect(html).toContain("Leave: 2 days from 2027-02-01");
    expect(html).toContain("Approve");
  });

  it("shows nothing when there is nothing to decide", async () => {
    const { PendingDecisions } = await import("./workflow-requests-ui");
    mine.me = "EMP-101"; // their own request is never theirs to decide
    expect(renderToStaticMarkup(createElement(PendingDecisions))).toBe("");
  });
});
