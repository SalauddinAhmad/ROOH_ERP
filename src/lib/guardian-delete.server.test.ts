import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import * as schema from "./db/schema";
import {
  students,
  guardianLogins,
  guardianDeleteRequests,
  authSessions,
  auditLog,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Real SQL on an in-memory PostgreSQL with every committed migration applied.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });
vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const admin: StaffIdentity = { employeeId: "EMP-000", name: "Admin", role: "super_admin" };
const staff: StaffIdentity = { employeeId: "EMP-S1", name: "Staff", role: "staff" };

const { setGuardianPassword } = await import("./guardian-login.server");
const {
  requestGuardianDelete,
  latestGuardianDelete,
  listGuardianDeleteRequests,
  decideGuardianDelete,
} = await import("./guardian-delete.server");

beforeAll(async () => {
  const dir = join(process.cwd(), "drizzle");
  for (const file of readdirSync(dir)
    .filter((f) => /^\d{4}_.*\.sql$/.test(f))
    .sort()) {
    await pg.exec(
      readFileSync(join(dir, file), "utf8").split("--> statement-breakpoint").join("\n"),
    );
  }
  await pg.query(
    `INSERT INTO employees (employee_id, name, role) VALUES ('EMP-000','Admin','super_admin'),('EMP-S1','Staff','staff')`,
  );
  for (const id of ["G-101", "G-102", "G-103"]) {
    await testDb.insert(students).values({ studentId: id, name: "Test", status: "Active" });
    expect((await setGuardianPassword(id, "123456", admin)).ok).toBe(true);
  }
}, 60_000);
afterAll(async () => {
  await pg.close();
});

describe("guardian delete requests on the server", () => {
  it("refuses a short reason and keeps one pending request per student", async () => {
    expect(await requestGuardianDelete("G-101", "no")).toEqual({
      ok: false,
      message: "Please write a short reason",
    });
    const first = await requestGuardianDelete("G-101", "Moving abroad");
    expect(first.ok).toBe(true);
    expect(await requestGuardianDelete("G-101", "Moving abroad again")).toEqual({
      ok: false,
      message: "A request is already waiting for the office",
    });
    expect(await latestGuardianDelete("G-101")).toMatchObject({ status: "Pending" });
  });

  it("only the office (module.settings) can list or decide requests", async () => {
    const [req] = await testDb
      .select()
      .from(guardianDeleteRequests)
      .where(eq(guardianDeleteRequests.studentId, "G-101"));
    expect(await listGuardianDeleteRequests(staff)).toBeNull();
    expect(await decideGuardianDelete(req!.id, "Approved", staff)).toMatchObject({ ok: false });
    const [still] = await testDb
      .select()
      .from(guardianLogins)
      .where(eq(guardianLogins.studentId, "G-101"));
    expect(still!.active).toBe(true);
    expect((await listGuardianDeleteRequests(admin))?.length).toBeGreaterThan(0);
  });

  it("approval closes the login, ends its portal sessions and writes an audit row; school records stay", async () => {
    await testDb.insert(authSessions).values({
      tokenHash: "h-101",
      kind: "guardian",
      subjectId: "G-101",
      authVersion: 0,
      expiresAt: new Date(Date.now() + 86_400_000),
    });
    const [req] = await testDb
      .select()
      .from(guardianDeleteRequests)
      .where(eq(guardianDeleteRequests.studentId, "G-101"));
    expect(await decideGuardianDelete(req!.id, "Approved", admin)).toEqual({ ok: true });

    const [login] = await testDb
      .select()
      .from(guardianLogins)
      .where(eq(guardianLogins.studentId, "G-101"));
    expect(login!.active).toBe(false);
    const sessions = await testDb
      .select()
      .from(authSessions)
      .where(eq(authSessions.subjectId, "G-101"));
    expect(sessions).toHaveLength(0);
    const [stu] = await testDb.select().from(students).where(eq(students.studentId, "G-101"));
    expect(stu!.status).toBe("Active");
    const audit = await testDb.select().from(auditLog).where(eq(auditLog.entityId, req!.id));
    expect(audit[0]).toMatchObject({ action: "guardian.delete_approved", actorId: "EMP-000" });
    expect(await decideGuardianDelete(req!.id, "Rejected", admin)).toEqual({
      ok: false,
      message: "This request was already decided",
    });
  });

  it("a declined request leaves the login open and lets the guardian ask again", async () => {
    expect((await requestGuardianDelete("G-102", "Changed school")).ok).toBe(true);
    const [req] = await testDb
      .select()
      .from(guardianDeleteRequests)
      .where(eq(guardianDeleteRequests.studentId, "G-102"));
    expect(await decideGuardianDelete(req!.id, "Rejected", admin)).toEqual({ ok: true });
    const [login] = await testDb
      .select()
      .from(guardianLogins)
      .where(eq(guardianLogins.studentId, "G-102"));
    expect(login!.active).toBe(true);
    expect((await requestGuardianDelete("G-102", "Asking again")).ok).toBe(true);
    expect(await latestGuardianDelete("G-102")).toMatchObject({ status: "Pending" });
  });
});
