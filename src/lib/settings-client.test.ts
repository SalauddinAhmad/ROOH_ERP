import { beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({
  loadSettingsFn: vi.fn(),
  savePrefixFn: vi.fn(),
  savePeriodFn: vi.fn(),
  saveSchoolFn: vi.fn(),
  saveSessionFn: vi.fn(),
  archiveSettingFn: vi.fn(),
}));
vi.mock("./settings.functions", () => server);

const { refreshSettings, settingsApi } = await import("./settings-client");

const data = {
  schools: [],
  sessions: [],
  prefixes: [{ id: "PFX-1", type: "Student", prefix: "RIS-", session: "2026-2027" }],
  periods: [],
};
const add = { type: "Student" as const, prefix: "new-", session: "2026-2027" };

describe("settings client", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    server.loadSettingsFn.mockResolvedValue(data);
    await refreshSettings();
  });

  it("adding never replaces a saved prefix; editing it is sent with its ID", async () => {
    expect(await settingsApi.savePrefix(add)).toBe("Student prefix already set for 2026-2027");
    expect(server.savePrefixFn).not.toHaveBeenCalled();
    server.savePrefixFn.mockResolvedValue({ ok: true, id: "PFX-1" });
    expect(await settingsApi.savePrefix({ ...add, id: "PFX-1" })).toBeNull();
    expect(server.savePrefixFn.mock.calls[0]![0].data).toMatchObject({
      id: "PFX-1",
      prefix: "NEW-",
      sessionName: "2026-2027",
    });
  });

  it("needs an active session, and reports success only after the server answers ok", async () => {
    expect(await settingsApi.savePrefix({ ...add, session: "" })).toMatch(/active session/);
    server.archiveSettingFn.mockRejectedValueOnce(new Error("offline"));
    expect(await settingsApi.remove("prefix", "PFX-1")).toMatch(/did not confirm/);
    server.archiveSettingFn.mockResolvedValue({ ok: true, id: "PFX-1" });
    expect(await settingsApi.remove("prefix", "PFX-1")).toBeNull();
    const keys = server.archiveSettingFn.mock.calls.map((c) => c[0].data.idempotencyKey);
    // The retry after a lost reply sends the same key.
    expect(keys[1]).toBe(keys[0]);
  });
});
