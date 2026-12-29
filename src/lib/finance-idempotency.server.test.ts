import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// The server functions reach the database through getDb(). Here it returns an in-memory PostgreSQL
// (PGlite) that has every committed migration applied, so the real SQL and transactions run.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

// PGlite has one connection. The real closed-month lookup would query outside the open transaction
// and wait on it forever, so it is replaced here. Closed-month rules have their own tests.
vi.mock("./finance-controls.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./finance-controls.server")>()),
  getLatestClosedMonth: async () => null,
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");

const actor: StaffIdentity = { employeeId: "emp-1", name: "Test Admin", role: "super_admin" };

async function todayIso(): Promise<string> {
  return (await import("./dates")).today();
}

describe("idempotency keys on money-creating server functions", () => {
  beforeAll(async () => {
    const files = readdirSync(DRIZZLE_DIR)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const file of files) {
      const sql = readFileSync(join(DRIZZLE_DIR, file), "utf8");
      await pg.exec(sql.split("--> statement-breakpoint").join("\n"));
    }
    await pg.query(
      `INSERT INTO employees (employee_id, name, role) VALUES ('emp-1', 'Test Admin', 'super_admin')`,
    );
    await pg.query(`INSERT INTO students (student_id, name) VALUES ('S-1', 'Test Student')`);
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("creates one money entry when the same key is sent twice", async () => {
    const { createMoneyEntry } = await import("./finance-entries.server");
    const day = await todayIso();
    const input = {
      kind: "expense" as const,
      day,
      account: "Cash" as const,
      head: "Stationery",
      studentId: "",
      description: "Paper",
      amount: 250,
      idempotencyKey: "key-money-0001",
    };
    const first = await createMoneyEntry(input, actor, "ME-first");
    const second = await createMoneyEntry(input, actor, "ME-second");
    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true });
    const rows = await pg.query<{ id: string }>(
      `SELECT id FROM money_entries WHERE idempotency_key = 'key-money-0001'`,
    );
    expect(rows.rows.map((r) => r.id)).toEqual(["ME-first"]);
  });

  it("still creates a new entry when the key is different", async () => {
    const { createMoneyEntry } = await import("./finance-entries.server");
    const day = await todayIso();
    const base = {
      kind: "expense" as const,
      day,
      account: "Cash" as const,
      head: "Stationery",
      studentId: "",
      description: "Pens",
      amount: 80,
    };
    await createMoneyEntry({ ...base, idempotencyKey: "key-money-0002" }, actor, "ME-a");
    await createMoneyEntry({ ...base, idempotencyKey: "key-money-0003" }, actor, "ME-b");
    const rows = await pg.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM money_entries WHERE head = 'Stationery' AND description = 'Pens'`,
    );
    expect(rows.rows[0]?.n).toBe(2);
  });

  it("does not let a replay skip the rules: a bad amount with a new key is still refused", async () => {
    const { createMoneyEntry } = await import("./finance-entries.server");
    const day = await todayIso();
    const result = await createMoneyEntry(
      {
        kind: "expense",
        day,
        account: "Cash",
        head: "Stationery",
        studentId: "",
        description: "Bad",
        amount: -5,
        idempotencyKey: "key-money-0004",
      },
      actor,
      "ME-bad",
    );
    expect(result.ok).toBe(false);
  });

  it("collects a fee once when the same key is sent twice, and the second call does not fail", async () => {
    const { collectFee } = await import("./finance-fees.server");
    const day = await todayIso();
    await pg.query(
      `INSERT INTO fee_charges (id, student_id, month, type_name, amount, due_date, kind, created_on, status, created_by)
       VALUES ('CH-1', 'S-1', '2026-12', 'Tuition', 1000.00, '2026-12-10', 'Regular', '2026-12-01', 'Active', 'emp-1')`,
    );
    const input = {
      studentId: "S-1",
      day,
      mode: "Cash" as const,
      reference: "",
      note: "",
      lines: [{ chargeId: "CH-1", amount: 400 }],
      idempotencyKey: "key-fee-0001",
    };
    const first = await collectFee(input, actor);
    const second = await collectFee(input, actor);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (first.ok && second.ok) expect(second.id).toBe(first.id);
    const receipts = await pg.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM fee_receipts WHERE idempotency_key = 'key-fee-0001'`,
    );
    expect(receipts.rows[0]?.n).toBe(1);
  });

  it("refuses a fee collection without a key once the same dues are already used", async () => {
    const { collectFee } = await import("./finance-fees.server");
    const day = await todayIso();
    const result = await collectFee(
      {
        studentId: "S-1",
        day,
        mode: "Cash",
        reference: "",
        note: "",
        lines: [{ chargeId: "CH-1", amount: 1000 }],
      },
      actor,
    );
    expect(result.ok).toBe(false);
  });
});
