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
const { exams, gradeOf } = await import("./exam-store");

describe("class-scoped grading", () => {
  it("a class with its own scale grades by that scale; others keep the default", () => {
    expect(
      exams.saveGrades(
        [
          { grade: "Excellent", min: 90, point: 5 },
          { grade: "Good", min: 50, point: 3 },
          { grade: "Needs help", min: 0, point: 0 },
        ],
        "KG",
      ),
    ).toBeNull();
    expect(gradeOf(85, undefined, "KG").grade).toBe("Good");
    expect(gradeOf(85, undefined, "Grade 1").grade).toBe("A+");
  });
  it("sets each band's upper limit from the next band", () => {
    exams.saveGrades(
      [
        { grade: "A", min: 70, point: 4 },
        { grade: "F", min: 0, point: 0 },
      ],
      "Nursery",
    );
    expect(gradeOf(10, undefined, "Nursery").max).toBe(69);
  });
  it("rejects duplicate grade names and a lower grade with a higher point", () => {
    expect(
      exams.saveGrades(
        [
          { grade: "A", min: 50, point: 4 },
          { grade: "a", min: 0, point: 0 },
        ],
        "PG",
      ),
    ).toBe("Each grade name must be different");
    expect(
      exams.saveGrades(
        [
          { grade: "A", min: 50, point: 2 },
          { grade: "F", min: 0, point: 3 },
        ],
        "PG",
      ),
    ).toBe("A lower grade cannot have a higher point");
  });
  it("clearing a class scale falls back to the default", () => {
    exams.clearClassGrades("KG");
    expect(gradeOf(85, undefined, "KG").grade).toBe("A+");
  });
});
