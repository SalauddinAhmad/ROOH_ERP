import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// HR and payroll on the server, on an in-memory PostgreSQL with every committed migration applied.
// Each rule here is checked with concrete values. The clock stands at 10 June 2026, 09:30 in Dhaka.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const who = (employeeId: string, role: string): StaffIdentity => ({
  employeeId,
  name: employeeId,
  role,
});
const md = who("EMP-000", "super_admin");
const hrA = who("EMP-002", "hr_admin");
const hrB = who("EMP-003", "hr_admin");
const teacher = who("EMP-014", "teacher");
const other = who("EMP-015", "teacher");

let hr: typeof import("./hr-payroll.server");
let snapshot: typeof import("./hr-reads.server").hrSnapshot;

const key = () => ({ idempotencyKey: crypto.randomUUID() });
const q = async <T>(sql: string) => (await pg.query<T>(sql)).rows;
const idOf = (res: { ok: true; id: string } | { ok: false; message: string }) => {
  if (!res.ok) throw new Error(res.message);
  return res.id;
};
const refused = (message: string | RegExp) => ({
  ok: false,
  message: expect.stringMatching(message),
});

describe("HR and payroll on the server", () => {
  beforeAll(async () => {
    vi.useFakeTimers({ now: new Date("2026-06-10T09:30:00+06:00"), toFake: ["Date"] });
    const files = readdirSync(DRIZZLE_DIR)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const file of files) {
      const sql = readFileSync(join(DRIZZLE_DIR, file), "utf8");
      await pg.exec(sql.split("--> statement-breakpoint").join("\n"));
    }
    const profile = JSON.stringify({
      joined: "2020-01-01",
      workingHours: "08:00-16:00",
      leaveQuota: { Annual: 10, Special: 5, Short: 5, Early: 5 },
    });
    for (const p of [md, hrA, hrB, teacher, other])
      await pg.query(
        `INSERT INTO employees (employee_id, name, role, login_active, profile) VALUES ($1, $1, $2, true, $3)`,
        [p.employeeId, p.role, profile],
      );
    hr = await import("./hr-payroll.server");
    snapshot = (await import("./hr-reads.server")).hrSnapshot;
  }, 60_000);

  afterAll(async () => {
    vi.useRealTimers();
    await pg.close();
  });

  const propose = (by: StaffIdentity, employeeId: string, increment: number, month = "2026-06") =>
    hr.proposeSalaryChange({ employeeId, increment, month, ...key() }, by);
  const decide = (by: StaffIdentity, id: string, decision: "Approve" | "Reject" = "Approve") =>
    hr.decideSalaryChange({ id, decision, ...key() }, by);

  it("keeps one pending salary change per employee, in the code and in the database", async () => {
    const first = idOf(await propose(hrA, "EMP-014", 30000, "2026-07"));
    expect(await propose(hrB, "EMP-014", 1000)).toEqual(refused(/already waiting/));
    await expect(
      pg.query(
        `INSERT INTO salary_changes (id, employee_id, previous, increment, next, month, created_by)
         VALUES ('IC-X', 'EMP-014', 0, 5, 5, '2026-06', 'EMP-002')`,
      ),
    ).rejects.toThrow(/salary_changes_one_pending_uq/);
    expect(await decide(hrA, first)).toEqual(refused(/Another person/));
    expect(await decide(teacher, first)).toEqual(refused(/do not have access/));
    expect((await decide(hrB, first)).ok).toBe(true);
    expect(await decide(md, first, "Reject")).toEqual(refused(/already decided/));
    // It counts from July: the salary in the pay profile is not touched.
    const s = (await snapshot(hrA))!;
    const { grossOf } = await import("./payroll-store");
    const e = s.people!.employees.find((x) => x.id === "EMP-014")!;
    expect([grossOf(e, "2026-06", s), grossOf(e, "2026-07", s)]).toEqual([0, 30000]);
    expect(await q(`SELECT * FROM pay_profiles WHERE employee_id='EMP-014'`)).toEqual([]);
  });

  it("never lets a person decide their own salary", async () => {
    const id = idOf(await propose(hrA, "EMP-003", 40000));
    expect(await decide(hrB, id)).toEqual(refused(/your own salary/));
    expect((await decide(md, id)).ok).toBe(true);
  });

  it("saves pay details without touching the salary, once for one key", async () => {
    const input = {
      employeeId: "EMP-014",
      edit: { lunch: 500, bankName: "Test Bank", accountNo: "123456789" },
      ...key(),
    };
    expect((await hr.saveProfile(input, hrA)).ok).toBe(true);
    expect(await hr.saveProfile(input, hrA)).toMatchObject({ ok: true, replayed: true });
    const [row] = await q<{ gross: string; lunch: string }>(
      `SELECT gross, lunch FROM pay_profiles WHERE employee_id='EMP-014'`,
    );
    expect([Number(row?.gross), Number(row?.lunch)]).toEqual([0, 500]);
    expect(await hr.saveProfile({ ...input, ...key() }, teacher)).toEqual(refused(/access/));
  });

  it("applies the yearly leave quota and lets only the applicant cancel", async () => {
    const ask = (from: string, to: string, by = teacher) =>
      hr.requestLeave({ type: "Annual", from, to, reason: "Family", contact: "", ...key() }, by);
    const dec = (id: string, by: StaffIdentity) =>
      hr.decideLeave({ id, decision: "Approve", ...key() }, by);
    expect(await ask("2026-07-01", "2026-07-11")).toEqual(refused(/Only 10 annual/));
    const first = idOf(await ask("2026-07-01", "2026-07-06"));
    const second = idOf(await ask("2026-08-01", "2026-08-06"));
    expect(await dec(first, teacher)).toEqual(refused(/access/));
    expect((await dec(first, hrA)).ok).toBe(true);
    // 6 of the 10 days are used now.
    expect(await dec(second, hrA)).toEqual(refused(/Only 4 annual/));
    const cancel = (by: StaffIdentity) => hr.cancelLeave({ id: second, ...key() }, by);
    expect(await cancel(other)).toEqual(refused(/not found/));
    expect((await cancel(teacher)).ok).toBe(true);
    expect(await dec(second, hrA)).toEqual(refused(/already decided/));
    const own = idOf(await ask("2026-09-01", "2026-09-01", hrA));
    expect(await dec(own, hrA)).toEqual(refused(/your own leave/));
  });

  it("checks in only yourself, today, at the server's Dhaka time", async () => {
    const check = (action: "in" | "out", by = teacher) =>
      hr.recordCheckin({ action, ...key() }, by);
    expect(await check("out")).toEqual(refused(/Check in first/));
    expect((await check("in")).ok).toBe(true);
    expect(await check("in")).toEqual(refused(/already checked in/));
    expect((await check("out")).ok).toBe(true);
    expect(await check("out")).toEqual(refused(/already checked out/));
    expect(
      await q(
        `SELECT day::text, in_time, out_time FROM staff_checkins WHERE employee_id='EMP-014'`,
      ),
    ).toEqual([{ day: "2026-06-10", in_time: "09:30", out_time: "09:30" }]);
  });

  it("lets HR correct a day and keeps the recorded times", async () => {
    const fix = (day: string, outTime: string, by = hrA) =>
      hr.correctAttendance({ employeeId: "EMP-014", day, inTime: "08:00", outTime, ...key() }, by);
    expect(await fix("2026-06-10", "16:00", teacher)).toEqual(refused(/access/));
    expect(await fix("2026-06-11", "16:00")).toEqual(refused(/future date/));
    expect(await fix("2026-06-10", "07:00")).toEqual(refused(/Out time/));
    expect((await fix("2026-06-10", "16:00")).ok).toBe(true);
    expect(await q(`SELECT in_time, manual_in, corrected_by FROM staff_checkins`)).toEqual([
      { in_time: "09:30", manual_in: "08:00", corrected_by: "EMP-002" },
    ]);
  });

  it("shows each person only what their role allows", async () => {
    const own = (await snapshot(other))!;
    expect(own.people!.employees.map((e) => e.id)).toEqual(["EMP-015"]);
    expect([own.people!.leaves, own.increments, own.profiles]).toEqual([[], [], {}]);
    expect(own.departments.length).toBe(6);
    const all = (await snapshot(hrB))!;
    expect(all.people!.employees).toHaveLength(5);
    expect(all.increments).toHaveLength(2);
  });

  it("keeps one resignation per job, never decided by the employee or the filer", async () => {
    const file = (employeeId: string, by: StaffIdentity, approverId = "EMP-000") =>
      hr.requestResign(
        { employeeId, lastDay: "2026-06-30", reason: "Moving", approverId, ...key() },
        by,
      );
    const dec = (id: string, by: StaffIdentity) =>
      hr.decideResign({ id, decision: "Approve", ...key() }, by);
    expect(await file("EMP-015", teacher)).toEqual(refused(/Only HR/));
    expect(await file("EMP-014", teacher, "EMP-015")).toEqual(refused(/HR or management/));
    const id = idOf(await file("EMP-014", teacher));
    expect(await file("EMP-014", hrA)).toEqual(refused(/already exists/));
    await expect(
      pg.query(
        `INSERT INTO resignations (id, employee_id, last_day, created_on, approver_id)
         VALUES ('RS-X', 'EMP-014', '2026-07-31', '2026-06-10', 'EMP-000')`,
      ),
    ).rejects.toThrow(/resignations_one_pending_uq/);
    expect(await dec(id, teacher)).toEqual(refused(/access/));
    expect((await dec(id, hrA)).ok).toBe(true);
    // Approved: still one per job.
    expect(await file("EMP-014", hrA)).toEqual(refused(/already exists/));
    const mine = idOf(await file("EMP-003", hrB));
    expect(await dec(mine, hrB)).toEqual(refused(/your own resignation/));
    const filed = idOf(await file("EMP-015", hrA));
    expect(await dec(filed, hrA)).toEqual(refused(/Another person/));
  });

  it("saves the settlement once, after every clearance", async () => {
    const [row] = await q<{ id: string }>(
      `SELECT id FROM resignations WHERE employee_id='EMP-014'`,
    );
    const id = row!.id;
    const settle = (by = hrA) =>
      hr.saveSettlement({ id, payable: 1000, deduction: 200, note: "", ...key() }, by);
    expect(await settle()).toEqual(refused(/clearance/));
    const { CLEARANCE_DEPTS } = await import("./payroll-store");
    for (const dept of CLEARANCE_DEPTS)
      expect((await hr.setClearance({ id, dept, ok: true, ...key() }, hrA)).ok).toBe(true);
    expect((await settle()).ok).toBe(true);
    expect(await settle()).toEqual(refused(/already saved/));
    const s = (await snapshot(hrA))!;
    expect(s.resigns.find((r) => r.id === id)!.settlement).toMatchObject({
      payable: 1000,
      deduction: 200,
      settledOn: "2026-06-10",
    });
  });

  it("withdraws a letter without deleting it", async () => {
    const id = idOf(
      await hr.issueLetter(
        {
          employeeId: "EMP-015",
          kind: "Warning",
          day: "2026-06-10",
          startDay: null,
          body: "Text",
          ...key(),
        },
        hrA,
      ),
    );
    expect((await hr.withdrawLetter({ id, ...key() }, hrA)).ok).toBe(true);
    expect(await hr.withdrawLetter({ id, ...key() }, hrA)).toEqual(refused(/not found/));
    expect((await snapshot(hrA))!.letters).toEqual([]);
    expect(await q(`SELECT removed_by FROM staff_letters`)).toEqual([{ removed_by: "EMP-002" }]);
  });

  it("keeps the HR lists without duplicates and without deleting", async () => {
    const add = (name: string) => hr.addListItem({ kind: "titles", name, ...key() }, hrA);
    expect(await add("principal")).toEqual(refused(/Already in the list/));
    expect((await add("  Vice   Principal ")).ok).toBe(true);
    expect(
      (await hr.removeListItem({ kind: "titles", name: "Vice Principal", ...key() }, hrA)).ok,
    ).toBe(true);
    expect((await add("Vice Principal")).ok).toBe(true);
    expect((await snapshot(hrA))!.titles).toContain("Vice Principal");
    const rows = await q(`SELECT 1 FROM hr_list_items WHERE name='Vice Principal'`);
    expect(rows).toHaveLength(2);
  });

  it("an exit interview rating must be 1 to 5", async () => {
    const res = await hr.recordExitInterview(
      {
        employeeId: "EMP-014",
        day: "2026-06-10",
        reasons: ["Other"],
        strongest: "",
        improve: "",
        supervisor: "Helpful",
        rating: 6,
        ...key(),
      },
      hrA,
    );
    expect(res).toEqual(refused(/Rating is 1 to 5/));
  });
});
