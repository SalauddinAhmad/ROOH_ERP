import { beforeEach, describe, expect, it, vi } from "vitest";

// Stand-in for the one joined session+employee row the query would return.
type Row = {
  employeeId: string;
  name: string;
  role: string;
  v: number;
  sv: number;
  active: boolean;
  status: string;
};
let rows: Row[] = [];
const chain = {
  from: () => chain,
  innerJoin: () => chain,
  where: () => chain,
  limit: async () => rows,
};
const select = vi.fn(() => chain);
vi.mock("./db/client.server", () => ({
  dbConfigured: () => true,
  getDb: () => ({ db: { select } }),
}));
const { checkStaff } = await import("./auth.server");
const { serverPermsOf } = await import("./hr-store");

const token = "a".repeat(64);
const row = (p: Partial<Row> = {}): Row => ({
  employeeId: "EMP-001",
  name: "T",
  role: "teacher",
  v: 1,
  sv: 1,
  active: true,
  status: "active",
  ...p,
});
beforeEach(() => {
  rows = [];
  select.mockClear();
});

describe("requireStaff rule", () => {
  it("rejects a missing or malformed token without asking the database", async () => {
    for (const t of [undefined, "", "x", "A".repeat(64), "a".repeat(63)])
      expect(await checkStaff(t)).toMatchObject({ ok: false, status: 401 });
    expect(select).not.toHaveBeenCalled();
  });
  it("rejects an unknown or expired session", async () => {
    expect(await checkStaff(token)).toMatchObject({ ok: false, status: 401 });
  });
  it("accepts a valid session and returns who it is", async () => {
    rows = [row()];
    expect(await checkStaff(token)).toEqual({
      ok: true,
      staff: { employeeId: "EMP-001", name: "T", role: "teacher" },
    });
    expect(await checkStaff(token, "marks.enter")).toMatchObject({ ok: true });
  });
  it("rejects the wrong role", async () => {
    rows = [row()];
    expect(await checkStaff(token, "staff.manage")).toMatchObject({ ok: false, status: 403 });
    rows = [row({ role: "hr_admin" })];
    expect(await checkStaff(token, "staff.manage")).toMatchObject({ ok: true });
    expect(await checkStaff(token, "fees.collect")).toMatchObject({ ok: false, status: 403 });
  });
  it("ends the session when the password was reset, the login turned off or the person left", async () => {
    for (const p of [{ v: 2 }, { active: false }, { status: "resigned" }]) {
      rows = [row(p)];
      expect(await checkStaff(token)).toMatchObject({ ok: false, status: 401 });
    }
  });
  it("gives an unknown role no permission", () => {
    expect(serverPermsOf("super_admin")).toContain("roles.manage");
    for (const r of ["", "Teacher", "owner", "constructor", "__proto__"])
      expect(serverPermsOf(r)).toEqual([]);
  });
});
