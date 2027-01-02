import { describe, expect, it } from "vitest";

// The school server owns exam data: the browser copy is never read from or written to localStorage.
const old = JSON.stringify({ published: { "Mid Term|Grade 4|A": true } });
const memory = new Map<string, string>([["rooh-exam-store-v1", old]]);
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, value),
    removeItem: (key: string) => void memory.delete(key),
  },
});
const { exams, getExams, DEFAULT_GRADES } = await import("./exam-store");

describe("exam store holds server data in memory only", () => {
  it("ignores what an earlier version saved in this browser", () => {
    expect(getExams().published).toEqual({});
  });

  it("keeps new data out of localStorage and empties on clear", () => {
    exams.publish("Final Term|Grade 4|A", true);
    expect(getExams().published).toEqual({ "Final Term|Grade 4|A": true });
    expect(memory.get("rooh-exam-store-v1")).toBe(old);
    exams.clear();
    expect(getExams().published).toEqual({});
    expect(getExams().grades).toEqual(DEFAULT_GRADES);
  });
});
