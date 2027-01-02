import { describe, it, expect } from "vitest";
import {
  normMobile,
  MOBILE,
  MAX_FILE,
  fileProblem,
  checkOutProblem,
  smsStatusFor,
  eventClashes,
  complaintProblem,
  postProblem,
  visitorProblem,
  noticeProblem,
  eventProblem,
  uploadProblem,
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

describe("attachment description", () => {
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

describe("an attachment upload", () => {
  // "%PDF-1.4" is 8 bytes.
  const pdf = { name: "a.pdf", type: "application/pdf", size: 8, data: "JVBERi0xLjQ=" };
  it("accepts a whole file of the type it says", () => {
    expect(uploadProblem(pdf)).toBeNull();
  });
  it("refuses a name without the file, a short file and a disguised one", () => {
    expect(uploadProblem({ ...pdf, data: undefined })).toBe(
      "The attachment did not upload. Choose the file again",
    );
    expect(uploadProblem({ ...pdf, size: 9 })).toBe("The attachment did not upload completely");
    expect(uploadProblem({ ...pdf, type: "image/png" })).toBe(
      "The file does not match its type (JPG, PNG, WebP or PDF)",
    );
    expect(uploadProblem({ ...pdf, data: "not base64!!" })).toBe(
      "The attachment is not a valid file",
    );
  });
});

describe("form rules", () => {
  const complaint = {
    date: "2026-10-01",
    type: "Technical Issues",
    by: "Guardian",
    mobile: "017 1100-0009",
    details: "WiFi down",
    status: "Open",
    resolution: "",
  };
  it("complaint", () => {
    expect(complaintProblem(complaint)).toBeNull();
    expect(complaintProblem({ ...complaint, mobile: "12345" })).toMatch(/mobile/);
    expect(complaintProblem({ ...complaint, details: " " })).toMatch(/details/);
    expect(complaintProblem({ ...complaint, type: "X" })).toMatch(/type/);
    expect(complaintProblem({ ...complaint, status: "Resolved" })).toMatch(/resolved/);
  });
  it("postal", () => {
    const post = {
      kind: "dispatch",
      date: "2026-10-03",
      from: "ROOH",
      to: "Ministry",
      ref: "R-1",
      address: "",
      note: "",
    };
    expect(postProblem(post)).toBeNull();
    expect(postProblem({ ...post, ref: "" })).toMatch(/reference/);
  });
  it("visitor", () => {
    const v = {
      date: "2026-10-05",
      name: "Karim",
      purpose: "Meeting",
      mobile: "01911000003",
      meet: "",
      inTime: "10:00",
      outTime: "",
      today: "2026-10-05",
    };
    expect(visitorProblem(v)).toBeNull();
    expect(visitorProblem({ ...v, date: "2026-10-06" })).toMatch(/future/);
    expect(visitorProblem({ ...v, outTime: "09:00" })).toMatch(/after/);
    expect(visitorProblem({ ...v, inTime: "" })).toMatch(/in time/);
  });
  it("notice", () => {
    const n = {
      for: "Student",
      name: "Exam notice",
      description: "Exams start",
      from: "2026-11-01",
      to: "2026-11-05",
    };
    expect(noticeProblem(n)).toBeNull();
    expect(noticeProblem({ ...n, to: "2026-10-01" })).toMatch(/before/);
    expect(noticeProblem({ ...n, for: "" })).toMatch(/for/);
  });
  it("event", () => {
    const e = {
      name: "Science fair",
      type: "Academic",
      date: "2026-12-01",
      start: "09:00",
      end: "12:00",
      venue: "Main Hall",
      organizer: "",
      audience: "",
      description: "",
    };
    expect(eventProblem(e)).toBeNull();
    expect(eventProblem({ ...e, end: "08:00" })).toMatch(/after/);
  });
});
