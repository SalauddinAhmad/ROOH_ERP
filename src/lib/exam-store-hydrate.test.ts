import { describe, expect, it } from "vitest";

const memory = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, value),
    removeItem: (key: string) => void memory.delete(key),
  },
});
const { exams, getExams, termResult, weightsOf, gradeOf, DEFAULT_GRADES } =
  await import("./exam-store");
type Snapshot = import("./exam-snapshot.server").ExamSnapshot;

// A snapshot as the server would send it for Grade 4 section A, Mid Term. The maths read it unchanged.
const snapshot = (over: Partial<Snapshot> = {}): Snapshot => ({
  weights: { "Grade 4": { Mathematics: { exam: 60, ct: 20, cw: 10, hw: 10 } } },
  grades: [
    { grade: "A", min: 80, max: 100, point: 4, remark: "Excellent" },
    { grade: "B", min: 60, max: 79.99, point: 3, remark: "Good" },
  ],
  classGrades: {
    "Grade 4": [
      { grade: "A+", min: 70, max: 100, point: 5, remark: "Outstanding" },
      { grade: "B", min: 0, max: 69.99, point: 3, remark: "Good" },
    ],
  },
  examMarks: { "Mid Term|Grade 4|A|Mathematics": { "S-1": 72, "S-2": 55 } },
  classPerf: {},
  behaviour: {},
  published: { "Mid Term|Grade 4|A": true },
  monthly: [],
  promotions: [],
  eligibility: { "Mid Term|S-1": { status: "Approved", by: "emp-3", date: "2026-10-01" } },
  passes: [],
  schedules: [],
  ...over,
});

describe("exam store hydrate from the server snapshot", () => {
  it("replaces the weights and marks with the snapshot's", () => {
    exams.hydrate(snapshot());
    expect(weightsOf("Grade 4", "Mathematics")).toEqual({ exam: 60, ct: 20, cw: 10, hw: 10 });
    expect(getExams().examMarks["Mid Term|Grade 4|A|Mathematics"]).toEqual({
      "S-1": 72,
      "S-2": 55,
    });
    expect(getExams().published["Mid Term|Grade 4|A"]).toBe(true);
  });

  it("the result maths run on hydrated marks: S-1 scores 72 on the Grade 4 scale", () => {
    exams.hydrate(snapshot());
    const r = termResult("Mid Term", "S-1", "Grade 4", "A", ["Mathematics"], []);
    expect(r.rows[0]).toMatchObject({ exam: 72, total: 72, grade: "A+", point: 5, complete: true });
    expect(r.grade).toBe("A+");
  });

  it("a class without its own scale grades by the school default", () => {
    exams.hydrate(snapshot());
    // 72 is an A+ on the Grade 4 scale, but only a B on the default scale (60-79.99).
    expect(gradeOf(72, getExams(), "Grade 5").grade).toBe("B");
    expect(gradeOf(72, getExams(), "Grade 4").grade).toBe("A+");
  });

  it("an empty grade scale from the server falls back to the built-in default", () => {
    exams.hydrate(snapshot({ grades: [] }));
    expect(getExams().grades).toEqual(DEFAULT_GRADES);
  });

  it("a student with no mark for the term is not complete and has no grade", () => {
    exams.hydrate(snapshot());
    const r = termResult("Final Term", "S-1", "Grade 4", "A", ["Mathematics"], []);
    expect(r.rows[0]).toMatchObject({ exam: null, complete: false, grade: "—" });
  });
});
