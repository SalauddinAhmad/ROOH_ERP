import { describe, expect, it } from "vitest";
import { parseEmployeeCsv, splitCsvLine } from "./employee-csv";

const HEADER = "employee_id,name,username,role,branch_id,phone,email,password";

describe("staff CSV", () => {
  it("splits quoted fields with commas and doubled quotes", () => {
    expect(splitCsvLine('a,"b, c","d ""x"""')).toEqual(["a", "b, c", 'd "x"']);
  });

  it("reads a valid row with optional fields left empty", () => {
    const r = parseEmployeeCsv(`${HEADER}\nEMP-101,Rahim Uddin,,teacher,,,,\n`);
    expect(r.errors).toEqual([]);
    expect(r.rows).toEqual([
      {
        line: 2,
        employeeId: "EMP-101",
        name: "Rahim Uddin",
        username: null,
        role: "teacher",
        branchId: null,
        phone: null,
        email: null,
        password: null,
      },
    ]);
  });

  it("rejects an unknown role, a duplicate ID and a short password; the script then writes nothing", () => {
    const r = parseEmployeeCsv(
      [
        HEADER,
        "EMP-1,Ayesha,,teacher,,,,secret123",
        "EMP-1,Karim,,staff,,,,",
        "EMP-2,Sadia,,boss,,,,",
        "EMP-3,Nasrin,,staff,,,,short",
      ].join("\n"),
    );
    expect(r.rows.map((x) => x.employeeId)).toEqual(["EMP-1"]);
    expect(r.errors).toEqual([
      "Line 3: EMP-1 is listed twice.",
      'Line 4: role "boss" is not a known role.',
      "Line 5: password must be at least 8 characters.",
    ]);
  });

  it("reports missing columns and an empty file", () => {
    expect(parseEmployeeCsv("employee_id,name\nEMP-1,A").errors[0]).toMatch(/Missing column/);
    expect(parseEmployeeCsv("\n\n").errors).toEqual(["The file is empty."]);
  });
});
