// Gate for every server function that reads or writes school data.
// Usage: createServerFn(...).middleware([requireStaff("staff.view")]).handler(({ context }) => context.staff …)
import { createMiddleware } from "@tanstack/react-start";
import { getCookie, setResponseStatus } from "@tanstack/react-start/server";
import type { Permission } from "./hr-store";

export const requireStaff = (perm?: Permission) =>
  createMiddleware({ type: "function" }).server(async ({ next }) => {
    const { checkStaff, SESSION_COOKIE } = await import("./auth.server");
    // Without a database, or when it fails, access is refused. The real error stays in the server log:
    // database errors contain the query and its values, and those must not reach the browser.
    const access = await checkStaff(getCookie(SESSION_COOKIE), perm).catch((e: unknown) => {
      console.error("[auth] staff check failed", e);
      return {
        ok: false as const,
        status: 503 as const,
        message: "The school server is busy. Please try again.",
      };
    });
    if (!access.ok) {
      setResponseStatus(access.status);
      throw new Error(access.message);
    }
    return next({ context: { staff: access.staff } });
  });
