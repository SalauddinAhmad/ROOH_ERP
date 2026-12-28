import { beforeEach, describe, expect, it } from "vitest";
import { freshStorage } from "./test-helpers";

beforeEach(() => void freshStorage());

// The app ships with no students, so each test admits this one child first.
const testStudent = {
  id: "RIS-2026-001",
  firstName: "Test",
  lastName: "Student",
  branchId: "BR-1",
  buildingId: "BL-1",
  session: "2026-2027",
  className: "Class 4",
  section: "A",
  house: "Al-Fajr",
  hand: "Right Hand" as const,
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
  status: "Active" as const,
  admittedOn: "2026-01-05",
};

async function setup() {
  const store = await import("./student-store");
  const error = store.students.admit(testStudent);
  if (error) throw new Error(error);
  const student = store.getStudents().students.find((s) => s.status === "Active")!;
  return { ...store, student };
}

describe("importing students", () => {
  it("skips an ID or a child that is already there, also twice in the same file", async () => {
    const { students, getStudents, student } = await setup();
    const before = getStudents().students.length;
    const fresh = { ...student, id: "RIS-2099-001", firstName: "Fatima" };
    const result = students.importStudents([
      fresh,
      { ...fresh, id: "RIS-2099-002" },
      { ...student, id: "RIS-2099-003" },
      { ...student, firstName: "Same ID" },
    ]);
    expect(result.added).toBe(1);
    expect(result.duplicates).toHaveLength(3);
    expect(getStudents().students).toHaveLength(before + 1);
  });
});

describe("leaving the school", () => {
  it("an exit is decided once and makes the student an alumnus", async () => {
    const { students, getStudents, student } = await setup();
    students.requestExit({
      studentId: student.id,
      exitDate: "2026-12-31",
      reason: "Moving",
      feedback: "",
    });
    const { id } = getStudents().exits.find((x) => x.studentId === student.id)!;
    expect(students.decideExit(id, "Approved", "EMP-000")).toBeNull();
    expect(students.decideExit(id, "Rejected", "EMP-000")).toMatch(/already decided/);
    expect(getStudents().students.find((s) => s.id === student.id)!.status).toBe("Alumni");
  });
  it("a transfer certificate gets its number and date once", async () => {
    const { students, getStudents, student } = await setup();
    const { today } = await import("./dates");
    students.requestTc({ studentId: student.id, reason: "Moving" });
    const { id } = getStudents().tcRequests.find((t) => t.studentId === student.id)!;
    expect(students.decideTc(id, "Approved", "EMP-000")).toBeNull();
    const issued = getStudents().tcRequests.find((t) => t.id === id)!;
    expect(issued).toMatchObject({ issuedOn: today(), decidedBy: "EMP-000" });
    expect(issued.certNo).toMatch(/^TC-\d{4}-\d{3}$/);
    expect(students.decideTc(id, "Approved", "EMP-000")).toMatch(/already decided/);
  });
});

describe("promotion and exam passes", () => {
  it("promotes only to a later session", async () => {
    const { getStudents, student } = await setup();
    const { exams, getExams } = await import("./exam-store");
    const place = { className: student.className, section: student.section };
    const count = () => getExams().promotions.length;
    const before = count();
    exams.promote([student.id], { ...place, session: student.session }, "Passed");
    exams.promote([student.id], { ...place, session: "2001-2002" }, "Passed");
    expect(count()).toBe(before);
    exams.promote([student.id], { ...place, session: "2090-2091" }, "Passed");
    expect(count()).toBe(before + 1);
    expect(getStudents().students.find((s) => s.id === student.id)!.session).toBe("2090-2091");
  });
  it("a temporary pass is decided once", async () => {
    const { student } = await setup();
    const { exams, getExams } = await import("./exam-store");
    const pass = { studentId: student.id, term: "Final Term" as const, exam: "Final" };
    exams.addPass({ ...pass, start: "2026-12-01", end: "2026-12-05" });
    const { id } = getExams().passes.find((p) => p.studentId === student.id)!;
    expect(exams.decidePass(id, "Rejected", "EMP-000")).toBeNull();
    expect(exams.decidePass(id, "Approved", "EMP-000")).toMatch(/already decided/);
  });
});
