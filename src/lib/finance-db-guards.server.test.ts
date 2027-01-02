import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";

// Real SQL on an in-memory PostgreSQL with every committed migration applied.
// These tests prove the database itself refuses what the rules forbid, not only the app code.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });
vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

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
    `INSERT INTO employees (employee_id, name, role) VALUES ('EMP-000','Admin','super_admin'),('EMP-A2','Second','super_admin')`,
  );
  await pg.query(
    `INSERT INTO branches (id, name) VALUES ('BR-1','Uttara') ON CONFLICT (id) DO NOTHING`,
  );
  await pg.query(
    `INSERT INTO students (student_id, name, class_name, section, branch_id, status, profile)
     VALUES ('S-100','Rahim','Class 4','A','BR-1','Active','{}')`,
  );
}, 60_000);
afterAll(async () => {
  await pg.close();
});

async function expectRefused(sql: string, params: unknown[], pattern: RegExp): Promise<void> {
  await expect(pg.query(sql, params)).rejects.toThrow(pattern);
}

const insertLedger = (direction: string, amount: string) =>
  pg.query(
    `INSERT INTO finance_ledger (day, account, head, direction, amount, source_type, source_id, posted_by)
     VALUES ('2026-12-30','Cash','Fees',$1,$2,'manual','T-1','EMP-000')`,
    [direction, amount],
  );

describe("finance_ledger", () => {
  it("accepts a normal in row and a normal out row", async () => {
    await insertLedger("in", "500.00");
    await insertLedger("out", "120.50");
    const r = await pg.query<{ n: string }>(`SELECT count(*)::text AS n FROM finance_ledger`);
    expect(Number(r.rows[0]!.n)).toBeGreaterThanOrEqual(2);
  });

  it("refuses a direction other than in or out", async () => {
    await expectRefused(
      `INSERT INTO finance_ledger (day, account, head, direction, amount, source_type, source_id, posted_by)
       VALUES ('2026-12-30','Cash','Fees','sideways','10.00','manual','T-2','EMP-000')`,
      [],
      /finance_ledger_direction_ck/,
    );
  });

  it("refuses a zero or negative amount", async () => {
    await expectRefused(
      `INSERT INTO finance_ledger (day, account, head, direction, amount, source_type, source_id, posted_by)
       VALUES ('2026-12-30','Cash','Fees','in','0.00','manual','T-3','EMP-000')`,
      [],
      /finance_ledger_amount_ck/,
    );
  });

  it("refuses UPDATE and DELETE (append-only from 0008)", async () => {
    await expectRefused(`UPDATE finance_ledger SET amount = 1`, [], /append-only/);
    await expectRefused(`DELETE FROM finance_ledger`, [], /append-only/);
  });
});

describe("fee_payments maker is never checker", () => {
  it("refuses a decision by the same person who collected the payment", async () => {
    await expectRefused(
      `INSERT INTO fee_payments (id, receipt_no, student_id, amount, method, status, collected_by, decided_by)
       VALUES ('P-1','R-1','S-100','100.00','Cash','approved','EMP-000','EMP-000')`,
      [],
      /fee_payments_maker_not_checker_ck/,
    );
  });

  it("accepts a decision by a different employee, and a pending row with no decider", async () => {
    await pg.query(
      `INSERT INTO fee_payments (id, receipt_no, student_id, amount, method, status, collected_by, decided_by)
       VALUES ('P-2','R-2','S-100','100.00','Cash','approved','EMP-000','EMP-A2')`,
    );
    await pg.query(
      `INSERT INTO fee_payments (id, receipt_no, student_id, amount, method, collected_by)
       VALUES ('P-3','R-3','S-100','50.00','Cash','EMP-000')`,
    );
    const r = await pg.query<{ n: string }>(`SELECT count(*)::text AS n FROM fee_payments`);
    expect(Number(r.rows[0]!.n)).toBe(2);
  });
});

describe("updated_at is set by the database", () => {
  it("moves forward on UPDATE even when the writer sends a stale value", async () => {
    await pg.query(
      `INSERT INTO branches (id, name, updated_at) VALUES ('BR-2','Gulshan','2020-01-01T00:00:00Z')`,
    );
    await pg.query(
      `UPDATE branches SET name = 'Gulshan Two', updated_at = '1999-01-01T00:00:00Z' WHERE id = 'BR-2'`,
    );
    const r = await pg.query<{ year: number }>(
      `SELECT extract(year from updated_at)::int AS year FROM branches WHERE id = 'BR-2'`,
    );
    expect(r.rows[0]!.year).toBeGreaterThanOrEqual(2026);
  });
});
