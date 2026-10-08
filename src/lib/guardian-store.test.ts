// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { __resetGuardians, canUsePortal, guardians } from "./guardian-store";
import { forGuardian } from "./calendar-store";

describe("guardian logins", () => {
  beforeEach(() => __resetGuardians());
  it("signs a sample student in and rejects a wrong password", async () => {
    expect(await guardians.signIn("ris-2026-001", "123456")).toEqual({ studentId: "RIS-2026-001", needCode: false });
    expect(await guardians.signIn("RIS-2026-001", "wrong")).toHaveProperty("error");
  });
  it("locks after 5 wrong tries", async () => {
    for (let i = 0; i < 5; i++) await guardians.signIn("RIS-2026-002", "bad");
    expect(await guardians.signIn("RIS-2026-002", "123456")).toEqual({ error: expect.stringContaining("wait") });
  });
  it("office password replaces the old one", async () => {
    expect(await guardians.setPassword("RIS-2026-003", "12", "EMP-000")).toMatch(/at least/);
    expect(await guardians.setPassword("RIS-2026-003", "garden42", "EMP-000")).toBeNull();
    expect(await guardians.signIn("RIS-2026-003", "123456")).toHaveProperty("error");
    expect(await guardians.signIn("RIS-2026-003", "garden42")).toHaveProperty("studentId");
  });
  it("delete request goes to the office; approval closes the login only", () => {
    expect(guardians.requestDelete("RIS-2026-001", "no")).toMatch(/reason/);
    expect(guardians.requestDelete("RIS-2026-001", "Moving abroad")).toBeNull();
    expect(guardians.requestDelete("RIS-2026-001", "Moving abroad")).toMatch(/already/);
    expect(canUsePortal("RIS-2026-001")).toBe(true);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getGuardians } = require("./guardian-store") as typeof import("./guardian-store");
    guardians.decideDelete(getGuardians().deleteRequests[0]!.id, "Approved", "EMP-000");
    expect(canUsePortal("RIS-2026-001")).toBe(false);
  });
});

describe("calendar audience for guardians", () => {
  it("hides meetings and staff-only entries, respects class ranges", () => {
    expect(forGuardian({ kind: "Meeting", audience: "All" }, "KG")).toBe(false);
    expect(forGuardian({ kind: "Event", audience: "Teachers" }, "KG")).toBe(false);
    expect(forGuardian({ kind: "Event", audience: "All" }, "KG")).toBe(true);
    expect(forGuardian({ kind: "Tour", audience: "Play to Grade 5" }, "Grade 3")).toBe(true);
    expect(forGuardian({ kind: "Tour", audience: "Play to Grade 5" }, "Grade 7")).toBe(false);
  });
});
