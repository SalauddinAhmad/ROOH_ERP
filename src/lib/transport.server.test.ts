import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import type { RouteFields } from "./transport-rules";

// Transport on an in-memory PostgreSQL with every committed migration applied. All people are made
// up. PGlite runs one connection, so lock contention between two connections is not exercised.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const boss: StaffIdentity = { employeeId: "EMP-101", name: "Boss", role: "super_admin" };
const teacher: StaffIdentity = { employeeId: "EMP-105", name: "Teacher", role: "teacher" };
const staff: StaffIdentity = { employeeId: "EMP-090", name: "Staff", role: "staff" };

let t: typeof import("./transport.server");
let key = 0;
const nextKey = () => `transport-key-${++key}`;
let routeId = "";

const route: RouteFields = {
  name: "Route 1 Uttara",
  description: "Morning run",
  start: "Sector 7",
  end: "School Campus",
  pickup: "07:00",
  drop: "14:30",
  supervisorId: "EMP-105",
  checkpoints: ["Azampur", " Azampur ", "House Building"],
  capacity: 2,
};
const ride = (personId: string, kind: "Student" | "Employee" = "Student") => ({
  routeId,
  kind,
  personId,
  checkpoint: "Azampur",
  idempotencyKey: nextKey(),
});
const count = async (sql: string) => (await pg.query<{ n: number }>(sql)).rows[0]?.n;

describe("transport on the server", () => {
  beforeAll(async () => {
    const dir = join(process.cwd(), "drizzle");
    const files = readdirSync(dir)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const file of files)
      await pg.exec(
        readFileSync(join(dir, file), "utf8").split("--> statement-breakpoint").join("\n"),
      );
    await pg.query(`INSERT INTO employees (employee_id, name, role, login_active) VALUES
      ('EMP-101', 'Boss', 'super_admin', true),
      ('EMP-105', 'Teacher', 'teacher', true),
      ('EMP-090', 'Staff', 'staff', true)`);
    await pg.query(`INSERT INTO students (student_id, name, status) VALUES
      ('RIS-2026-001', 'Student One', 'Active'),
      ('RIS-2026-002', 'Student Two', 'Active'),
      ('RIS-2026-003', 'Student Three', 'Alumni')`);
    t = await import("./transport.server");
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("saves a route once, with clean checkpoints, and refuses the same name", async () => {
    const input = { ...route, idempotencyKey: nextKey() };
    const first = await t.saveRoute(input, boss);
    expect(first).toEqual({ ok: true, id: "RT-10001" });
    expect(await t.saveRoute(input, boss)).toEqual({ ok: true, id: "RT-10001", replayed: true });
    routeId = "RT-10001";
    expect(
      await t.saveRoute({ ...route, name: "route 1 uttara", idempotencyKey: nextKey() }, boss),
    ).toEqual({ ok: false, message: "A route with this name exists" });
    expect((await t.transportData(boss))?.routes[0]?.checkpoints).toEqual([
      "Azampur",
      "House Building",
    ]);
    expect(await t.saveRoute({ ...route, idempotencyKey: nextKey() }, teacher)).toEqual({
      ok: false,
      message: "You do not have access to this section",
    });
  });

  it("never seats more people than the capacity, and one route per person", async () => {
    expect(await t.assignRider(ride("RIS-2026-001"), boss)).toMatchObject({ ok: true });
    expect(await t.assignRider(ride("RIS-2026-001"), boss)).toEqual({
      ok: false,
      message: "Already on a route — remove them first",
    });
    expect(await t.assignRider(ride("RIS-2026-003"), boss)).toEqual({
      ok: false,
      message: "This student is not active",
    });
    expect(await t.assignRider(ride("RIS-2026-099"), boss)).toEqual({
      ok: false,
      message: "No student with this ID",
    });
    expect(await t.assignRider(ride("EMP-105", "Employee"), boss)).toMatchObject({ ok: true });
    // Two seats, two riders.
    expect(await t.assignRider(ride("RIS-2026-002"), boss)).toEqual({
      ok: false,
      message: "This route is full",
    });
    expect(
      await t.saveRoute({ ...route, id: routeId, capacity: 1, idempotencyKey: nextKey() }, boss),
    ).toEqual({
      ok: false,
      message: "2 people are on this route — capacity cannot be less than that",
    });
  });

  it("shows the ride on the student record only to those who may see records", async () => {
    const seen = await t.studentTransport("RIS-2026-001", teacher);
    expect(seen?.ride).toMatchObject({
      route: "Route 1 Uttara",
      checkpoint: "Azampur",
      pickup: "07:00",
      drop: "14:30",
    });
    expect(await t.studentTransport("RIS-2026-001", staff)).toBeNull();
    expect(await t.transportData(teacher)).toBeNull();
  });

  it("ends rides and archives the route without deleting either", async () => {
    expect(await t.archiveRoute({ id: routeId, idempotencyKey: nextKey() }, boss)).toEqual({
      ok: false,
      message: "People are assigned to this route — remove them first",
    });
    for (const m of (await t.transportData(boss))?.riders ?? [])
      expect(await t.endRide({ riderId: m.id, idempotencyKey: nextKey() }, boss)).toMatchObject({
        ok: true,
      });
    expect((await t.studentTransport("RIS-2026-001", boss))?.ride).toBeNull();
    expect(await t.archiveRoute({ id: routeId, idempotencyKey: nextKey() }, boss)).toMatchObject({
      ok: true,
    });
    expect((await t.transportData(boss))?.routes).toEqual([]);
    expect(await count(`SELECT count(*)::int AS n FROM transport_riders`)).toBe(2);
    expect(await count(`SELECT count(*)::int AS n FROM transport_routes`)).toBe(1);
    expect(
      await count(`SELECT count(*)::int AS n FROM audit_log WHERE action='ops.rider_removed'`),
    ).toBe(2);
  });
});
