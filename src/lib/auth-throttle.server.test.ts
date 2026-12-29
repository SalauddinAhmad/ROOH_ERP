import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";

const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const DAY = 86_400_000;
const ADDR = "10.20.30.40";

describe("login throttle and auth record cleanup", () => {
  let auth: typeof import("./auth.server");

  beforeAll(async () => {
    const files = readdirSync(DRIZZLE_DIR)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const file of files) {
      const sql = readFileSync(join(DRIZZLE_DIR, file), "utf8");
      await pg.exec(sql.split("--> statement-breakpoint").join("\n"));
    }
    auth = await import("./auth.server");
    const hash = await auth.hashPassword("Rooh-2026!");
    await pg.query(
      `INSERT INTO employees (employee_id, name, role, password_hash) VALUES ('emp-9', 'Throttle Test', 'accountant', $1)`,
      [hash],
    );
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("refuses a login from an address that has failed 50 times across other accounts", async () => {
    const now = new Date();
    for (let i = 0; i < auth.MAX_IP_FAILS; i++) {
      await pg.query(
        `INSERT INTO login_attempts (identifier, ip, ok, at) VALUES ($1, $2, false, $3)`,
        [`other-${i}`, ADDR, now],
      );
    }
    const blocked = await auth.staffLogin("emp-9", "Rooh-2026!", ADDR, null);
    expect(blocked.status).toBe("error");
    if (blocked.status === "error") expect(blocked.message).toMatch(/Too many attempts/);
  });

  it("still lets the right password through from a different address", async () => {
    const result = await auth.staffLogin("emp-9", "Rooh-2026!", "192.168.1.7", null);
    expect(result.status).toBe("ok");
  });

  it("removes sessions expired long ago and attempts older than 30 days, keeps recent rows", async () => {
    const now = Date.now();
    await pg.query(
      `INSERT INTO auth_sessions (token_hash, kind, subject_id, auth_version, expires_at)
       VALUES ('old-expired', 'staff', 'emp-9', 1, $1), ('recent-live', 'staff', 'emp-9', 1, $2)`,
      [new Date(now - 30 * DAY), new Date(now + DAY)],
    );
    await pg.query(
      `INSERT INTO login_attempts (identifier, ip, ok, at) VALUES ('ancient', null, false, $1), ('fresh', null, false, $2)`,
      [new Date(now - 60 * DAY), new Date(now - DAY)],
    );
    await auth.pruneAuthRecords();
    const sessions = await pg.query<{ token_hash: string }>(`SELECT token_hash FROM auth_sessions`);
    const kept = sessions.rows.map((r) => r.token_hash);
    expect(kept).not.toContain("old-expired");
    expect(kept).toContain("recent-live");
    const attempts = await pg.query<{ identifier: string }>(
      `SELECT identifier FROM login_attempts WHERE identifier IN ('ancient', 'fresh')`,
    );
    expect(attempts.rows.map((r) => r.identifier)).toEqual(["fresh"]);
  });
});
