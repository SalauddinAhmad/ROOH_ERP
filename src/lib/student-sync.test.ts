import { describe, expect, it, vi } from "vitest";

// What the student record is told about the three lists: nothing reads as "none" until the server
// has answered, and a record the server does not hold is known to be only in this browser.
const records = vi.hoisted(() => ({
  listStudentsFn: vi.fn(),
  listApplicantsFn: vi.fn(),
  saveStudentFn: vi.fn(),
  saveApplicantFn: vi.fn(),
}));
const desk = vi.hoisted(() => ({ loadStudentDeskFn: vi.fn() }));
vi.mock("./student-records.functions", () => records);
vi.mock("./student-desk.functions", () => desk);

const { getStudentSync, refreshApplicants, refreshStudentDesk, refreshStudents } =
  await import("./student-store");

describe("student lists read from the server", () => {
  it("starts as loading, not as empty", () => {
    expect(getStudentSync()).toMatchObject({ students: "loading", desk: "loading" });
  });

  it("tells a failed load from a refused one and from a good one", async () => {
    records.listStudentsFn.mockRejectedValueOnce(new Error("offline"));
    records.listApplicantsFn.mockRejectedValueOnce(new Error("offline"));
    desk.loadStudentDeskFn.mockResolvedValueOnce(null);
    await Promise.all([refreshStudents(), refreshApplicants(), refreshStudentDesk()]);
    expect(getStudentSync()).toMatchObject({
      students: "failed",
      applicants: "failed",
      desk: "denied",
    });

    desk.loadStudentDeskFn.mockRejectedValueOnce(new Error("offline"));
    await refreshStudentDesk();
    expect(getStudentSync().desk).toBe("failed");

    records.listStudentsFn.mockResolvedValueOnce({
      ok: true,
      rows: [{ studentId: "RIS-2026-001", record: '{"id":"RIS-2026-001"}' }],
    });
    await refreshStudents();
    expect(getStudentSync().students).toBe("ready");
    expect([...getStudentSync().serverIds]).toEqual(["RIS-2026-001"]);
  });
});
