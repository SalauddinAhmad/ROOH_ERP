import { describe, it, expect } from "vitest";
import { normPhone, stageAfterActivity, dedupeMessage, leadStats, readLeadCsv } from "./lead-rules";

describe("normPhone: one phone, one lead", () => {
  it("accepts 017… and the +880 form as the same number", () => {
    expect(normPhone("01712345678")).toBe("01712345678");
    expect(normPhone("+8801712345678")).toBe("01712345678");
    expect(normPhone("880 17-1234 5678")).toBe("01712345678");
  });

  it("accepts a 10-digit number starting with 1 by adding the 0", () => {
    expect(normPhone("1712345678")).toBe("01712345678");
  });

  it("returns empty for a number that is not a Bangladesh mobile", () => {
    expect(normPhone("017123")).toBe("");
    expect(normPhone("01012345678")).toBe("");
  });
});

describe("stage progression", () => {
  it("a call or message moves New to Contacted", () => {
    expect(stageAfterActivity("New", "Call")).toBe("Contacted");
    expect(stageAfterActivity("New", "SMS")).toBe("Contacted");
  });

  it("a note does not move New", () => {
    expect(stageAfterActivity("New", "Note")).toBe("New");
  });

  it("an activity never moves a lead that is already past New", () => {
    expect(stageAfterActivity("Interested", "Call")).toBe("Interested");
  });
});

describe("dedupe message", () => {
  it("names the existing lead so staff can open it", () => {
    expect(dedupeMessage("LD-0001", "Karim")).toContain("LD-0001");
  });
});

describe("CSV import reading", () => {
  it("maps columns, strips formulas and counts invalid and repeated rows", () => {
    const r = readLeadCsv(
      "Full Name,Mobile Number,Email\n-+Rina,p:+8801555000111,\nKarim,01555000111,\nBad,01555000222,nope\n,,\n",
    );
    expect(r).toMatchObject({ duplicates: 1, invalid: 1 });
    expect("rows" in r && r.rows.map((x) => [x.guardian, x.phone, x.createdAt])).toEqual([
      ["Rina", "01555000111", ""],
    ]);
  });

  it("refuses more than 2,000 rows and a file without a phone column", () => {
    const many = "name,phone\n" + "A,01555000111\n".repeat(2001);
    expect(readLeadCsv(many)).toEqual({ error: "Import at most 2,000 leads at a time" });
    expect(readLeadCsv("x,y\n1,2")).toEqual({
      error: "File needs a name column and a phone column",
    });
  });
});

describe("lead figures", () => {
  it("counts follow-ups due and conversion", () => {
    const list = [
      { stage: "Admitted", nextFollowUp: "2027-01-01" },
      { stage: "Lost", nextFollowUp: "" },
      { stage: "New", nextFollowUp: "2027-01-02" },
      { stage: "Contacted", nextFollowUp: "2027-01-03" },
    ];
    expect(leadStats(list, "2027-01-02")).toEqual({
      total: 4,
      fresh: 1,
      admitted: 1,
      due: 1,
      conversion: 25,
    });
  });
});
