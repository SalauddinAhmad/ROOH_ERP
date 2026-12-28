import { beforeEach, describe, expect, it } from "vitest";

const mem = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  },
});
const { leads, getLeads, __resetLeads, normPhone, stats } = await import("./lead-store");
const { students } = await import("./student-store");

beforeEach(() => {
  mem.clear();
  __resetLeads();
});
// A student admitted from an earlier admission, so that a lead can be moved to Admitted.
function admittedStudent(id: string) {
  return {
    id,
    branchId: "BR-1",
    buildingId: "MAIN",
    firstName: "Test",
    lastName: "Child",
    session: "2026-2027",
    className: "KG",
    section: "A",
    house: "Al-Fajr",
    hand: "Right Hand" as const,
    dob: "2020-03-01",
    gender: "Female",
    nationality: "Bangladeshi",
    religion: "Islam",
    birthCert: "",
    fatherName: "Test Father",
    fatherPhone: "01712000000",
    motherName: "Test Mother",
    motherPhone: "",
    address: "Uttara, Dhaka",
    status: "Active" as const,
    admittedOn: "2026-01-15",
  };
}
const ok = (r: string | null) => expect(r).toBeNull();
const base = {
  source: "Website" as const,
  campaign: "",
  guardian: "Sadia",
  phone: "+880 1912-345678",
  email: "",
  child: "",
  classWanted: "KG",
  area: "",
  assignedTo: "EMP-001",
  nextFollowUp: "",
};

describe("phones", () => {
  it("normalises BD numbers", () => {
    expect(normPhone("+8801912345678")).toBe("01912345678");
    expect(normPhone("1912345678")).toBe("01912345678");
    expect(normPhone("0121234567")).toBe("");
  });
});

describe("lead lifecycle", () => {
  it("adds, rejects duplicates, logs calls and moves stages", () => {
    ok(leads.save(base, "EMP-001"));
    const l = getLeads().leads.find((x) => x.guardian === "Sadia")!;
    expect(l.phone).toBe("01912345678");
    expect(leads.save({ ...base, guardian: "Other" }, "E")).toMatch(/already belongs/);
    ok(leads.log(l.id, "Call", "Answered", "Wants KG", "EMP-001", "2026-10-10"));
    expect(getLeads().leads.find((x) => x.id === l.id)!.stage).toBe("Contacted");
    expect(leads.move(l.id, "Lost", "E")).toMatch(/reason/);
    expect(leads.move(l.id, "Applied", "E", { applicantId: "nope" })).toMatch(/Form No/);
    expect(leads.move(l.id, "Admitted", "E", { studentId: "RIS-9999-999" })).toMatch(/Student ID/);
    expect(students.admit(admittedStudent("RIS-2026-101"))).toBeNull();
    ok(leads.move(l.id, "Admitted", "E", { studentId: "ris-2026-101" }));
    expect(leads.move(l.id, "Lost", "E", { lostReason: "x" })).toMatch(/closed/);
    const done = getLeads().leads.find((x) => x.id === l.id)!;
    expect(done.activities.map((a) => a.kind)).toEqual(["Stage", "Call", "Created"]);
    expect(stats(getLeads().leads).admitted).toBe(1);
  });
  it("validates input", () => {
    ok(leads.save(base, "E"));
    const id = getLeads().leads[0]!.id;
    expect(leads.save({ ...base, phone: "123" }, "E")).toMatch(/mobile/);
    expect(leads.save({ ...base, guardian: " " }, "E")).toMatch(/guardian/);
    expect(leads.save({ ...base, email: "bad" }, "E")).toMatch(/email/);
    expect(leads.log(id, "Note", "", " ", "E")).toMatch(/note/);
  });
});

describe("import", () => {
  it("imports Facebook CSV, skipping invalid and duplicate rows, strips formulas", () => {
    // Existing lead with the number that the CSV repeats below.
    ok(leads.save({ ...base, guardian: "Existing Parent", phone: "01711223344" }, "EMP-001"));
    const csv =
      "full_name,phone_number,email,campaign_name\nRina,+8801555000111,,Admission 2027\n=HYPERLINK(),01555000222,,\nBad,123,,\nDup,01711223344,,\n";
    const r = leads.importCsv(csv, "Facebook Ads", "EMP-001");
    expect(r).toEqual({ added: 2, duplicates: 1, invalid: 1 });
    expect(getLeads().leads.some((l) => l.guardian.startsWith("="))).toBe(false);
    expect(leads.importCsv("x,y\n1,2", "Website", "E").error).toMatch(/name column/);
  });
});
