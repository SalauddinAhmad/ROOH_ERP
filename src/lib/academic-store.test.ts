import { beforeEach, describe, expect, it } from "vitest";
import { freshStorage } from "./test-helpers";

beforeEach(() => void freshStorage());

describe("classes and subjects", () => {
  it("a subject with marks cannot be renamed or deleted", async () => {
    const { academics, getAcademics } = await import("./academic-store");
    academics.addSubject({
      session: "2026-2027",
      className: "Grade 9",
      name: "Astronomy",
      examEligible: true,
    });
    const id = getAcademics().subjects.find((s) => s.name === "Astronomy")!.id;
    expect(academics.removeSubject(id, true)).toMatch(/cannot delete/);
    expect(
      academics.editSubject(id, { className: "Grade 9", name: "Space", examEligible: true }, true),
    ).not.toBeNull();
    expect(academics.removeSubject(id, false)).toBeNull();
  });
  it("a section with enrolled students cannot be deleted", async () => {
    const { academics, getAcademics } = await import("./academic-store");
    const first = getAcademics().sections[0]!;
    const error = (await import("./student-store")).students.admit({
      id: "RIS-2026-010",
      firstName: "Test",
      lastName: "Enrolled",
      branchId: "BR-1",
      buildingId: "BL-1",
      session: first.session,
      className: first.className,
      section: first.section,
      house: "Al-Fajr",
      hand: "Right Hand",
      dob: "2016-01-01",
      gender: "Female",
      nationality: "Bangladeshi",
      religion: "Islam",
      birthCert: "",
      fatherName: "Test Father",
      fatherPhone: "01711111111",
      motherName: "Test Mother",
      motherPhone: "01722222222",
      address: "Uttara, Dhaka",
      status: "Active",
      admittedOn: "2026-01-05",
    });
    if (error) throw new Error(error);
    const used = getAcademics().sections.find(
      (c) =>
        c.className === first.className &&
        c.section === first.section &&
        c.session === first.session,
    )!;
    expect(academics.removeSection(used.id)).not.toBeNull();
    expect(getAcademics().sections).toContainEqual(used);
    // The same class added for another session by mistake has no students, so it can go.
    academics.addSection({ ...used, session: "2030-2031" });
    const mistake = getAcademics().sections.find((c) => c.session === "2030-2031")!;
    expect(academics.removeSection(mistake.id)).toBeNull();
  });
});

describe("lesson plans", () => {
  it("are decided once and remember who decided", async () => {
    const { academics, getAcademics } = await import("./academic-store");
    academics.saveLesson({
      term: "Mid Term",
      className: "Grade 4",
      subject: "Mathematics",
      week: "Week 1",
      chapter: "1",
      topic: "Fractions",
      lesson: "Halves",
      duration: "40",
      submittedOn: "2026-10-01",
      by: "EMP-001",
      status: "Pending",
    });
    const id = getAcademics().lessons.find((l) => l.topic === "Fractions")!.id;
    expect(academics.decideLesson(id, "Approved", "EMP-000")).toBeNull();
    expect(academics.decideLesson(id, "Returned", "EMP-000")).toMatch(/already decided/);
    expect(getAcademics().lessons.find((l) => l.id === id)).toMatchObject({
      status: "Approved",
      decidedBy: "EMP-000",
    });
  });
});

describe("substitutes", () => {
  // 2026-10-11 is a Sunday, a school day in Dhaka.
  const cover = {
    date: "2026-10-11",
    term: "Mid Term" as const,
    className: "Grade 9",
    section: "X",
    period: 2,
    subject: "Science",
    teacherId: "EMP-A",
    substituteId: "EMP-B",
    status: "Assigned" as const,
  };
  it("one class gets one substitute per period, and one teacher covers one class", async () => {
    const { academics } = await import("./academic-store");
    expect(academics.saveSubstitute(cover)).toBeNull();
    expect(academics.saveSubstitute({ ...cover, substituteId: "EMP-C" })).toMatch(
      /already has a substitute/,
    );
    expect(academics.saveSubstitute({ ...cover, section: "Y" })).toMatch(/already covers/);
    expect(academics.saveSubstitute({ ...cover, period: 3 })).toBeNull();
  });
  it("a teacher with an own class in that period is refused", async () => {
    const { academics, classKey } = await import("./academic-store");
    const free = { subject: "", teacherId: "" };
    academics.saveRoutine(classKey("Grade 8", "Z"), "Sunday", [
      free,
      { subject: "English", teacherId: "EMP-B" },
    ]);
    expect(academics.saveSubstitute(cover)).toMatch(/own class/);
    expect(academics.saveSubstitute({ ...cover, period: 1 })).toBeNull();
  });
});
