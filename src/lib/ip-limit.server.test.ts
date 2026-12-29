import { beforeEach, describe, expect, it } from "vitest";
import { IP_MAX_ATTEMPTS, IP_WINDOW_MS, __resetAttempts, allowAttempt } from "./ip-limit.server";

describe("per-IP attempt limit", () => {
  beforeEach(() => __resetAttempts());

  it("allows up to the limit, then refuses until the window passes", () => {
    const t = 1_000_000;
    for (let i = 0; i < IP_MAX_ATTEMPTS; i++) expect(allowAttempt("10.0.0.1", t)).toBe(true);
    expect(allowAttempt("10.0.0.1", t)).toBe(false);
    expect(allowAttempt("10.0.0.1", t + IP_WINDOW_MS - 1)).toBe(false);
    expect(allowAttempt("10.0.0.1", t + IP_WINDOW_MS)).toBe(true);
  });

  it("counts each IP separately, and a missing IP shares one bucket", () => {
    const t = 1_000_000;
    for (let i = 0; i < IP_MAX_ATTEMPTS; i++) allowAttempt("10.0.0.1", t);
    expect(allowAttempt("10.0.0.2", t)).toBe(true);
    expect(allowAttempt(null, t)).toBe(true);
    expect(allowAttempt("  ", t)).toBe(true);
  });
});
