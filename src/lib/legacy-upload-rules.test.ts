import { describe, expect, it } from "vitest";
import { planLegacyUpload } from "./legacy-upload-rules";

describe("planLegacyUpload", () => {
  const apps = [
    { formNo: "F-1", status: "Pending" },
    { formNo: "F-2", status: "Eligible" },
    { formNo: "F-3", status: "Admitted" },
    { formNo: "F-4", status: "Pending" },
  ];
  const students = [{ id: "S-1" }, { id: "S-2" }, { id: "S-3" }];

  it("sends only what the server does not hold; Admitted applications go after students", () => {
    const plan = planLegacyUpload(apps, students, new Set(["F-4"]), new Set(["S-2"]));
    expect(plan.applicants.map((a) => a.formNo)).toEqual(["F-1", "F-2"]);
    expect(plan.admittedLater.map((a) => a.formNo)).toEqual(["F-3"]);
    expect(plan.applicantsOnServer).toBe(1);
    expect(plan.students.map((s) => s.id)).toEqual(["S-1", "S-3"]);
    expect(plan.studentsOnServer).toBe(1);
  });

  it("never sends a record the server already holds; sends the rest once", () => {
    const plan = planLegacyUpload(
      apps,
      students,
      new Set(["F-1", "F-2"]),
      new Set(["S-1", "S-2", "S-3"]),
    );
    expect(plan.applicants.map((x) => x.formNo)).toEqual(["F-4"]);
    expect(plan.admittedLater.map((a) => a.formNo)).toEqual(["F-3"]);
    expect(plan.students).toEqual([]);
    expect(plan.applicantsOnServer).toBe(2);
    expect(plan.studentsOnServer).toBe(3);
  });

  it("empty browser data sends nothing and holds nothing", () => {
    const plan = planLegacyUpload([], [], new Set(), new Set());
    expect(plan).toEqual({
      applicants: [],
      admittedLater: [],
      applicantsOnServer: 0,
      students: [],
      studentsOnServer: 0,
    });
  });
});
