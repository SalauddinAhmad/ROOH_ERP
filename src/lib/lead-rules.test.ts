import { describe, it, expect } from "vitest";
import { normPhone, stageAfterActivity, dedupeMessage } from "./lead-rules";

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
