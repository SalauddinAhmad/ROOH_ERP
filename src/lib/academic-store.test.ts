import { beforeEach, describe, expect, it } from "vitest";
import { freshStorage } from "./test-helpers";
import { substituteProblem, teacherClash, type Routine } from "./academic-setup-rules";

beforeEach(() => void freshStorage());

describe("attendance percentage", () => {
  it("counts late as attended", async () => {
    const { attendanceStats } = await import("./academic-store");
    expect(attendanceStats({ a: "P", b: "L", c: "A" })).toEqual({
      p: 1,
      l: 1,
      a: 1,
      total: 3,
      pct: 67,
    });
  });
});

describe("teacher clash and substitute rules", () => {
  const free = { subject: "", teacherId: "" };
  const routine: Routine = {
    "Grade 5|A": { Sunday: [free, { subject: "English", teacherId: "EMP-B" }] },
  };
  // 2026-10-11 is a Sunday, a school day in Dhaka.
  const cover = {
    date: "2026-10-11",
    term: "Mid Term" as const,
    className: "Grade 4",
    section: "A",
    period: 2,
    substituteId: "EMP-B",
  };

  it("names the other class, and never the class being edited", () => {
    expect(teacherClash(routine, "Grade 4|A", "Sunday", 1, "EMP-B")).toBe("Grade 5 - A");
    expect(teacherClash(routine, "Grade 5|A", "Sunday", 1, "EMP-B")).toBeNull();
    expect(teacherClash(routine, "Grade 4|A", "Monday", 1, "EMP-B")).toBeNull();
  });
  it("refuses the regular teacher, a weekend and a teacher with an own class", () => {
    expect(substituteProblem(cover, "EMP-B", [], routine)).toMatch(/different teacher/);
    expect(substituteProblem({ ...cover, date: "2026-10-09" }, "", [], routine)).toMatch(/weekend/);
    expect(substituteProblem(cover, "EMP-A", [], routine)).toMatch(/own class \(Grade 5 - A\)/);
    expect(substituteProblem({ ...cover, period: 1 }, "EMP-A", [], routine)).toBeNull();
  });
});
