import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./auth.server";

describe("server staff password", () => {
  it("accepts the right password and rejects a wrong one", async () => {
    const h = await hashPassword("Rooh-2026!");
    expect(h.startsWith("pbkdf2:")).toBe(true);
    expect(await verifyPassword("Rooh-2026!", h)).toBe(true);
    expect(await verifyPassword("rooh-2026!", h)).toBe(false);
  });
  it("rejects an empty or plaintext stored value", async () => {
    expect(await verifyPassword("x", null)).toBe(false);
    expect(await verifyPassword("x", "x")).toBe(false);
  });
});
