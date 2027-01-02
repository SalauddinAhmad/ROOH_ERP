// A fault in a guardian portal server function. A database error holds the query and its values, and
// those must not reach the browser: the real error goes to the server log, the portal gets this.
export const GUARDIAN_LOAD_FAILED = "Could not load this from the school server. Please try again.";

export async function guardianSafe<T>(label: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    console.error(`[guardian] ${label} failed`, e);
    throw new Error(GUARDIAN_LOAD_FAILED);
  }
}
