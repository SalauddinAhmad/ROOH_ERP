// Server functions for guardian logins. The office functions need module.settings (checked by requireStaff).
// guardianSignInFn is public on purpose: it is the sign-in itself, and it returns only yes or a generic no.
import { createServerFn } from "@tanstack/react-start";
import {
  deleteCookie,
  getCookie,
  getRequestHeader,
  getRequestIP,
  setCookie,
} from "@tanstack/react-start/server";
import { z } from "zod";
import { requireStaff } from "./require-staff";

// Cookie for the guardian portal. Not the staff cookie: the two logins never share a token.
const guardianCookieOpts = (days: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: (getRequestHeader("x-forwarded-proto") ?? "").includes("https"),
  maxAge: days * 86400,
});

const sid = z.string().min(1).max(40);

export const setGuardianPasswordFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.settings")])
  .inputValidator((d: unknown) =>
    z.object({ studentId: sid, password: z.string().min(1).max(64) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setGuardianPassword } = await import("./guardian-login.server");
    return setGuardianPassword(data.studentId, data.password, context.staff);
  });

export const setGuardianActiveFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.settings")])
  .inputValidator((d: unknown) => z.object({ studentId: sid, active: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { setGuardianActive } = await import("./guardian-login.server");
    return setGuardianActive(data.studentId, data.active, context.staff);
  });

export const listGuardianLoginsFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.settings")])
  .handler(async ({ context }) => {
    const { listGuardianLogins } = await import("./guardian-login.server");
    return { rows: (await listGuardianLogins(context.staff)) ?? [] };
  });

export const guardianSignInFn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ studentId: sid, password: z.string().min(1).max(200) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { guardianSignIn } = await import("./guardian-login.server");
    const r = await guardianSignIn(data.studentId, data.password);
    if (!r.ok) return r;
    const { issueGuardianSession, GUARDIAN_COOKIE, GUARDIAN_SESSION_DAYS } =
      await import("./guardian-session.server");
    const token = await issueGuardianSession(
      r.studentId,
      getRequestIP({ xForwardedFor: true }) ?? null,
      getRequestHeader("user-agent") ?? null,
    );
    setCookie(GUARDIAN_COOKIE, token, guardianCookieOpts(GUARDIAN_SESSION_DAYS));
    return r;
  });

/** The portal asks who is signed in. "error" and "no-db" never end a session: only "signed-out" does. */
export const guardianMeFn = createServerFn({ method: "GET" }).handler(async () => {
  const { dbConfigured } = await import("./db/client.server");
  if (!dbConfigured()) return { status: "no-db" as const };
  const { guardianFromToken, GUARDIAN_COOKIE } = await import("./guardian-session.server");
  try {
    const g = await guardianFromToken(getCookie(GUARDIAN_COOKIE));
    return g
      ? { status: "ok" as const, studentId: g.studentId }
      : { status: "signed-out" as const };
  } catch (e) {
    console.error("[guardian] session check failed", e);
    return { status: "error" as const };
  }
});

export const guardianSignOutFn = createServerFn({ method: "POST" }).handler(async () => {
  const { dbConfigured } = await import("./db/client.server");
  const { endGuardianSession, GUARDIAN_COOKIE } = await import("./guardian-session.server");
  if (dbConfigured()) {
    try {
      await endGuardianSession(getCookie(GUARDIAN_COOKIE));
    } catch (e) {
      console.error("[guardian] sign-out failed", e);
    }
  }
  deleteCookie(GUARDIAN_COOKIE, { path: "/" });
  return { ok: true as const };
});
