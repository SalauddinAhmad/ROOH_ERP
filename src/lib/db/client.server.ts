// Server-only PostgreSQL connection. Never import from client code.
import postgres from "postgres";
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";

let cached: { db: PostgresJsDatabase<typeof schema>; sql: postgres.Sql } | null = null;

export function dbConfigured(): boolean {
  return Boolean(process.env["DATABASE_URL"]);
}

export function getDb() {
  if (cached) return cached;
  const url = process.env["DATABASE_URL"];
  if (!url) throw new Error("DATABASE_URL is not set");
  const sql = postgres(url, { max: 10, idle_timeout: 30, connect_timeout: 5, prepare: true });
  cached = { db: drizzle(sql, { schema }), sql };
  return cached;
}

export async function pingDb(): Promise<{ ok: boolean; ms?: number }> {
  if (!dbConfigured()) return { ok: false };
  const t = Date.now();
  try {
    await getDb().sql`select 1`;
    return { ok: true, ms: Date.now() - t };
  } catch (e) {
    console.error("[db] ping failed", e);
    return { ok: false };
  }
}
