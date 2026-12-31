import { describe, it, expect } from "vitest";
import {
  evalScore,
  scoreBand,
  applicantScore,
  evalApprovalOnSave,
  evalProblem,
  decideProblem,
  taskDoneAt,
  EVAL_CRITERIA,
} from "./talent-rules";

const adminCriteria = EVAL_CRITERIA["admin-hr"];
const allExcellent = adminCriteria.map((criterion) => ({ criterion, rating: "Excellent" }));

describe("evalScore and scoreBand (same maths as talent-store.ts)", () => {
  it("all Excellent is 100 and the Excellent band", () => {
    expect(evalScore([{ rating: "Excellent" }, { rating: "Excellent" }])).toBe(100);
    expect(scoreBand(100)).toBe("Excellent");
  });

  it("Excellent, Good, Fair is (4+3+2)/12 = 75, the Good band", () => {
    const s = evalScore([{ rating: "Excellent" }, { rating: "Good" }, { rating: "Fair" }]);
    expect(s).toBe(75);
    expect(scoreBand(s)).toBe("Good");
  });

  it("all Poor is 25, the Poor band; no lines is 0", () => {
    expect(evalScore([{ rating: "Poor" }, { rating: "Poor" }])).toBe(25);
    expect(scoreBand(25)).toBe("Poor");
    expect(evalScore([])).toBe(0);
  });

  it("band edges: 85 Excellent, 84 Good, 70 Good, 69 Fair, 50 Fair, 49 Poor", () => {
    expect(scoreBand(85)).toBe("Excellent");
    expect(scoreBand(84)).toBe("Good");
    expect(scoreBand(70)).toBe("Good");
    expect(scoreBand(69)).toBe("Fair");
    expect(scoreBand(50)).toBe("Fair");
    expect(scoreBand(49)).toBe("Poor");
  });
});

describe("applicantScore", () => {
  it("[5,4,3] is 12/15 = 80", () => {
    expect(applicantScore({ a: 5, b: 4, c: 3 })).toBe(80);
  });

  it("no scores is null, not 0", () => {
    expect(applicantScore({})).toBeNull();
  });
});

describe("approval on save", () => {
  it("admin-hr waits for HR; the other kinds are approved on save", () => {
    expect(evalApprovalOnSave("admin-hr")).toBe("Pending");
    expect(evalApprovalOnSave("teacher-hod")).toBe("Approved");
  });
});

describe("evalProblem", () => {
  const base = {
    kind: "admin-hr",
    targetId: "EMP-101",
    byId: "EMP-103",
    month: "2027-01",
    lines: allExcellent,
  };

  it("accepts a complete, different-person evaluation", () => {
    expect(evalProblem(base)).toBeNull();
  });

  it("refuses self-evaluation, ignoring case", () => {
    expect(evalProblem({ ...base, targetId: "emp-103", byId: "EMP-103" })).toBe(
      "You cannot evaluate yourself",
    );
  });

  it("refuses a month outside YYYY-MM (month 13)", () => {
    expect(evalProblem({ ...base, month: "2027-13" })).toBe("Choose the month (YYYY-MM)");
  });

  it("refuses a missing criterion", () => {
    expect(evalProblem({ ...base, lines: allExcellent.slice(1) })).toBe("Rate every criterion");
  });

  it("refuses criteria out of order", () => {
    const swapped = [allExcellent[1]!, allExcellent[0]!, ...allExcellent.slice(2)];
    expect(evalProblem({ ...base, lines: swapped })).toBe(
      "Criteria do not match this evaluation type",
    );
  });

  it("refuses an unknown rating word", () => {
    const bad = allExcellent.map((l, i) => (i === 0 ? { ...l, rating: "Superb" } : l));
    expect(evalProblem({ ...base, lines: bad })).toBe("Choose a rating for every criterion");
  });
});

describe("decideProblem: maker ≠ checker", () => {
  const pending = { approval: "Pending", byId: "EMP-103", targetId: "EMP-101" };

  it("a different manager may approve a Pending evaluation", () => {
    expect(decideProblem(pending, "EMP-104", "Approved")).toBeNull();
  });

  it("the evaluator cannot approve their own evaluation", () => {
    expect(decideProblem(pending, "EMP-103", "Approved")).toBe(
      "The evaluator cannot approve their own evaluation",
    );
  });

  it("the person evaluated cannot decide it", () => {
    expect(decideProblem(pending, "EMP-101", "Rejected")).toBe(
      "A person cannot decide an evaluation about themselves",
    );
  });

  it("a decided evaluation cannot be decided again", () => {
    expect(decideProblem({ ...pending, approval: "Approved" }, "EMP-104", "Rejected")).toBe(
      "This evaluation is already decided",
    );
  });
});

describe("taskDoneAt", () => {
  it("a task not yet Done has no done date", () => {
    expect(taskDoneAt("To do", "2027-01-01")).toBeNull();
    expect(taskDoneAt("In progress", "2027-01-01")).toBeNull();
  });

  it("a Done task gets a done date", () => {
    expect(taskDoneAt("Done", "2027-01-01")).not.toBeNull();
  });
});
