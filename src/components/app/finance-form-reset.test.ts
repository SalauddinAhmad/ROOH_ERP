import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// React clears `event.currentTarget` once the handler has yielded, so reading it after an await
// throws a TypeError. The bill form must hold the form element before it saves.
describe("purchase bill form", () => {
  it("does not read the event's form after the save has been awaited", () => {
    const text = readFileSync(join(process.cwd(), "src/components/app/finance-ui.tsx"), "utf8");
    const page = text.slice(text.indexOf("export function PurchaseBillPage("));
    const submit = page.slice(page.indexOf("const submit = async"), page.indexOf("return ("));
    const afterAwait = submit.slice(submit.indexOf("await okAsync"));
    expect(afterAwait).toContain("form.reset()");
    expect(afterAwait).not.toContain("currentTarget");
  });
});
