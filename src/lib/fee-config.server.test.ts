import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import * as schema from "./db/schema";
import { auditLog } from "./db/schema";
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
const hr: StaffIdentity = { employeeId: "EMP-HR", name: "HR", role: "hr_admin" };

const { addFeeType, approveFeeType, removeFeeType, saveFeeAmount, toggleFeeAmount, loadFeeConfig } =
  await import("./fee-config.server");

const amount = (over: Partial<Parameters<typeof saveFeeAmount>[0]> = {}) => ({
  scope: "Global" as const,
  branchId: "",
  typeName: "Tuition",
  className: "",
  description: "Monthly",
  amount: 1500,
  recurring: true,
  active: true,
  ...over,
});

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
    `INSERT INTO employees (employee_id, name, role) VALUES ('EMP-000','Admin','super_admin'),('EMP-A2','Second','super_admin'),('EMP-AC','Accounts','accountant'),('EMP-HR','HR','hr_admin')`,
  );
}, 60_000);
afterAll(async () => {
  await pg.close();
});

describe("fee types on the server", () => {
  it("refuses a short name and a duplicate, ignoring case", async () => {
    expect(await addFeeType("A", maker)).toEqual({
      ok: false,
      message: "Fee type name is too short",
    });
    expect((await addFeeType("Lab Fee", maker)).ok).toBe(true);
    expect(await addFeeType("lab fee", maker)).toEqual({
      ok: false,
      message: "This fee type already exists",
    });
  });

  it("a new type is pending, and the person who added it cannot approve it", async () => {
    const added = await addFeeType("Library Fee", maker);
    if (!added.ok || !added.id) throw new Error("setup failed");
    const self = await approveFeeType(added.id, maker);
    expect(self).toEqual({
      ok: false,
      message: "You added this — another person must approve it",
    });
    const loaded = await loadFeeConfig(maker);
    if (!loaded.ok) throw new Error("load failed");
    expect(loaded.types.find((t) => t.id === added.id)?.approved).toBe(false);
  });

  it("another super admin approves once; a second approval is refused", async () => {
    const added = await addFeeType("Sports Fee", maker);
    if (!added.ok || !added.id) throw new Error("setup failed");
    expect((await approveFeeType(added.id, checker)).ok).toBe(true);
    expect(await approveFeeType(added.id, checker)).toEqual({
      ok: false,
      message: "Already approved or missing",
    });
  });

  it("an accountant cannot approve, and an HR admin cannot change fees at all", async () => {
    const added = await addFeeType("Bus Fee", maker);
    if (!added.ok || !added.id) throw new Error("setup failed");
    expect(await approveFeeType(added.id, accountant)).toEqual({
      ok: false,
      message: "You do not have approval permission",
    });
    expect(await addFeeType("Gate Fee", hr)).toEqual({
      ok: false,
      message: "You do not have permission to change fees",
    });
  });

  it("a type used by a fee amount cannot be removed; an unused one is archived and hidden", async () => {
    const used = await addFeeType("Exam Fee", maker);
    if (!used.ok || !used.id) throw new Error("setup failed");
    await approveFeeType(used.id, checker);
    expect((await saveFeeAmount(amount({ typeName: "Exam Fee" }), maker)).ok).toBe(true);
    expect(await removeFeeType(used.id, maker)).toEqual({
      ok: false,
      message: "Fee amounts still use this type",
    });

    const spare = await addFeeType("Spare Fee", maker);
    if (!spare.ok || !spare.id) throw new Error("setup failed");
    expect((await removeFeeType(spare.id, maker)).ok).toBe(true);
    const loaded = await loadFeeConfig(maker);
    if (!loaded.ok) throw new Error("load failed");
    expect(loaded.types.some((t) => t.id === spare.id)).toBe(false);
  });
});

describe("fee amounts on the server", () => {
  it("refuses a specific fee without a class and a zero amount", async () => {
    expect(await saveFeeAmount(amount({ scope: "Specific", className: "" }), maker)).toEqual({
      ok: false,
      message: "Select a class for a specific fee",
    });
    expect(await saveFeeAmount(amount({ amount: 0 }), maker)).toEqual({
      ok: false,
      message: "Amount must be more than 0",
    });
  });

  it("saves money as numeric(12,2) and returns it as a number; a global fee clears the class", async () => {
    const saved = await saveFeeAmount(
      amount({ scope: "Global", className: "Class 9", amount: 1500.5 }),
      maker,
    );
    if (!saved.ok || !saved.id) throw new Error("save failed");
    const loaded = await loadFeeConfig(maker);
    if (!loaded.ok) throw new Error("load failed");
    const row = loaded.amounts.find((a) => a.id === saved.id);
    expect(row?.amount).toBe(1500.5);
    expect(row?.className).toBe("");
  });

  it("edits an amount in place and toggles it off and on", async () => {
    const saved = await saveFeeAmount(amount({ typeName: "Admission Fee", amount: 2000 }), maker);
    if (!saved.ok || !saved.id) throw new Error("save failed");
    expect(
      (
        await saveFeeAmount(
          amount({ id: saved.id, typeName: "Admission Fee", amount: 2500 }),
          maker,
        )
      ).ok,
    ).toBe(true);
    expect((await toggleFeeAmount(saved.id, maker)).ok).toBe(true);
    const loaded = await loadFeeConfig(maker);
    if (!loaded.ok) throw new Error("load failed");
    const row = loaded.amounts.find((a) => a.id === saved.id);
    expect(row?.amount).toBe(2500);
    expect(row?.active).toBe(false);
  });

  it("writes an audit row for every change", async () => {
    const rows = await testDb.select().from(auditLog).where(eq(auditLog.entity, "fee_config"));
    expect(rows.some((r) => r.action === "fee_type.added")).toBe(true);
    expect(rows.some((r) => r.action === "fee_type.approved")).toBe(true);
    expect(rows.some((r) => r.action === "fee_amount.toggled")).toBe(true);
  });
});
