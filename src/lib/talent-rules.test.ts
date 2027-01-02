import { describe, it, expect } from "vitest";
import {
  evalScore,
  scoreBand,
  applicantScore,
  evalApprovalOnSave,
  evalProblem,
  decideProblem,
  interviewSheetProblem,
  requestMoveProblem,
  requestProblem,
  taskProblem,
  uploadProblem,
  CV_TYPES,
  INTERVIEW_CRITERIA,
  EVAL_CRITERIA,
} from "./talent-rules";

const adminCriteria = EVAL_CRITERIA["admin-hr"];
const allExcellent = adminCriteria.map((criterion) => ({ criterion, rating: "Excellent" }));

describe("evalScore and scoreBand", () => {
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

describe("recruitment request", () => {
  const request = {
    requester: "Head of Primary",
    designation: "Coordinator",
    department: "Primary",
    type: "Academic",
    count: 50,
    deadline: "2027-01-02",
  };

  it("takes 1 to 50 people and a deadline from today on", () => {
    expect(requestProblem(request, "2027-01-02")).toBeNull();
    expect(requestProblem({ ...request, count: 51 }, "2027-01-02")).toBe(
      "Number of employees must be 1–50",
    );
    expect(requestProblem({ ...request, deadline: "2027-01-01" }, "2027-01-02")).toBe(
      "Deadline cannot be in the past",
    );
  });

  it("is decided by another HR Admin or Super Admin, once, then filled", () => {
    const pending = { status: "Pending", requestedBy: "EMP-103" };
    const admin = { id: "EMP-104", role: "super_admin" };
    expect(requestMoveProblem(pending, "Approved", admin)).toBeNull();
    expect(requestMoveProblem(pending, "Approved", { id: "emp-103", role: "hr_admin" })).toBe(
      "You cannot decide your own request",
    );
    expect(
      requestMoveProblem(pending, "Approved", { id: "EMP-106", role: "head_accountant" }),
    ).toBe("Only HR Admin or a Super Admin can decide requests");
    expect(requestMoveProblem(pending, "Filled", admin)).toBe(
      "Only an approved request can be marked filled",
    );
    expect(requestMoveProblem({ ...pending, status: "Rejected" }, "Approved", admin)).toBe(
      "This request is already decided",
    );
  });
});

describe("interview sheet", () => {
  const sheet = {
    scores: Object.fromEntries(INTERVIEW_CRITERIA.map((c) => [c, 4])),
    recommendation: "Hold",
    expectedSalary: 25000,
    noticeDays: 30,
  };

  it("needs every area scored 1 to 5, a recommendation and no negative figure", () => {
    expect(interviewSheetProblem(sheet)).toBeNull();
    expect(interviewSheetProblem({ ...sheet, scores: { "Experience fit": 5 } })).toBe(
      "Score every criterion (1–5)",
    );
    expect(interviewSheetProblem({ ...sheet, recommendation: "" })).toBe("Choose a recommendation");
    expect(interviewSheetProblem({ ...sheet, noticeDays: -1 })).toBe(
      "Salary and notice days cannot be negative",
    );
  });
});

describe("daily task", () => {
  const task = {
    date: "2027-01-02",
    due: "2027-01-02",
    task: "Check the register",
    remark: "",
    priority: "Normal",
  };

  it("cannot be due before its create date, and holds 200 characters", () => {
    expect(taskProblem(task)).toBeNull();
    expect(taskProblem({ ...task, due: "2027-01-01" })).toBe(
      "Due date cannot be before the create date",
    );
    expect(taskProblem({ ...task, task: "x".repeat(201) })).toBe(
      "Task or remark is too long (max 200)",
    );
  });
});

describe("CV upload", () => {
  const cv = { name: "cv.pdf", type: "application/pdf", size: 6, data: "JVBERi0x" };

  it("accepts a whole PDF and refuses another type or a cut file", () => {
    expect(uploadProblem(cv, CV_TYPES)).toBeNull();
    expect(uploadProblem({ ...cv, type: "image/png" }, CV_TYPES)).toBe(
      "CV must be a PDF under 5 MB",
    );
    expect(uploadProblem({ ...cv, size: 9 }, CV_TYPES)).toBe(
      "The attachment did not upload completely",
    );
    expect(uploadProblem({ ...cv, data: "AAAAAAAA" }, CV_TYPES)).toBe(
      "The file does not match its type",
    );
  });
});
