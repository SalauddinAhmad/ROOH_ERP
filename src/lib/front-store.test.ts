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
const { front, getFront, __resetFront } = await import("./front-store");

beforeEach(() => {
  mem.clear();
  __resetFront();
});
const ok = (r: string | null) => expect(r).toBeNull();
const pdf = { name: "a.pdf", size: 1000, type: "application/pdf" };

describe("Complaints", () => {
  const c = {
    date: "2026-10-01",
    type: "Technical Issues" as const,
    by: "Guardian",
    mobile: "017 1100-0009",
    details: "WiFi down",
    file: pdf,
    status: "Open" as const,
    resolution: "",
  };
  it("adds, edits, keeps creator, deletes", () => {
    ok(front.saveComplaint(c, "EMP-002"));
    const r = getFront().complaints.find((x) => x.details === "WiFi down")!;
    expect(r.mobile).toBe("01711000009");
    ok(front.saveComplaint({ ...r, status: "Resolved", resolution: "Router replaced" }, "EMP-000"));
    const u = getFront().complaints.find((x) => x.id === r.id)!;
    expect([u.status, u.createdBy]).toEqual(["Resolved", "EMP-002"]);
    front.remove("complaints", r.id);
    expect(getFront().complaints.some((x) => x.id === r.id)).toBe(false);
  });
  it("rejects bad input", () => {
    expect(front.saveComplaint({ ...c, mobile: "12345" }, "E")).toMatch(/mobile/);
    expect(front.saveComplaint({ ...c, details: " " }, "E")).toMatch(/details/);
    expect(front.saveComplaint({ ...c, type: "X" as never }, "E")).toMatch(/type/);
    expect(
      front.saveComplaint(
        { ...c, file: { name: "x.exe", size: 10, type: "application/x-msdownload" } },
        "E",
      ),
    ).toMatch(/JPG/);
    expect(front.saveComplaint({ ...c, file: { ...pdf, size: 6 * 1024 * 1024 } }, "E")).toMatch(
      /5 MB/,
    );
    expect(front.saveComplaint({ ...c, status: "Resolved" }, "E")).toMatch(/resolved/);
    expect(front.saveComplaint({ ...c, id: "nope" }, "E")).toMatch(/not found/);
  });
});

describe("Postal", () => {
  const p = {
    kind: "dispatch" as const,
    date: "2026-10-03",
    from: "ROOH",
    to: "Ministry",
    ref: "R-1",
    address: "",
    note: "",
    file: undefined,
  };
  it("blocks duplicate reference per direction, allows edit", () => {
    ok(front.savePost(p, "E"));
    expect(front.savePost({ ...p, ref: "r-1" }, "E")).toMatch(/already/);
    ok(front.savePost({ ...p, kind: "receive" }, "E"));
    const r = getFront().posts.find((x) => x.kind === "dispatch" && x.ref === "R-1")!;
    ok(front.savePost({ ...r, to: "Board" }, "E"));
    expect(front.savePost({ ...p, ref: "" }, "E")).toMatch(/reference/);
  });
});

describe("Visitors", () => {
  const v = {
    date: "2026-10-05",
    name: "Karim",
    purpose: "Meeting",
    mobile: "01911000003",
    meet: "",
    inTime: "10:00",
    outTime: "",
  };
  it("checks in and out once", () => {
    ok(front.saveVisitor(v, "E"));
    const r = getFront().visitors.find((x) => x.name === "Karim")!;
    expect(front.checkOut(r.id, "09:00")).toMatch(/after/);
    ok(front.checkOut(r.id, "11:00"));
    expect(front.checkOut(r.id, "12:00")).toMatch(/Already/);
  });
  it("rejects future date and wrong times", () => {
    expect(front.saveVisitor({ ...v, date: "2999-01-01" }, "E")).toMatch(/future/);
    expect(front.saveVisitor({ ...v, outTime: "09:00" }, "E")).toMatch(/after/);
    expect(front.saveVisitor({ ...v, inTime: "" }, "E")).toMatch(/in time/);
  });
});

describe("Event news", () => {
  const n = {
    for: "Student" as const,
    name: "Exam notice",
    description: "Exams start",
    from: "2026-11-01",
    to: "2026-11-05",
    sms: true,
    file: undefined,
  };
  it("queues SMS only as a request and validates dates", () => {
    ok(front.saveNotice(n, "E"));
    expect(getFront().notices.find((x) => x.name === "Exam notice")!.smsStatus).toBe(
      "Waiting for SMS service",
    );
    expect(front.saveNotice({ ...n, to: "2026-10-01" }, "E")).toMatch(/before/);
    expect(front.saveNotice({ ...n, for: "" as never }, "E")).toMatch(/for/);
  });
});

describe("School events", () => {
  const e = {
    name: "Science fair",
    type: "Academic" as const,
    date: "2026-12-01",
    start: "09:00",
    end: "12:00",
    venue: "Main Hall",
    organizer: "",
    audience: "",
    description: "",
  };
  it("blocks venue clashes but allows edits of the same event", () => {
    ok(front.saveEvent(e, "E"));
    expect(
      front.saveEvent(
        { ...e, name: "Quiz", start: "11:00", end: "13:00", venue: "main hall" },
        "E",
      ),
    ).toMatch(/already booked/);
    ok(front.saveEvent({ ...e, name: "Quiz", start: "12:00", end: "13:00" }, "E"));
    const r = getFront().events.find((x) => x.name === "Science fair")!;
    ok(front.saveEvent({ ...r, end: "11:30" }, "E"));
    expect(front.saveEvent({ ...e, end: "08:00" }, "E")).toMatch(/after/);
  });
});
