import { describe, expect, it } from "vitest";
import { forGuardian } from "./calendar-store";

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
  ])("audience %j for %s: %s", (audience, className, expected) => {
    expect(shown(audience, className)).toBe(expected);
  });
  it("never shows meetings", () => {
    expect(forGuardian({ kind: "Meeting", audience: "All students" }, "Grade 4")).toBe(false);
  });
});
