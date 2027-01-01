// Server login RPCs. When the central database has no account for this ID,
// the caller falls back to the browser staff login (until staff are migrated).
import { createServerFn } from "@tanstack/react-start";
import {
  getCookie,
  setCookie,
  deleteCookie,
  getRequestHeader,
  getRequestIP,
} from "@tanstack/react-start/server";
import { z } from "zod";
import { unavailableLogin } from "./staff-login-outcome";

const cookieOpts = () => ({
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  secure: (getRequestHeader("x-forwarded-proto") ?? "").includes("https"),
});

export const serverStaffLogin = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().max(100), password: z.string().max(200) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { dbConfigured } = await import("./db/client.server");
    if (!dbConfigured()) return { status: "no-account" as const };
    const { staffLogin, SESSION_COOKIE, SESSION_DAYS } = await import("./auth.server");
    try {
      const r = await staffLogin(
        data.id,
        data.password,
        getRequestIP({ xForwardedFor: true }) ?? null,
        getRequestHeader("user-agent") ?? null,
      );
      if (r.status !== "ok") return r;
      setCookie(SESSION_COOKIE, r.token, { ...cookieOpts(), maxAge: SESSION_DAYS * 86400 });
      return { status: "ok" as const, employee: r.employee };
    } catch (e) {
      console.error("[auth] login failed", e);
      return unavailableLogin();
    }
  });

/** Tells "signed out" apart from "no database" and "database down", so an outage never signs staff out. */
export const serverMe = createServerFn({ method: "GET" }).handler(async () => {
  const { dbConfigured } = await import("./db/client.server");
  if (!dbConfigured()) return { status: "no-db" as const };
  const { staffFromToken, SESSION_COOKIE } = await import("./auth.server");
  try {
    const employee = await staffFromToken(getCookie(SESSION_COOKIE));
    return employee ? { status: "ok" as const, employee } : { status: "signed-out" as const };
  } catch (e) {
    console.error("[auth] session check failed", e);
    return { status: "error" as const };
  }
});

export const serverLogout = createServerFn({ method: "POST" }).handler(async () => {
  const { dbConfigured } = await import("./db/client.server");
  const { endSession, SESSION_COOKIE } = await import("./auth.server");
  if (dbConfigured()) {
    try {
      await endSession(getCookie(SESSION_COOKIE));
    } catch (e) {
      console.error("[auth] sign-out failed", e);
    }
  }
  deleteCookie(SESSION_COOKIE, { path: "/" });
  return { ok: true };
});
