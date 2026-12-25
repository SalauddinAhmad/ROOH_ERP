import { describe, expect, it } from "vitest";
import { withSecurityHeaders } from "./security-headers";

describe("withSecurityHeaders", () => {
  it("adds the headers and keeps the answer as it was", async () => {
    const before = new Response("hello", {
      status: 201,
      headers: { "content-type": "text/plain" },
    });
    before.headers.append("set-cookie", "a=1");
    before.headers.append("set-cookie", "b=2");
    const after = withSecurityHeaders(before);
    expect(after.status).toBe(201);
    expect(await after.text()).toBe("hello");
    expect(after.headers.getSetCookie()).toEqual(["a=1", "b=2"]);
    expect(after.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(after.headers.get("x-content-type-options")).toBe("nosniff");
  });
  it("works for redirects and for answers without a body", () => {
    expect(withSecurityHeaders(Response.redirect("https://example.test/", 302)).status).toBe(302);
    expect(withSecurityHeaders(new Response(null, { status: 304 })).status).toBe(304);
  });
  it("does not replace a header the route set itself", () => {
    const own = new Response("", { headers: { "x-frame-options": "DENY" } });
    expect(withSecurityHeaders(own).headers.get("x-frame-options")).toBe("DENY");
  });
});
