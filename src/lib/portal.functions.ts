// The guardian portal's read of its own student. The student comes from the verified portal cookie
// only; no Student ID is taken from the browser.
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";

/** "error" and "no-db" never end a session: only "signed-out" does. */
export const guardianPortalFn = createServerFn({ method: "GET" }).handler(async () => {
  const { dbConfigured } = await import("./db/client.server");
  if (!dbConfigured()) return { status: "no-db" as const };
  const { guardianFromToken, GUARDIAN_COOKIE } = await import("./guardian-session.server");
  try {
    const g = await guardianFromToken(getCookie(GUARDIAN_COOKIE));
    if (!g) return { status: "signed-out" as const };
    const { guardianPortal } = await import("./portal.server");
    const data = await guardianPortal(g.studentId);
    return data ? { status: "ok" as const, ...data } : { status: "signed-out" as const };
  } catch (e) {
    console.error("[guardian] portal read failed", e);
    return { status: "error" as const };
  }
});
