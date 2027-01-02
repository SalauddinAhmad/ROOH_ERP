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

/** These two calls are public: a server fault is logged here and never described to the caller. */
function signInFailed(e: unknown) {
  console.error("[guardian] sign-in failed", e);
  return {
    ok: false as const,
    message: "Sign in is not working right now. Please try again later.",
  };
}

export const guardianSignInFn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ studentId: sid, password: z.string().min(1).max(200) }).parse(d),
  )
  .handler(async ({ data }) => {
    try {
      const { allowAttempt } = await import("./ip-limit.server");
      if (!(await allowAttempt(getRequestIP({ xForwardedFor: true }) ?? null)))
        return {
          ok: false as const,
          message: "Too many attempts from this network. Please wait a few minutes.",
        };
      const { guardianSignIn } = await import("./guardian-login.server");
      const r = await guardianSignIn(data.studentId, data.password);
      if (!r.ok) return r;
      // A phone that is not yet verified gets a code first. No portal session is issued until the code is right.
      if (!r.phoneVerified) {
        const { startGuardianOtp } = await import("./sms-otp.server");
        const otp = await startGuardianOtp(r.studentId);
        if (otp.kind === "failed") return { ok: false as const, message: otp.message };
        if (otp.kind === "sent")
          return {
            ok: true as const,
            studentId: r.studentId,
            phoneVerified: false,
            needCode: true as const,
            phone: otp.maskedPhone,
          };
      }
      await issueGuardianCookie(r.studentId);
      return {
        ok: true as const,
        studentId: r.studentId,
        phoneVerified: r.phoneVerified,
        needCode: false as const,
        phone: "",
      };
    } catch (e) {
      return signInFailed(e);
    }
  });

/** The second step: the guardian types the code. Public, like sign-in; a wrong code counts against the code. */
export const guardianVerifyCodeFn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ studentId: sid, code: z.string().max(12) }).parse(d))
  .handler(async ({ data }) => {
    try {
      const { allowAttempt } = await import("./ip-limit.server");
      if (!(await allowAttempt(getRequestIP({ xForwardedFor: true }) ?? null)))
        return {
          ok: false as const,
          message: "Too many attempts from this network. Please wait a few minutes.",
        };
      const { verifyGuardianOtp } = await import("./sms-otp.server");
      const r = await verifyGuardianOtp(data.studentId, data.code);
      if (!r.ok) return r;
      await issueGuardianCookie(data.studentId);
      return { ok: true as const };
    } catch (e) {
      return signInFailed(e);
    }
  });

async function issueGuardianCookie(studentId: string): Promise<void> {
  const { issueGuardianSession, GUARDIAN_COOKIE, GUARDIAN_SESSION_DAYS } =
    await import("./guardian-session.server");
  const token = await issueGuardianSession(
    studentId,
    getRequestIP({ xForwardedFor: true }) ?? null,
    getRequestHeader("user-agent") ?? null,
  );
  setCookie(GUARDIAN_COOKIE, token, guardianCookieOpts(GUARDIAN_SESSION_DAYS));
}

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

/** The guardian asks the office to close the app login. Only the signed-in guardian's own student is used. */
/** Guardian portal: class coursework for the signed-in student, with only that student's marks. */
export const guardianCourseworkFn = createServerFn({ method: "GET" }).handler(async () => {
  const { dbConfigured } = await import("./db/client.server");
  if (!dbConfigured()) return null;
  const { guardianFromToken, GUARDIAN_COOKIE } = await import("./guardian-session.server");
  const g = await guardianFromToken(getCookie(GUARDIAN_COOKIE));
  if (!g) return null;
  const { listCourseworkForStudent } = await import("./academic-tasks.server");
  return listCourseworkForStudent(g.studentId);
});

export const requestGuardianDeleteFn = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ reason: z.string().max(500) }).parse(d))
  .handler(async ({ data }) => {
    const { dbConfigured } = await import("./db/client.server");
    if (!dbConfigured())
      return { ok: false as const, message: "The school server is not available" };
    const { guardianFromToken, GUARDIAN_COOKIE } = await import("./guardian-session.server");
    const g = await guardianFromToken(getCookie(GUARDIAN_COOKIE));
    if (!g) return { ok: false as const, message: "Please sign in again" };
    const { requestGuardianDelete } = await import("./guardian-delete.server");
    return requestGuardianDelete(g.studentId, data.reason);
  });

/** The guardian's latest request, so the portal can show whether it is still waiting. */
export const guardianDeleteStatusFn = createServerFn({ method: "GET" }).handler(async () => {
  const { dbConfigured } = await import("./db/client.server");
  if (!dbConfigured()) return { status: "no-db" as const };
  const { guardianFromToken, GUARDIAN_COOKIE } = await import("./guardian-session.server");
  const g = await guardianFromToken(getCookie(GUARDIAN_COOKIE));
  if (!g) return { status: "signed-out" as const };
  const { latestGuardianDelete } = await import("./guardian-delete.server");
  const last = await latestGuardianDelete(g.studentId);
  return { status: "ok" as const, last };
});

export const listGuardianDeleteRequestsFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.settings")])
  .handler(async ({ context }) => {
    const { listGuardianDeleteRequests } = await import("./guardian-delete.server");
    return { rows: (await listGuardianDeleteRequests(context.staff)) ?? [] };
  });

export const decideGuardianDeleteFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.settings")])
  .inputValidator((d: unknown) =>
    z
      .object({ id: z.string().min(1).max(40), decision: z.enum(["Approved", "Rejected"]) })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { decideGuardianDelete } = await import("./guardian-delete.server");
    return decideGuardianDelete(data.id, data.decision, context.staff);
  });
