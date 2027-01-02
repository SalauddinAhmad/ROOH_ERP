import { describe, it, expect } from "vitest";
import { decideProblem, submitProblem, type RunActor } from "./payroll-run-rules";

const md: RunActor = { employeeId: "emp-1", role: "super_admin", loginActive: true };
const hr: RunActor = { employeeId: "emp-4", role: "hr_admin", loginActive: true };

describe("salary sheet rules (F30–F31)", () => {
  it("only a person with the HR permission can send, and the MD never sends", () => {
    expect(submitProblem(hr, true, "2026-03", "2026-03", null)).toBeNull();
    expect(submitProblem(hr, false, "2026-03", "2026-03", null)).toBe(
      "You do not have permission to submit salaries",
    );
    expect(submitProblem(md, true, "2026-03", "2026-03", null)).toMatch(/only approves/);
  });

  it("a month that has not started, or a waiting or approved sheet, cannot be sent", () => {
    expect(submitProblem(hr, true, "2026-04", "2026-03", null)).toBe("2026-04 has not started yet");
    expect(submitProblem(hr, true, "2026-03", "2026-03", "Waiting")).toMatch(/already sent/);
    expect(submitProblem(hr, true, "2026-03", "2026-03", "Approved")).toMatch(/already approved/);
  });

  it("only the MD decides, only a waiting sheet, never the sender, and a return needs a reason", () => {
    expect(decideProblem(md, "Waiting", "emp-4", "Approve", "")).toBeNull();
    expect(decideProblem(hr, "Waiting", "emp-4", "Approve", "")).toMatch(
      /Only the Managing Director/,
    );
    expect(decideProblem(md, "Draft", "emp-4", "Approve", "")).toMatch(/not waiting/);
    expect(decideProblem(md, "Waiting", "emp-1", "Approve", "")).toMatch(/Another person/);
    expect(decideProblem(md, "Waiting", "emp-4", "Return", "  ")).toBe(
      "Write what HR has to correct",
    );
    expect(decideProblem(md, "Waiting", "emp-4", "Return", "fix Ali's AIT")).toBeNull();
  });
});
