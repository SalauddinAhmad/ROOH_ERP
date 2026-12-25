import { describe, expect, it } from "vitest";
import { forGuardian } from "./calendar-store";
import { freshStorage } from "./test-helpers";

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

describe("the calendar's own entries", () => {
  it("keeps a removed entry in the archive when another one is saved", async () => {
    const memory = freshStorage();
    const { calendar } = await import("./calendar-store");
    const entry = (title: string) => ({
      kind: "Event" as const,
      title,
      from: "2027-01-10",
      to: "2027-01-10",
      audience: "All students",
      note: "",
    });
    const saved = () =>
      JSON.parse(memory.get("rooh-calendar-store-v2")!) as {
        entries: { id: string; title: string }[];
        archive?: unknown[];
      };
    expect(calendar.save(entry("Sports day"), "EMP-000")).toBeNull();
    calendar.remove(saved().entries.find((e) => e.title === "Sports day")!.id);
    expect(calendar.save(entry("Book fair"), "EMP-000")).toBeNull();
    expect(saved().entries.map((e) => e.title)).toContain("Book fair");
    expect(saved().entries.map((e) => e.title)).not.toContain("Sports day");
    expect(saved().archive).toMatchObject([{ list: "entries", row: { title: "Sports day" } }]);
  });
});
