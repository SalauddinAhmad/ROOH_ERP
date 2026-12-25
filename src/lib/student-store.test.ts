import { describe, expect, it } from "vitest";

const mem = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  },
});
const { recordTabs, studentRecordAccess } = await import("./student-store");

const TEACHER_PERMS = [
  "class.manage",
  "marks.enter",
  "lesson.plan",
  "students.view",
  "module.academics",
  "module.exams",
];
const teacher = { role: "teacher", assignedClass: "Grade 4-A" };
const grade4A = { className: "Grade 4", section: "A" };

describe("student record access", () => {
  it("gives a teacher the record of a student in their own class only", () => {
    expect(studentRecordAccess(teacher, TEACHER_PERMS, grade4A)).toBe("class");
    expect(
      studentRecordAccess(teacher, TEACHER_PERMS, { className: "Grade 4", section: "B" }),
    ).toBe("none");
    expect(
      studentRecordAccess(teacher, TEACHER_PERMS, { className: "Grade 5", section: "A" }),
    ).toBe("none");
  });
  it("needs students.view for a teacher, and a class to be assigned", () => {
    expect(studentRecordAccess(teacher, ["class.manage"], grade4A)).toBe("none");
    expect(studentRecordAccess({ role: "teacher" }, TEACHER_PERMS, grade4A)).toBe("none");
    expect(
      studentRecordAccess({ role: "teacher", assignedClass: "Nursery" }, TEACHER_PERMS, {
        className: "Nursery",
        section: "A",
      }),
    ).toBe("none");
  });
  it("does not give class access to non-teachers who also hold students.view", () => {
    const accountant = { role: "accountant" };
    expect(studentRecordAccess(accountant, ["students.view", "fees.collect"], grade4A)).toBe(
      "none",
    );
    expect(
      studentRecordAccess(
        { role: "hr_admin", assignedClass: "Grade 4-A" },
        ["students.view", "staff.view"],
        grade4A,
      ),
    ).toBe("none");
  });
  it("gives the full record to anyone with module.students, regardless of class", () => {
    expect(
      studentRecordAccess({ role: "super_admin" }, ["module.students"], {
        className: "Grade 10",
        section: "C",
      }),
    ).toBe("full");
    expect(
      studentRecordAccess(teacher, [...TEACHER_PERMS, "module.students"], {
        className: "Grade 10",
        section: "C",
      }),
    ).toBe("full");
  });
});

describe("record tabs", () => {
  const TABS = ["Overview", "Admission", "Fees", "Canteen", "Attendance", "Academics"] as const;
  it("hides Fees and Canteen from class access", () => {
    expect(recordTabs(TABS, "class")).toEqual(["Overview", "Admission", "Attendance", "Academics"]);
  });
  it("keeps every tab for full access", () => {
    expect(recordTabs(TABS, "full")).toEqual([...TABS]);
  });
});
