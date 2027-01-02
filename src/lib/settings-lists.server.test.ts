import { describe, it, expect, beforeAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Settings lists, branches and buildings on a fresh in-memory PostgreSQL with every committed
// migration applied, and nothing added by hand except the staff who sign in.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const chairman: StaffIdentity = { employeeId: "EMP-104", name: "Chairman", role: "super_admin" };
const teacher: StaffIdentity = { employeeId: "EMP-101", name: "Teacher", role: "teacher" };

let st: typeof import("./settings.server");
let desk: typeof import("./student-desk.server");
let n = 0;
const key = () => `LIST-KEY-${String(++n).padStart(6, "0")}`;
const count = async (sql: string) => Number((await pg.query<{ n: number }>(sql)).rows[0]?.n);
const idOf = (r: { ok: boolean; id?: string }) => r.id ?? "";
const message = (r: object) => (r as { message?: string }).message ?? "";

const session = (start: string, end: string, extra: { id?: string; active?: boolean } = {}) =>
  st.saveSession(
    { startsOn: start, endsOn: end, active: false, idempotencyKey: key(), ...extra },
    chairman,
  );
const sale = (formNo: string, branchId: string) =>
  desk.addSoldForm(
    {
      formNo,
      branchId,
      soldDate: "2026-11-10",
      price: 500,
      paymentMode: "Cash",
      record: { formNo, buildingId: "BL-1" },
    },
    chairman,
  );

describe("settings lists and branches", () => {
  beforeAll(async () => {
    const files = readdirSync(DRIZZLE_DIR)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const f of files) {
      const sql = readFileSync(join(DRIZZLE_DIR, f), "utf8");
      await pg.exec(sql.split("--> statement-breakpoint").join("\n"));
    }
    await pg.query(`INSERT INTO employees (employee_id, name, username, role, login_active) VALUES
      ('EMP-101', 'Teacher', NULL, 'teacher', true),
      ('EMP-104', 'Chairman', NULL, 'super_admin', true)`);
    st = await import("./settings.server");
    desk = await import("./student-desk.server");
  });

  it("a fresh database has BR-1 with BL-1 and saves a sold form to it", async () => {
    expect(await st.loadBranches()).toEqual([
      {
        id: "BR-1",
        name: "Main Campus",
        address: "House 35, Road 05, Sector 13, Uttara, Dhaka",
        archived: false,
        buildings: [{ id: "BL-1", name: "Main Building", archived: false }],
      },
    ]);
    expect(await sale("F-2026-001", "BR-1")).toEqual({ ok: true, id: "F-2026-001" });
    expect(message(await sale("F-2026-002", "BR-404"))).toMatch(/not on the school server/);
    expect(await count(`SELECT count(*)::int AS n FROM sold_forms`)).toBe(1);
  });

  it("only module.settings changes branches; the last branch and one with students stay", async () => {
    const refused = await st.saveBranch(
      { name: "Uttara 2", address: "", idempotencyKey: key() },
      teacher,
    );
    expect(refused.ok).toBe(false);
    expect((await st.archiveBranch({ id: "BR-1", idempotencyKey: key() }, chairman)).ok).toBe(
      false,
    );

    const second = await st.saveBranch(
      { name: "  Second   Campus ", address: "Uttara", idempotencyKey: key() },
      chairman,
    );
    const branchId = idOf(second);
    const again = await st.saveBranch(
      { name: "second campus", address: "", idempotencyKey: key() },
      chairman,
    );
    expect(message(again)).toMatch(/already exists/);

    await pg.query(
      `INSERT INTO students (student_id, name, status, profile)
       VALUES ('RIS-2026-001', 'Test Child', 'Active', '{"branchId":"${branchId}"}')`,
    );
    const held = await st.archiveBranch({ id: branchId, idempotencyKey: key() }, chairman);
    expect(message(held)).toMatch(/1 student\(s\)/);
    await pg.query(`UPDATE students SET profile = '{}' WHERE student_id = 'RIS-2026-001'`);
    expect((await st.archiveBranch({ id: branchId, idempotencyKey: key() }, chairman)).ok).toBe(
      true,
    );
    // Archived, not deleted; no form can be sold for it.
    expect((await st.loadBranches()).find((b) => b.id === branchId)?.archived).toBe(true);
    expect((await sale("F-2026-003", branchId)).ok).toBe(false);
  });

  it("buildings are added once per name and archived, and the name can be used again", async () => {
    const add = () =>
      st.addBuilding({ branchId: "BR-1", name: "Annex", idempotencyKey: key() }, chairman);
    const first = await add();
    expect(first.ok).toBe(true);
    expect((await add()).ok).toBe(false);
    const remove = () => st.archiveBuilding({ id: idOf(first), idempotencyKey: key() }, chairman);
    expect((await remove()).ok).toBe(true);
    expect((await remove()).ok).toBe(false);
    expect((await add()).ok).toBe(true);
    expect(await count(`SELECT count(*)::int AS n FROM branch_buildings WHERE name='Annex'`)).toBe(
      2,
    );
  });

  it("sessions: removed ones leave the overlap check and come back when added again", async () => {
    const a = await session("2026-01-01", "2026-12-31", { active: true });
    const b = await session("2027-01-01", "2027-12-31");
    expect(message(await session("2027-06-01", "2028-05-31"))).toMatch(/overlap/);
    const removeActive = await st.archiveSetting(
      { list: "session", id: idOf(a), idempotencyKey: key() },
      chairman,
    );
    expect(message(removeActive)).toMatch(/active/);
    const input = { list: "session" as const, id: idOf(b), idempotencyKey: key() };
    expect((await st.archiveSetting(input, chairman)).ok).toBe(true);
    // The same key again returns the first answer and changes nothing.
    expect(await st.archiveSetting(input, chairman)).toMatchObject({ ok: true, replayed: true });
    expect((await st.loadSettings(chairman))?.sessions.map((s) => s.name)).toEqual(["2026-2027"]);
    const restored = await session("2027-01-01", "2027-12-31");
    expect(idOf(restored)).toBe(idOf(b));
    expect(await count(`SELECT count(*)::int AS n FROM st_sessions`)).toBe(2);
    expect(await st.loadSettings(teacher)).toBeNull();
  });

  it("changing a session's dates carries its prefixes and periods to the new name", async () => {
    const made = await session("2030-01-01", "2030-12-31");
    await st.savePrefix(
      { type: "Student", prefix: "RIS-", sessionName: "2030-2031", idempotencyKey: key() },
      chairman,
    );
    const moved = await session("2031-01-01", "2031-12-31", { id: idOf(made) });
    expect(moved.ok).toBe(true);
    expect((await st.loadSettings(chairman))?.prefixes.map((p) => p.session)).toEqual([
      "2031-2032",
    ]);
  });

  it("a period or prefix that does not exist is refused without an audit line", async () => {
    const audits = () => count(`SELECT count(*)::int AS n FROM audit_log`);
    const before = await audits();
    const period = await st.savePeriod(
      {
        id: "PER-missing",
        name: "Morning",
        startTime: "07:30",
        endTime: "14:30",
        sessionName: "2026-2027",
        idempotencyKey: key(),
      },
      chairman,
    );
    expect(message(period)).toBe("Period not found");
    const prefix = await st.savePrefix(
      {
        id: "PFX-missing",
        type: "Student",
        prefix: "RIS-",
        sessionName: "2026-2027",
        idempotencyKey: key(),
      },
      chairman,
    );
    expect(message(prefix)).toBe("Prefix not found");
    expect(await audits()).toBe(before);
  });

  it("schools, prefixes and periods are archived and their names are free again", async () => {
    const school = (name: string) =>
      st.saveSchool(
        {
          name,
          type: "Primary School",
          phone: "",
          email: "",
          address: "",
          active: true,
          idempotencyKey: key(),
        },
        chairman,
      );
    const one = await school("Wing One");
    const archive = (list: "school" | "prefix" | "period", id: string) =>
      st.archiveSetting({ list, id, idempotencyKey: key() }, chairman);
    expect(message(await archive("school", idOf(one)))).toMatch(/At least one/);
    await school("Wing Two");
    expect((await archive("school", idOf(one))).ok).toBe(true);
    expect((await school("wing one")).ok).toBe(true);

    const prefix = () =>
      st.savePrefix(
        { type: "Employee", prefix: "EMP-", sessionName: "2026-2027", idempotencyKey: key() },
        chairman,
      );
    const p = await prefix();
    expect((await archive("prefix", idOf(p))).ok).toBe(true);
    expect(idOf(await prefix())).not.toBe(idOf(p));

    const period = () =>
      st.savePeriod(
        {
          name: "Morning shift",
          startTime: "07:30",
          endTime: "14:30",
          sessionName: "2026-2027",
          idempotencyKey: key(),
        },
        chairman,
      );
    const q = await period();
    expect((await archive("period", idOf(q))).ok).toBe(true);
    expect((await period()).ok).toBe(true);
    expect(
      await count(`SELECT count(*)::int AS n FROM st_att_periods WHERE name='Morning shift'`),
    ).toBe(2);
  });
});
