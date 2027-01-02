import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { executeMiddleware } from "@tanstack/start-client-core";
import { runWithStartContext } from "@tanstack/start-storage-context";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { startInstance } from "../start";
import { hideDatabaseErrors, isDatabaseError, SERVER_FAILED } from "./server-errors";

const dbError = (code: string) =>
  new DrizzleQueryError(
    'select "password_hash" from "employees" where "employee_id" = $1',
    ["EMP-1"],
    Object.assign(new Error("duplicate key value"), { name: "PostgresError", code }),
  );

/** Runs a server function body that throws `thrown`, behind the shared middleware. */
async function run(thrown: unknown) {
  const failing = {
    options: {
      server: () => {
        throw thrown;
      },
    },
  };
  // executeMiddleware reads the global middleware from the request's context.
  const result = await runWithStartContext({ startOptions: {} } as never, () =>
    executeMiddleware([hideDatabaseErrors, failing as never], "server", {
      method: "POST",
      data: undefined,
    } as never),
  );
  return (result as { error?: Error }).error;
}

let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  log = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => log.mockRestore());

describe("database errors from a server function", () => {
  it("is registered for every server function", async () => {
    const options = await startInstance.getOptions();
    expect(options.functionMiddleware).toContain(hideDatabaseErrors);
  });

  it("logs a failed query and sends only a general message", async () => {
    const original = dbError("23505");
    const error = await run(original);
    expect(error?.message).toBe(SERVER_FAILED);
    expect(JSON.stringify({ ...error, message: error?.message })).not.toContain("password_hash");
    expect(error?.cause).toBeUndefined();
    expect(log).toHaveBeenCalledWith("[server] database error", original);
  });

  it.each([
    "You do not have permission to view students",
    "Your account is not active.",
    "The school server is busy. Please try again.",
  ])("leaves the message written for the user: %s", async (message) => {
    expect((await run(new Error(message)))?.message).toBe(message);
    expect(log).not.toHaveBeenCalled();
  });

  it("knows a driver error and a lost connection", () => {
    expect(isDatabaseError(Object.assign(new Error("x"), { code: "40P01" }))).toBe(true);
    expect(isDatabaseError(Object.assign(new Error("x"), { code: "CONNECTION_CLOSED" }))).toBe(
      true,
    );
    expect(isDatabaseError(Object.assign(new Error("x"), { code: "ECONNREFUSED" }))).toBe(true);
    expect(isDatabaseError(new Error("Enter a valid date"))).toBe(false);
    expect(isDatabaseError(null)).toBe(false);
  });
});
