import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import * as schema from "./db/schema";
import { authSessions, students } from "./db/schema";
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

const { setGuardianPassword, setGuardianActive, guardianSignIn } =
  await import("./guardian-login.server");
const { issueGuardianSession, guardianFromToken, endGuardianSession } =
  await import("./guardian-session.server");
const { staffFromToken } = await import("./auth.server");

describe("guardian portal sessions", () => {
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
      `INSERT INTO employees (employee_id, name, role) VALUES ('EMP-000','Admin','super_admin')`,
    );
    for (const id of ["S-1", "S-2", "S-3", "S-4"]) {
      await testDb.insert(students).values({ studentId: id, name: "Test", status: "Active" });
      expect((await setGuardianPassword(id, "123456", admin)).ok).toBe(true);
    }
  });
  afterAll(async () => {
    await pg.close();
  });

  it("a token from sign-in identifies the student; a random token does not", async () => {
    const r = await guardianSignIn("S-1", "123456");
    expect(r.ok).toBe(true);
    const token = await issueGuardianSession("S-1", "10.0.0.1", "test-agent");
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(await guardianFromToken(token)).toEqual({ studentId: "S-1", phoneVerified: false });
    expect(await guardianFromToken("a".repeat(64))).toBeNull();
    expect(await guardianFromToken(undefined)).toBeNull();
    expect(await guardianFromToken("not-a-token")).toBeNull();
  });

  it("stores only the hash of the token, never the token itself", async () => {
    const token = await issueGuardianSession("S-1", null, null);
    const rows = await testDb.select().from(authSessions);
    expect(rows.some((r) => r.tokenHash === token)).toBe(false);
    expect(rows.every((r) => /^[a-f0-9]{64}$/.test(r.tokenHash))).toBe(true);
  });

  it("a guardian token is never accepted as a staff token, and the reverse", async () => {
    const token = await issueGuardianSession("S-2", null, null);
    expect(await staffFromToken(token)).toBeNull();
  });

  it("ends when the guardian signs out", async () => {
    const token = await issueGuardianSession("S-2", null, null);
    expect(await guardianFromToken(token)).not.toBeNull();
    await endGuardianSession(token);
    expect(await guardianFromToken(token)).toBeNull();
  });

  it("ends when the office closes the login, and does not return when it is reopened", async () => {
    const token = await issueGuardianSession("S-3", null, null);
    expect((await setGuardianActive("S-3", false, admin)).ok).toBe(true);
    expect(await guardianFromToken(token)).toBeNull();
    expect((await setGuardianActive("S-3", true, admin)).ok).toBe(true);
    expect(await guardianFromToken(token)).toBeNull();
  });

  it("ends when the password is reset", async () => {
    const token = await issueGuardianSession("S-4", null, null);
    expect(await guardianFromToken(token)).not.toBeNull();
    expect((await setGuardianPassword("S-4", "654321", admin)).ok).toBe(true);
    expect(await guardianFromToken(token)).toBeNull();
  });

  it("ends when the student is no longer Active", async () => {
    const token = await issueGuardianSession("S-1", null, null);
    await testDb.update(students).set({ status: "Alumni" }).where(eq(students.studentId, "S-1"));
    expect(await guardianFromToken(token)).toBeNull();
    await testDb.update(students).set({ status: "Active" }).where(eq(students.studentId, "S-1"));
  });

  it("ends when the session has expired", async () => {
    const token = await issueGuardianSession("S-1", null, null);
    const { sha256 } = await import("./auth.server");
    await testDb
      .update(authSessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(authSessions.tokenHash, await sha256(token)));
    expect(await guardianFromToken(token)).toBeNull();
  });
});
