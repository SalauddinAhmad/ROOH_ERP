// Server functions for guardian logins. The office functions need module.settings (checked by requireStaff).
// guardianSignInFn is public on purpose: it is the sign-in itself, and it returns only yes or a generic no.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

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
    return guardianSignIn(data.studentId, data.password);
  });
