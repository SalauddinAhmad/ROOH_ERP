import { describe, it, expect, beforeAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";

const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const who = (employeeId: string, role: string) => ({ employeeId, name: employeeId, role });

describe("staff names for pickers", () => {
  beforeAll(async () => {
    const dir = join(process.cwd(), "drizzle");
    for (const f of readdirSync(dir)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort())
      await pg.exec(
        readFileSync(join(dir, f), "utf8").split("--> statement-breakpoint").join("\n"),
      );
    await pg.query(`INSERT INTO employees (employee_id, name, role, status) VALUES
      ('EMP-1', 'Head Accountant', 'head_accountant', 'active'),
      ('EMP-2', 'Driver', 'staff', 'active'),
      ('EMP-3', 'Gone', 'teacher', 'inactive')`);
  });

  it("gives Accounts every employee's ID and name, and nothing else", async () => {
    const { staffNames } = await import("./staff-names.server");
    expect(await staffNames(who("EMP-1", "head_accountant"))).toEqual([
      { id: "EMP-1", name: "Head Accountant", active: true },
      { id: "EMP-2", name: "Driver", active: true },
      { id: "EMP-3", name: "Gone", active: false },
    ]);
  });

  it("gives nothing to staff without Store or Finance access", async () => {
    const { staffNames } = await import("./staff-names.server");
    expect(await staffNames(who("EMP-2", "staff"))).toBeNull();
  });
});
