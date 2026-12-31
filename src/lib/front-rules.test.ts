import { describe, it, expect } from "vitest";
import {
  normMobile,
  MOBILE,
  MAX_FILE,
  fileProblem,
  checkOutProblem,
  smsStatusFor,
  eventClashes,
} from "./front-rules";

describe("mobile numbers", () => {
  it("strips spaces and dashes before checking", () => {
    expect(normMobile("017 1234-5678")).toBe("01712345678");
  });

  it("accepts an 11-digit Bangladesh mobile starting 01[3-9]", () => {
    expect(MOBILE.test("01712345678")).toBe(true);
    expect(MOBILE.test("+8801712345678")).toBe(true);
  });

  it("rejects a 10-digit number and a 01[0-2] prefix", () => {
    expect(MOBILE.test("0171234567")).toBe(false);
    expect(MOBILE.test("01012345678")).toBe(false);
  });
});

describe("attachments are metadata only", () => {
  it("accepts a 1 KB PDF", () => {
    expect(fileProblem({ name: "letter.pdf", type: "application/pdf", size: 1024 })).toBeNull();
  });

  it("refuses a file over 5 MB", () => {
    expect(MAX_FILE).toBe(5 * 1024 * 1024);
    expect(
      fileProblem({ name: "big.pdf", type: "application/pdf", size: MAX_FILE + 1 }),
    ).not.toBeNull();
  });

  it("refuses a file type outside jpeg, png, webp and pdf", () => {
    expect(fileProblem({ name: "x.html", type: "text/html", size: 10 })).not.toBeNull();
  });
});

describe("SMS is never sent from Front Office", () => {
  it("a notice with SMS asked is recorded as waiting, not sent", () => {
    expect(smsStatusFor(true)).toBe("Waiting for SMS service");
  });

  it("a notice without SMS is Not requested", () => {
    expect(smsStatusFor(false)).toBe("Not requested");
  });
});

describe("visitor checkout", () => {
  it("checks out after the in time, once", () => {
    expect(checkOutProblem({ inTime: "10:00", outTime: "" }, "10:30")).toBeNull();
  });

  it("refuses out time on or before the in time", () => {
    expect(checkOutProblem({ inTime: "10:00", outTime: "" }, "09:00")).toBe(
      "Out time must be after in time",
    );
    expect(checkOutProblem({ inTime: "10:00", outTime: "" }, "10:00")).toBe(
      "Out time must be after in time",
    );
  });

  it("refuses a second checkout", () => {
    expect(checkOutProblem({ inTime: "10:00", outTime: "10:30" }, "11:00")).toBe(
      "Already checked out",
    );
  });
});

describe("venue clash", () => {
  const ev = (start: string, end: string, venue = "Main Field") => ({
    date: "2027-02-10",
    venue,
    start,
    end,
  });

  it("overlapping times on the same venue and date clash", () => {
    expect(eventClashes(ev("10:00", "12:00"), ev("09:00", "11:00"))).toBe(true);
  });

  it("back-to-back times do not clash", () => {
    expect(eventClashes(ev("11:00", "12:00"), ev("09:00", "11:00"))).toBe(false);
  });

  it("a different venue does not clash, and venue names match ignoring case", () => {
    expect(eventClashes(ev("10:00", "12:00", "Hall"), ev("09:00", "11:00", "Main Field"))).toBe(
      false,
    );
    expect(
      eventClashes(ev("10:00", "12:00", "main field"), ev("09:00", "11:00", "MAIN FIELD")),
    ).toBe(true);
  });
});
