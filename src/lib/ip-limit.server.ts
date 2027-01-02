// Per-IP attempt limit for public guardian endpoints (sign-in and code check). Server only.
// Kept in the ip_attempts table, so the count is shared by every server process and survives restarts.
// The limit is generous on purpose: many families can share one home or school network IP.
import { lt, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { ipAttempts } from "./db/schema";

export const IP_WINDOW_MS = 10 * 60_000;
export const IP_MAX_ATTEMPTS = 60;

/** Expired rows older than this are removed, now and then. They are only counters, not school data. */
const PRUNE_AFTER_MS = 24 * 60 * 60_000;

/**
 * Counts one attempt for this IP. Returns false when the IP is over the limit for the window.
 * One atomic upsert: a new window starts when the old one has passed, so concurrent requests cannot both slip past the limit.
 */
export async function allowAttempt(ip: string | null, now = Date.now()): Promise<boolean> {
  const { db } = getDb();
  const key = ip?.trim() || "unknown";
  const at = new Date(now);
  const reset = new Date(now + IP_WINDOW_MS);
  // A Date inside a raw sql template reaches the driver unconverted and postgres.js rejects it,
  // so both are bound through the column, which encodes them.
  const atParam = sql.param(at, ipAttempts.resetAt);
  const resetParam = sql.param(reset, ipAttempts.resetAt);
  const [row] = await db
    .insert(ipAttempts)
    .values({ ip: key, count: 1, resetAt: reset })
    .onConflictDoUpdate({
      target: ipAttempts.ip,
      set: {
        count: sql`CASE WHEN ${ipAttempts.resetAt} <= ${atParam} THEN 1 ELSE ${ipAttempts.count} + 1 END`,
        resetAt: sql`CASE WHEN ${ipAttempts.resetAt} <= ${atParam} THEN ${resetParam} ELSE ${ipAttempts.resetAt} END`,
      },
    })
    .returning({ count: ipAttempts.count });
  if (Math.random() < 0.01)
    await db.delete(ipAttempts).where(lt(ipAttempts.resetAt, new Date(now - PRUNE_AFTER_MS)));
  return Number(row?.count ?? 0) <= IP_MAX_ATTEMPTS;
}
