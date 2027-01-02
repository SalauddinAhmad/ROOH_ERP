import { beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import * as schema from "./db/schema";
import { ipAttempts } from "./db/schema";

// Real SQL on an in-memory PostgreSQL with every committed migration applied.
const pg = new PGlite();
// What the code hands to the driver. PGlite accepts a Date here; postgres.js, used live, does not.
const bound: unknown[] = [];
const testDb = drizzle(pg, { schema, logger: { logQuery: (_q, params) => bound.push(...params) } });
vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const { IP_MAX_ATTEMPTS, IP_WINDOW_MS, allowAttempt } = await import("./ip-limit.server");

beforeAll(async () => {
  const dir = join(process.cwd(), "drizzle");
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    const sql = readFileSync(join(dir, file), "utf8");
    for (const stmt of sql.split("--> statement-breakpoint")) {
      if (stmt.trim()) await pg.exec(stmt);
    }
  }
}, 60_000);

describe("per-IP attempt limit", () => {
  it("never hands the driver a Date object, including when it prunes", async () => {
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    bound.length = 0;
    await allowAttempt("10.9.0.1", 500_000);
    random.mockRestore();
    expect(bound.length).toBeGreaterThan(3);
    expect(bound.filter((p) => p instanceof Date)).toEqual([]);
  });

  it("allows up to the limit, then refuses until the window passes", async () => {
    const t = 1_000_000;
    const ip = "10.1.0.1";
    for (let i = 0; i < IP_MAX_ATTEMPTS; i++) expect(await allowAttempt(ip, t)).toBe(true);
    expect(await allowAttempt(ip, t)).toBe(false);
    expect(await allowAttempt(ip, t + IP_WINDOW_MS - 1)).toBe(false);
    expect(await allowAttempt(ip, t + IP_WINDOW_MS)).toBe(true);
  });

  it("counts each IP separately, and a missing IP shares one bucket", async () => {
    const t = 2_000_000;
    for (let i = 0; i < IP_MAX_ATTEMPTS; i++) await allowAttempt("10.2.0.1", t);
    expect(await allowAttempt("10.2.0.1", t)).toBe(false);
    expect(await allowAttempt("10.2.0.2", t)).toBe(true);
    expect(await allowAttempt(null, t)).toBe(true);
    expect(await allowAttempt("  ", t)).toBe(true);
  });

  it("holds the limit when many attempts arrive at the same moment", async () => {
    const t = 3_000_000;
    const results = await Promise.all(
      Array.from({ length: IP_MAX_ATTEMPTS + 10 }, () => allowAttempt("10.3.0.1", t)),
    );
    expect(results.filter(Boolean)).toHaveLength(IP_MAX_ATTEMPTS);
  });

  it("keeps the count in the database, so a fresh process sees it", async () => {
    const t = 4_000_000;
    for (let i = 0; i < IP_MAX_ATTEMPTS; i++) await allowAttempt("10.4.0.1", t);
    const [row] = await testDb.select().from(ipAttempts).where(eq(ipAttempts.ip, "10.4.0.1"));
    expect(row?.count).toBe(IP_MAX_ATTEMPTS);
    expect(await allowAttempt("10.4.0.1", t)).toBe(false);
  });
});
