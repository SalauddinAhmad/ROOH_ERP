import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addDays,
  addMonths,
  dateOf,
  dateTimeOf,
  daysAgo,
  isoDate,
  thisMonth,
  today,
} from "./dates";

afterEach(() => vi.useRealTimers());

describe("school dates", () => {
  it("uses Bangladesh time, so 2:30 AM on 1 January is already the new year", () => {
    vi.useFakeTimers({ now: new Date("2026-12-31T20:30:00Z") });
    expect(today()).toBe("2027-01-01");
    expect(thisMonth()).toBe("2027-01");
    expect(daysAgo(1)).toBe("2026-12-31");
  });
  it("changes the date at midnight in Dhaka", () => {
    expect(isoDate(new Date("2026-12-31T17:59:59Z"))).toBe("2026-12-31");
    expect(isoDate(new Date("2026-12-31T18:00:00Z"))).toBe("2027-01-01");
  });
  it("reads a saved moment as the school date, and leaves a plain date alone", () => {
    expect(dateOf("2026-12-26T19:05:00.000Z")).toBe("2026-12-27");
    expect(dateOf("2026-12-26")).toBe("2026-12-26");
    expect(dateOf("")).toBe("");
    expect(dateTimeOf("2026-12-26T19:05:00.000Z")).toBe("2026-12-27 01:05");
  });
  it("moves across months, years and leap days", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-11", 3)).toBe("2027-02");
  });
});
