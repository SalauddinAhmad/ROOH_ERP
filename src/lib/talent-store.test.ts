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
    const { applicantScore, getTalent } = await import("./talent-store");
    const applicant = getTalent().applicants[0]!;
    expect(applicantScore({ ...applicant, evaluation: undefined })).toBeNull();
  });
});

describe("evaluations", () => {
  it("nobody evaluates themselves, and a decision is final", async () => {
    const { talent, getTalent } = await import("./talent-store");
    const evaluation = getTalent().evaluations[0]!;
    const { id: _id, createdOn: _createdOn, approval: _approval, ...fields } = evaluation;
    expect(talent.addEvaluation({ ...fields, targetId: "EMP-1", byId: "EMP-1" })).toMatchObject({
      ok: false,
    });
    const month = "2031-01";
    expect(
      talent.addEvaluation({
        ...fields,
        kind: "admin-hr",
        targetId: "EMP-1",
        byId: "EMP-2",
        month,
      }),
    ).toMatchObject({ ok: true });
    const { id } = getTalent().evaluations.find((e) => e.month === month)!;
    expect(talent.decideEvaluation(id, "Approved", "EMP-000")).toBeNull();
    expect(talent.decideEvaluation(id, "Rejected", "EMP-000")).toMatch(/already decided/);
    expect(getTalent().evaluations.find((e) => e.id === id)).toMatchObject({
      approval: "Approved",
      decidedBy: "EMP-000",
    });
  });
});
