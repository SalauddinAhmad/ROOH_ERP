import { beforeEach, describe, expect, it } from "vitest";
import { freshStorage } from "./test-helpers";

beforeEach(() => void freshStorage());

describe("scores", () => {
  it("2 Excellent and 4 Good is 83%", async () => {
    const { evalScore } = await import("./talent-store");
    const lines = (["Excellent", "Excellent", "Good", "Good", "Good", "Good"] as const).map(
      (rating) => ({ criterion: "", rating, comment: "" }),
    );
    expect(evalScore({ lines })).toBe(83);
  });
  it("an applicant without scores has no percentage", async () => {
    const { applicantScore, getTalent, talent } = await import("./talent-store");
    talent.addApplicant({
      name: "Test Applicant",
      applyFor: "Class Teacher",
      type: "Teacher",
      department: "Primary",
      date: "2026-11-01",
      careOf: "",
      addedBy: "EMP-001",
    });
    const applicant = getTalent().applicants[0]!;
    expect(applicant.evaluation).toBeUndefined();
    expect(applicantScore({ ...applicant, evaluation: undefined })).toBeNull();
  });
});

describe("evaluations", () => {
  it("nobody evaluates themselves, and a decision is final", async () => {
    const { talent, getTalent } = await import("./talent-store");
    const month = "2031-01";
    const fields = {
      kind: "admin-hr" as const,
      targetId: "EMP-1",
      byId: "EMP-2",
      month,
      shareDate: "2031-02-05",
      lines: [{ criterion: "Job knowledge", rating: "Good" as const, comment: "" }],
      comment: "",
    };
    expect(talent.addEvaluation({ ...fields, byId: "EMP-1" })).toMatchObject({
      ok: false,
    });
    expect(talent.addEvaluation(fields)).toMatchObject({ ok: true });
    const { id } = getTalent().evaluations.find((e) => e.month === month)!;
    expect(talent.decideEvaluation(id, "Approved", "EMP-000")).toBeNull();
    expect(talent.decideEvaluation(id, "Rejected", "EMP-000")).toMatch(/already decided/);
    expect(getTalent().evaluations.find((e) => e.id === id)).toMatchObject({
      approval: "Approved",
      decidedBy: "EMP-000",
    });
  });
});
