import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GUARDIAN_LOAD_FAILED } from "./guardian-fault";

// Every server function that trusts the guardian cookie runs here against a database that fails the
// way a real one does: with the query and its values in the message.
const SECRET = 'Failed query: select "token_hash" from "auth_sessions" params: S-1';

vi.mock("./db/client.server", () => ({
  getDb: () => {
    throw new Error(SECRET);
  },
  dbConfigured: () => true,
}));
vi.mock("@tanstack/react-start/server", () => ({
  getCookie: () => "a".repeat(64),
  setCookie: () => {},
  deleteCookie: () => {},
  getRequestHeader: () => undefined,
  getRequestIP: () => undefined,
}));
vi.mock("@tanstack/react-start", () => ({
  createMiddleware: () => ({ server: () => ({}) }),
  createServerFn: () => {
    const builder = {
      middleware: () => builder,
      inputValidator: () => builder,
      handler: (h: (o: { data: unknown }) => unknown) => (input?: { data?: unknown }) =>
        h({ data: input?.data }),
    };
    return builder;
  },
}));

type Call = (input?: { data?: unknown }) => Promise<unknown>;

const CALLS: Record<string, () => Promise<object>> = {
  guardianDiaryFn: () => import("./academic-class-work.functions"),
  guardianLessonsFn: () => import("./academic-class-work.functions"),
  guardianAcademicsFn: () => import("./academic-setup.functions"),
  guardianCanteenFn: () => import("./canteen.functions"),
  guardianExamSnapshotFn: () => import("./exam-snapshot.functions"),
  guardianCalendarFn: () => import("./calendar.functions"),
  guardianSprFn: () => import("./spr.functions"),
  guardianCourseworkFn: () => import("./guardian-login.functions"),
  guardianDeleteStatusFn: () => import("./guardian-login.functions"),
  requestGuardianDeleteFn: () => import("./guardian-login.functions"),
};

let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  log = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => log.mockRestore());

describe("a database fault in a guardian portal call", () => {
  it.each(Object.keys(CALLS))("%s logs it and sends only a generic message", async (name) => {
    const fn = ((await CALLS[name]!()) as Record<string, unknown>)[name] as Call;
    const error = await fn({ data: { reason: "x" } }).then(
      () => null,
      (e: Error) => e,
    );
    expect(error?.message).toBe(GUARDIAN_LOAD_FAILED);
    expect(error?.cause).toBeUndefined();
    expect(String(log.mock.calls[0]?.[1])).toContain("Failed query");
  });

  it("the portal read answers with a status only", async () => {
    const { guardianPortalFn } = await import("./portal.functions");
    expect(await (guardianPortalFn as unknown as Call)()).toEqual({ status: "error" });
  });
});
