// Per-IP attempt limit for public guardian endpoints (sign-in and code check). Server only.
// In memory: it resets on restart and is per server process, which is fine for the single school VPS.
// The limit is generous on purpose: many families can share one home or school network IP.
export const IP_WINDOW_MS = 10 * 60_000;
export const IP_MAX_ATTEMPTS = 60;

const hits = new Map<string, { count: number; resetAt: number }>();

/** Counts one attempt for this IP. Returns false when the IP is over the limit for the window. */
export function allowAttempt(ip: string | null, now = Date.now()): boolean {
  const key = ip?.trim() || "unknown";
  const cur = hits.get(key);
  if (!cur || cur.resetAt <= now) {
    hits.set(key, { count: 1, resetAt: now + IP_WINDOW_MS });
    return true;
  }
  cur.count += 1;
  return cur.count <= IP_MAX_ATTEMPTS;
}

/** Test helper. */
export function __resetAttempts(): void {
  hits.clear();
}
