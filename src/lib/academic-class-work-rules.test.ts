import { describe, it, expect } from "vitest";
import {
  diaryProblem,
  groupProblem,
  lessonDecideProblem,
  lessonProblem,
  GROUP_MAX,
} from "./academic-class-work-rules";

const lesson = {
  term: "Mid Term" as const,
  className: "Grade 4",
  subject: "Mathematics",
  week: "Week - 1",
  chapter: "1",
  topic: "Fractions",
  lesson: "Halves",
  duration: "40 min",
};

describe("lesson plan rules", () => {
  it("accepts a complete plan and refuses an unknown week", () => {
    expect(lessonProblem(lesson)).toBeNull();
    expect(lessonProblem({ ...lesson, week: "Week - 6" })).toBe("Pick a valid week.");
  });

  it("only a Pending plan can be decided, and never by its sender", () => {
    const base = { submittedBy: "emp-3", actorId: "emp-6", decision: "Approved" };
    expect(lessonDecideProblem({ ...base, status: "Pending" })).toBeNull();
    expect(lessonDecideProblem({ ...base, status: "Approved" })).toBe(
      "This lesson plan is already decided.",
    );
    expect(lessonDecideProblem({ ...base, status: "Pending", actorId: "emp-3" })).toBe(
      "You cannot decide a lesson plan you sent.",
    );
    expect(lessonDecideProblem({ ...base, status: "Pending", decision: "Pending" })).toBe(
      "Decision must be Approved or Returned.",
    );
  });
});

describe("diary rules", () => {
  const note = {
    date: "2026-10-11",
    term: "Mid Term" as const,
    className: "Grade 4",
    section: "A",
    studentId: "",
    subject: "Mathematics",
    homeworkId: "",
    classworkId: "",
    note: "Read page 12",
  };

  it("accepts a class-wide note and checks the date shape", () => {
    expect(diaryProblem(note)).toBeNull();
    expect(diaryProblem({ ...note, date: "2026/10/11" })).toBe("Date must be YYYY-MM-DD.");
  });

  it("limits the note to 800 characters", () => {
    expect(diaryProblem({ ...note, note: "a".repeat(800) })).toBeNull();
    expect(diaryProblem({ ...note, note: "a".repeat(801) })).toBe(
      "Write the note (up to 800 characters).",
    );
  });
});

describe("project group rules", () => {
  const group = {
    className: "Grade 4",
    section: "A",
    name: "Team Falcon",
    subject: "Mathematics",
    topic: "Shapes",
    members: ["S-1", "S-2"],
  };

  it("needs at least two different students", () => {
    expect(groupProblem(group)).toBeNull();
    expect(groupProblem({ ...group, members: ["S-1"] })).toBe("Pick at least 2 students.");
    expect(groupProblem({ ...group, members: ["S-1", "S-1"] })).toBe(
      "A student is listed twice in the group.",
    );
  });

  it("allows at most 60 students", () => {
    const sixty = Array.from({ length: GROUP_MAX }, (_, i) => `S-${i + 1}`);
    expect(groupProblem({ ...group, members: sixty })).toBeNull();
    expect(groupProblem({ ...group, members: [...sixty, "S-61"] })).toBe(
      "A group can have at most 60 students.",
    );
  });
});
