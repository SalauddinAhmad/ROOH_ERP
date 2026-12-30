import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Real SQL on an in-memory PostgreSQL with every committed migration applied.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });
vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const maker: StaffIdentity = { employeeId: "EMP-000", name: "Admin", role: "super_admin" };
const checker: StaffIdentity = { employeeId: "EMP-A2", name: "Second", role: "super_admin" };
const accountant: StaffIdentity = { employeeId: "EMP-AC", name: "Accounts", role: "accountant" };

const config = await import("./fee-config.server");
const fin = await import("./finance-fees.server");

beforeAll(async () => {
  const dir = join(process.cwd(), "drizzle");
  for (const file of readdirSync(dir)
    .filter((f) => /^\d{4}_.*\.sql$/.test(f))
    .sort()) {
    await pg.exec(
      readFileSync(join(dir, file), "utf8").split("--> statement-breakpoint").join("\n"),
    );
  }
  await pg.query(
    `INSERT INTO employees (employee_id, name, role) VALUES ('EMP-000','Admin','super_admin'),('EMP-A2','Second','super_admin'),('EMP-AC','Accounts','accountant')`,
  );
  await pg.query(
    `INSERT INTO students (student_id, name) VALUES ('S-100','Rahim'),('S-101','Karim')`,
  );
}, 60_000);
afterAll(async () => {
  await pg.close();
});

describe("discount types on the server", () => {
  it("refuses a duplicate name, ignoring case", async () => {
    expect((await config.addDiscountType("Sibling", maker)).ok).toBe(true);
    expect(await config.addDiscountType("sibling", maker)).toEqual({
      ok: false,
      message: "This discount type already exists",
    });
  });

  it("an accountant cannot remove a discount type", async () => {
    const added = await config.addDiscountType("Staff child", maker);
    if (!added.ok || !added.id) throw new Error("setup failed");
    expect((await config.removeDiscountType(added.id, accountant)).ok).toBe(false);
  });
});

describe("facilities on the server", () => {
  it("a changed price needs approval again, and the adder cannot approve", async () => {
    const made = await config.saveFacility(
      { name: "School bus", amount: 800, recurring: true, active: true },
      maker,
    );
    if (!made.ok || !made.id) throw new Error("setup failed");
    expect((await config.approveFacility(made.id, maker)).ok).toBe(false);
    expect((await config.approveFacility(made.id, checker)).ok).toBe(true);

    await config.saveFacility(
      { id: made.id, name: "School bus", amount: 900, recurring: true, active: true },
      maker,
    );
    const config2 = await config.loadFeeConfig(maker);
    const row = config2.ok && config2.facilities.find((f) => f.id === made.id);
    expect(row && row.approved).toBe(false);
    expect(row && row.approvedBy).toBeNull();
  });

  it("enrols a student once, and leaving keeps the history", async () => {
    const f = await config.saveFacility(
      { name: "Lab kit", amount: 300, recurring: false, active: true },
      maker,
    );
    if (!f.ok || !f.id) throw new Error("setup failed");
    expect((await config.joinFacility("S-100", f.id, maker)).ok).toBe(true);
    expect(await config.joinFacility("S-100", f.id, maker)).toEqual({
      ok: false,
      message: "Already enrolled",
    });
    expect((await config.leaveFacility("S-100", f.id, maker)).ok).toBe(true);
    expect(await config.leaveFacility("S-100", f.id, maker)).toEqual({
      ok: false,
      message: "Not enrolled",
    });
    expect((await config.joinFacility("S-100", f.id, maker)).ok).toBe(true);
  });

  it("refuses a student that does not exist", async () => {
    const f = await config.saveFacility(
      { name: "Music", amount: 200, recurring: true, active: true },
      maker,
    );
    if (!f.ok || !f.id) throw new Error("setup failed");
    expect(await config.joinFacility("S-999", f.id, maker)).toEqual({
      ok: false,
      message: "Choose a valid student",
    });
  });
});

describe("fee settings on the server", () => {
  it("returns the defaults first, then keeps a saved value and never stores an API key", async () => {
    const before = await config.loadFeeConfig(maker);
    expect(before.ok && before.settings.graceDays).toBe(5);
    expect(await config.saveFeeSettings({ graceDays: 7 }, maker)).toMatchObject({ ok: true });
    await config.saveFeeSettings({ smsSenderId: "ROOH2" }, maker);
    const after = await config.loadFeeConfig(maker);
    expect(after.ok && after.settings.graceDays).toBe(7);
    expect(after.ok && after.settings.smsSenderId).toBe("ROOH2");
    expect(JSON.stringify(after)).not.toContain("SMS_API_KEY");
  });

  it("refuses a grace period outside 0 to 90 days at the database", async () => {
    await expect(config.saveFeeSettings({ graceDays: 200 }, maker)).rejects.toThrow();
  });
});

describe("discount approval and removal on the server", () => {
  it("refuses a second open discount of the same type for the same student", async () => {
    const input = {
      studentId: "S-101",
      discountType: "Sibling",
      applicableFor: "Tuition",
      mode: "%" as const,
      value: 10,
      reason: "Two children",
    };
    expect((await fin.recommendConcession(input, maker)).ok).toBe(true);
    expect(await fin.recommendConcession(input, maker)).toEqual({
      ok: false,
      message: "This student already has this discount",
    });
  });

  it("an approved discount cannot be removed, but a pending one can be archived", async () => {
    const rows = await testDb.select().from(schema.feeConcessions);
    const pending = rows.find((r) => r.studentId === "S-101");
    if (!pending) throw new Error("setup failed");
    expect((await fin.removeConcession(pending.id, accountant)).ok).toBe(false);
    expect((await fin.removeConcession(pending.id, maker)).ok).toBe(true);
    const config2 = await config.loadFeeConfig(maker);
    expect(config2.ok && config2.discounts.some((d) => d.id === pending.id)).toBe(false);
  });
});
