/**
 * What a command-line tool may print about a failed database call. Drizzle's own message lists every
 * parameter (password hash, phone numbers), so only the database's reason is shown.
 */
export function safeDbMessage(e: unknown): string {
  if (!(e instanceof Error)) return "Unknown error";
  if (!("params" in e)) return e.message;
  return e.cause instanceof Error ? e.cause.message : "The database refused the change";
}
