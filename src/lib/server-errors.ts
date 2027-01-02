// Keeps database errors out of the browser. A failed query carries its SQL and its values (names,
// phone numbers, password hashes) in the message, and a server function would send that to the
// screen as it is. Registered for every server function in src/start.ts.
import { createMiddleware } from "@tanstack/react-start";

export const SERVER_FAILED = "The school server could not complete this. Please try again.";

const CONNECTION_CODE =
  /^(ECONN\w+|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|EPIPE|EHOSTUNREACH|ENETUNREACH|CONNECT_TIMEOUT|CONNECTION_\w+)$/;

/** True for an error from the database or its connection, also when Drizzle wraps it. */
export function isDatabaseError(error: unknown): boolean {
  let e = error;
  for (let depth = 0; e && typeof e === "object" && depth < 5; depth++) {
    const { name, message, code, cause } = e as Record<string, unknown>;
    if (name === "PostgresError") return true;
    if (typeof message === "string" && message.startsWith("Failed query")) return true;
    // Five characters is a Postgres SQLSTATE, such as 23505.
    if (typeof code === "string" && (/^[0-9A-Z]{5}$/.test(code) || CONNECTION_CODE.test(code)))
      return true;
    e = cause;
  }
  return false;
}

/** Logs a database error on the server and sends a general message. Other errors pass unchanged. */
export const hideDatabaseErrors = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    try {
      return await next();
    } catch (error) {
      if (!isDatabaseError(error)) throw error;
      console.error("[server] database error", error);
      throw new Error(SERVER_FAILED);
    }
  },
);
