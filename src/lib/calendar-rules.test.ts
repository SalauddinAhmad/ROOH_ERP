import { describe, expect, it } from "vitest";
import { eventItem, forGuardian, validate } from "./calendar-rules";

const shown = (audience: string, className: string) =>
  forGuardian({ kind: "Event", audience }, className);

describe("what guardians see in the calendar", () => {
  it.each([
    ["", "Grade 4", true],
    ["All students", "Grade 4", true],
    ["Students & Guardians", "KG", true],
    ["Grade 4-A", "Grade 4", true],
    ["Grade 4-A", "KG", false],
    ["Guardians of KG", "KG", true],
    ["Guardians of KG", "Grade 4", false],
    ["Play to Grade 5", "Grade 4", true],
    ["Play to Grade 5", "Grade 6", false],
    ["Board of Directors", "Grade 4", false],
    ["Grades 1-5", "Grade 3", true],
    ["Classes 1 to 5", "Grade 6", false],
    ["1-5", "Grade 5", true],
    ["1-5", "KG", false],
    ["Grade 1, 2 and 3", "Grade 3", true],
    ["Grade 1, 2 and 3", "Grade 4", false],
    ["Grade 1 to Grade 12", "Grade 9", true],
    ["Play to KG, Grade 4", "Grade 4", true],
    ["Playgroup", "PG", true],
    ["Playgroup", "Grade 4", false],
    ["Early Years", "KG", true],
    ["Early Years", "Grade 1", false],
    ["School play for all students", "Grade 4", true],
  ])("audience %j for %s: %s", (audience, className, expected) => {
    expect(shown(audience, className)).toBe(expected);
  });
  it("never shows meetings", () => {
    expect(forGuardian({ kind: "Meeting", audience: "All students" }, "Grade 4")).toBe(false);
  });
});

describe("calendar entry rules", () => {
  const entry = {
    kind: "Event" as const,
    title: "Sports day",
    from: "2027-01-10",
    to: "2027-01-10",
    audience: "All",
    note: "",
  };
  it.each([
    [{}, null],
    [{ title: " " }, "Enter the title"],
    [{ title: "x".repeat(121) }, "Title is too long (max 120)"],
    [{ from: "" }, "Choose the start date"],
    [{ to: "2027-01-09" }, "End date cannot be before start date"],
    [{ to: "2027-05-10" }, null],
    [{ to: "2027-05-11" }, "An entry can span at most 120 days"],
    [{ note: "x".repeat(501) }, "Note is too long (max 500)"],
  ])("%j: %s", (patch, expected) => {
    expect(validate({ ...entry, ...patch })).toBe(expected);
  });
});

describe("a Front Office event on the calendar", () => {
  const ev = {
    id: "1",
    name: "Fair",
    type: "Cultural" as const,
    date: "2027-02-01",
    start: "09:00",
    end: "11:00",
    venue: "Hall",
    audience: "All",
    createdBy: "EMP-1",
  };
  it("shows the time and venue, and keeps Holiday and Meeting as their own kinds", () => {
    expect(eventItem(ev)).toMatchObject({
      id: "FO-1",
      kind: "Event",
      note: "09:00–11:00 · Hall",
      source: "Front Office",
    });
    expect(eventItem({ ...ev, type: "Holiday" }).kind).toBe("Holiday");
    expect(eventItem({ ...ev, type: "Meeting" }).kind).toBe("Meeting");
  });
});
