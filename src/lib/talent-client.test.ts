import { describe, expect, it, vi } from "vitest";

// How a daily-task change is reported when the server does not answer. All values are made up.
const server = vi.hoisted(() => ({
  setTaskStatusFn: vi.fn(),
  myTasksFn: vi.fn(async () => ({ staff: [], tasks: [] })),
  loadTalentFn: vi.fn(async () => null),
}));
vi.mock("./talent.functions", () => server);

const { talent } = await import("./talent-client");

describe("talent client", () => {
  it("reports success only after the server says ok, and retries with the same key", async () => {
    server.setTaskStatusFn.mockRejectedValueOnce(new Error("offline"));
    expect(await talent.setTask("TK-1", "Done", "", true)).toMatch(/did not confirm/);
    server.setTaskStatusFn.mockResolvedValue({ ok: true, id: "TK-1" });
    expect(await talent.setTask("TK-1", "Done", "", true)).toBeNull();
    const keys = server.setTaskStatusFn.mock.calls.map((c) => c[0].data.idempotencyKey);
    expect(keys[1]).toBe(keys[0]);
    // The Task View reloads only the person's own list, which needs no HR permission.
    expect(server.myTasksFn).toHaveBeenCalled();
    expect(server.loadTalentFn).not.toHaveBeenCalled();
  });
});
