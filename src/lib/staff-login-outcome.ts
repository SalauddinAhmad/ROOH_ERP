// Decides what the sign-in screen does with the central server's answer to a staff login.
// Only a missing staff account may go on to the guardian (student) login. A server error,
// a database outage or any unknown answer stops the sign-in (fail closed, KNOWN_ISSUES S9).

export const STAFF_LOGIN_UNAVAILABLE =
  "Sign-in is not available right now. Please try again in a moment.";

/** The answer used when the server call itself fails (network, database down, unexpected exception). */
export function unavailableLogin() {
  return { status: "error" as const, message: STAFF_LOGIN_UNAVAILABLE };
}

export type StaffRoute = "staff" | "guardian" | "error";

/** "staff": the server signed this person in. "guardian": no staff account, try the guardian login. "error": stop. */
export function staffRouteFor(status: string): StaffRoute {
  if (status === "ok") return "staff";
  if (status === "no-account") return "guardian";
  return "error";
}
