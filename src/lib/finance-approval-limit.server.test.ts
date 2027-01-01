import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// The approval limit on an in-memory PostgreSQL with every committed migration applied.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
}));

const chairman: StaffIdentity = { employeeId: "emp-1", name: "Chairman", role: "super_admin" };
const head: StaffIdentity = { employeeId: "emp-2", name: "Head", role: "head_accountant" };

const audits = async () =>
  (await pg.query(`SELECT details FROM audit_log WHERE action = 'finance.approval_limit_set'`))
    .rows;

describe("saving the approval limit on the server", () => {
  beforeAll(async () => {
    const dir = join(process.cwd(), "drizzle");
    for (const file of readdirSync(dir).sort()) {
      if (!file.endsWith(".sql")) continue;
      const text = readFileSync(join(dir, file), "utf8");
      await pg.exec(text.split("--> statement-breakpoint").join("\n"));
    }
    await pg.query(`INSERT INTO employees (employee_id, name, role)
      VALUES ('emp-1', 'Chairman', 'super_admin'), ('emp-2', 'Head', 'head_accountant')`);
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("starts with nothing saved, and only the Chairman can save", async () => {
    const { getSavedApprovalLimit, setApprovalLimit } = await import("./finance-controls.server");
    expect(await getSavedApprovalLimit()).toBeNull();
    expect((await setApprovalLimit(25000, head)).ok).toBe(false);
    expect(await getSavedApprovalLimit()).toBeNull();
  });

  it("writes the row even when the figure equals the starting limit, once", async () => {
    const { getSavedApprovalLimit, setApprovalLimit } = await import("./finance-controls.server");
    expect(await setApprovalLimit(25000, chairman)).toEqual({ ok: true });
    expect(await getSavedApprovalLimit()).toBe(25000);
    expect(await setApprovalLimit(25000, chairman)).toEqual({ ok: true });
    expect(await audits()).toEqual([{ details: { from: null, to: 25000 } }]);
    expect(await setApprovalLimit(40000, chairman)).toEqual({ ok: true });
    expect(await getSavedApprovalLimit()).toBe(40000);
    expect(await audits()).toHaveLength(2);
  });
});
