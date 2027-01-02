import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import * as schema from "./db/schema";
import { students, guardianLogins, auditLog } from "./db/schema";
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

const { setGuardianPassword, setGuardianActive, listGuardianLogins, guardianSignIn } =
  await import("./guardian-login.server");

const ok = (r: { ok: boolean }) => expect(r.ok).toBe(true);
const bad = (r: { ok: boolean; message?: string }, msg: string | RegExp) => {
  expect(r.ok).toBe(false);
  expect(r.message).toMatch(msg);
};

describe("guardian logins on the server", () => {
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
    for (const id of ["G-001", "G-002", "G-003", "G-004", "G-005"]) {
      await testDb.insert(students).values({ studentId: id, name: "Test", status: "Active" });
    }
  });
  afterAll(async () => {
    await pg.close();
  });

  it("stores only a PBKDF2 hash and signs in with the right password", async () => {
    ok(await setGuardianPassword("g-001", "123456", admin));
    const [row] = await testDb
      .select()
      .from(guardianLogins)
      .where(eq(guardianLogins.studentId, "G-001"));
    expect(row?.passwordHash?.startsWith("pbkdf2:")).toBe(true);
    expect(row?.passwordHash).not.toContain("123456");
    expect(await guardianSignIn("G-001", "123456")).toEqual({
      ok: true,
      studentId: "G-001",
      phoneVerified: false,
    });
    bad(await guardianSignIn("G-001", "wrong-one"), "Student ID or password is incorrect.");
  });

  it("refuses short, too long, all-same-digit passwords and a non-staff caller", async () => {
    bad(await setGuardianPassword("G-001", "12", admin), /at least 6/);
    bad(await setGuardianPassword("G-001", "x".repeat(65), admin), /too long/);
    bad(await setGuardianPassword("G-001", "111111", admin), /less obvious/);
    bad(await setGuardianPassword("G-001", "123456", staff), /do not have permission/);
    bad(await setGuardianPassword("G-NONE", "123456", admin), /not found/);
  });

  it("locks after five wrong tries, even when the right password follows", async () => {
    ok(await setGuardianPassword("G-002", "garden42", admin));
    for (let i = 0; i < 5; i++) await guardianSignIn("G-002", "bad-pass");
    bad(await guardianSignIn("G-002", "garden42"), "Too many wrong tries. Please wait 5 minutes.");
  });

  it("a new office password clears the lockout", async () => {
    ok(await setGuardianPassword("G-002", "garden43", admin));
    ok(await guardianSignIn("G-002", "garden43"));
  });

  it("a closed login cannot sign in until the office reopens it", async () => {
    ok(await setGuardianPassword("G-003", "rose2026", admin));
    ok(await setGuardianActive("G-003", false, admin));
    bad(await guardianSignIn("G-003", "rose2026"), /app account is closed/);
    ok(await setGuardianActive("G-003", true, admin));
    ok(await guardianSignIn("G-003", "rose2026"));
    const audit = await testDb.select().from(auditLog).where(eq(auditLog.entityId, "G-003"));
    expect(audit.map((a) => a.action)).toEqual(
      expect.arrayContaining(["guardian.password_set", "guardian.closed", "guardian.opened"]),
    );
  });

  it("a student who is no longer Active cannot sign in even with the right password", async () => {
    ok(await setGuardianPassword("G-004", "tulip123", admin));
    await testDb.update(students).set({ status: "Alumni" }).where(eq(students.studentId, "G-004"));
    bad(await guardianSignIn("G-004", "tulip123"), /no longer active/);
  });

  it("sends no password data to the office list, and staff without settings get nothing", async () => {
    const rows = await listGuardianLogins(admin);
    expect(rows).not.toBeNull();
    const row = rows?.find((r) => r.studentId === "G-001");
    expect(row).toEqual({
      studentId: "G-001",
      active: true,
      phoneVerified: false,
      updatedAt: expect.any(String),
    });
    expect(JSON.stringify(rows)).not.toContain("pbkdf2");
    expect(await listGuardianLogins(staff)).toBeNull();
    bad(await setGuardianActive("G-001", false, staff), /do not have permission/);
  });
});
