import { describe, expect, it } from "vitest";
import { STAFF_LOGIN_UNAVAILABLE, staffRouteFor, unavailableLogin } from "./staff-login-outcome";

describe("staff login outcome (S9: fail closed)", () => {
  it("a failed server call becomes an error, never 'no-account'", () => {
    const r = unavailableLogin();
    expect(r).toEqual({ status: "error", message: STAFF_LOGIN_UNAVAILABLE });
    expect(staffRouteFor(r.status)).toBe("error");
  });

  it("a database outage during login does not reach the guardian login", async () => {
    // Same shape as index.tsx: the server call throws, and the catch turns it into the error answer.
    const srv = await Promise.reject(new Error("connection refused")).catch(() =>
      unavailableLogin(),
    );
    expect(staffRouteFor(srv.status)).toBe("error");
  });

  it("only a missing staff account goes on to the guardian login", () => {
    expect(staffRouteFor("no-account")).toBe("guardian");
  });

  it("a signed-in staff member goes to the staff area", () => {
    expect(staffRouteFor("ok")).toBe("staff");
  });

  it("an error from the server (wrong password, lockout) stops the sign-in", () => {
    expect(staffRouteFor("error")).toBe("error");
  });

  it("an unknown answer is refused, not passed to the guardian login", () => {
    expect(staffRouteFor("")).toBe("error");
    expect(staffRouteFor("pending-migration")).toBe("error");
  });
});
