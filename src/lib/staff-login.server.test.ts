import { beforeEach, describe, expect, it, vi } from "vitest";
import { authSessions, employees, loginAttempts } from "./db/schema";

// Every try hashes a real password on purpose (about half a second on a slow PC).
vi.setConfig({ testTimeout: 20_000 });

// A small stand-in for the three tables staffLogin uses. Conditions are not evaluated: each test uses one person.
type Attempt = { id: number; identifier: string; ok: boolean };
let account: Record<string, unknown> | null = null;
let attempts: Attempt[] = [];
let sessions: Record<string, unknown>[] = [];
let deleted = 0;
let lock: Promise<void> = Promise.resolve();
const rowsOf = (table: unknown) =>
  table === employees ? (account ? [account] : []) : [...attempts].reverse();
const db = {
  transaction: async (work: (tx: unknown) => Promise<unknown>) => {
    let release = () => {};
    let held = false;
    // The advisory lock: the next transaction that asks for it waits until this one ends.
    // Taking a second lock inside the same transaction does not wait for itself (as in Postgres).
    const execute = async () => {
      if (held) return;
      held = true;
      const before = lock;
      lock = new Promise<void>((done) => (release = done));
      await before;
    };
    try {
      return await work({ ...db, execute });
    } finally {
      release();
    }
  },
  select: (fields?: Record<string, unknown>) => ({
    from: (table: unknown) => {
      const query = {
        where: () => query,
        orderBy: () => query,
        limit: async (n: number) => rowsOf(table).slice(0, n),
        // The per-address failure count (select with count()) resolves to one row.
        then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) =>
          Promise.resolve(
            fields ? [{ failed: attempts.filter((a) => !a.ok).length }] : rowsOf(table),
          ).then(ok, bad),
      };
      return query;
    },
  }),
  insert: (table: unknown) => ({
    values: (row: Record<string, unknown>) => {
      if (table === authSessions) return Promise.resolve(void sessions.push(row));
      const saved = { ...row, id: attempts.length + 1 } as Attempt;
      attempts.push(saved);
      return { returning: async () => [saved] };
    },
  }),
  update: (table: unknown) => ({
    set: (change: Partial<Attempt>) => ({
      where: async () => {
        if (table === loginAttempts) Object.assign(attempts.at(-1)!, change);
      },
    }),
  }),
  delete: () => ({ where: async () => void deleted++ }),
};
vi.mock("./db/client.server", () => ({ dbConfigured: () => true, getDb: () => ({ db }) }));
const { endSession, hashPassword, staffLogin } = await import("./auth.server");

const right = "Rooh-2026!";
const passwordHash = await hashPassword(right);
const login = (id: string, password: string) => staffLogin(id, password, "127.0.0.1", "test");
beforeEach(() => {
  account = {
    employeeId: "EMP-001",
    username: "munaem",
    name: "Munaem",
    role: "teacher",
    passwordHash,
    authVersion: 3,
    loginActive: true,
    status: "active",
  };
  attempts = [];
  sessions = [];
  deleted = 0;
});

describe("staffLogin", () => {
  it("signs in and stores only the hash of the session token", async () => {
    const r = await login(" emp-001 ", right);
    if (r.status !== "ok") throw new Error("expected a login");
    expect(r.employee).toEqual({ employeeId: "EMP-001", name: "Munaem", role: "teacher" });
    expect(r.token).toMatch(/^[a-f0-9]{64}$/);
    expect(sessions).toMatchObject([{ kind: "staff", subjectId: "EMP-001", authVersion: 3 }]);
    expect(JSON.stringify(sessions)).not.toContain(r.token);
    expect(attempts).toMatchObject([{ identifier: "emp-001", ok: true }]);
  });
  it("locks after 5 wrong tries, also for the right password", async () => {
    for (let i = 0; i < 5; i++)
      expect(await login("EMP-001", "wrong")).toMatchObject({
        message: expect.stringMatching(/incorrect/),
      });
    expect(await login("EMP-001", right)).toMatchObject({
      status: "error",
      message: expect.stringMatching(/Too many/),
    });
    expect(sessions).toEqual([]);
  });
  it("counts tries sent at the same moment", async () => {
    const all = await Promise.all(Array.from({ length: 12 }, () => login("EMP-001", "wrong")));
    const tested = all.filter((r) => r.status === "error" && /incorrect/.test(r.message));
    expect(tested).toHaveLength(5);
  });
  it("counts the Employee ID and the username as one person", async () => {
    await login("EMP-001", "wrong");
    await login("munaem", "wrong");
    expect(attempts.map((a) => a.identifier)).toEqual(["emp-001", "emp-001"]);
  });
  it("a successful login clears earlier failures", async () => {
    for (let i = 0; i < 4; i++) await login("EMP-001", "wrong");
    expect((await login("EMP-001", right)).status).toBe("ok");
    await login("EMP-001", "wrong");
    expect((await login("EMP-001", right)).status).toBe("ok");
  });
  it("refuses a turned-off login and a person who left, with the same message", async () => {
    for (const change of [{ loginActive: false }, { status: "resigned" }]) {
      account = { ...account, loginActive: true, status: "active", ...change };
      expect(await login("EMP-001", right)).toEqual({
        status: "error",
        message: "ID or password is incorrect.",
      });
    }
  });
  it("does not count a try for someone without a server login", async () => {
    account = null;
    expect(await login("EMP-999", "x")).toEqual({ status: "no-account" });
    expect(attempts).toEqual([]);
  });
});

describe("endSession", () => {
  it("deletes the session of a real token and ignores anything else", async () => {
    await endSession("not-a-token");
    expect(deleted).toBe(0);
    await endSession("a".repeat(64));
    expect(deleted).toBe(1);
  });
});
