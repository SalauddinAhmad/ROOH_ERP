import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

// Runs every committed migration, in order, on an in-memory PostgreSQL engine (PGlite).
// This checks the real SQL in drizzle/*.sql, not a copy of it.
const DRIZZLE_DIR = join(process.cwd(), "drizzle");

function migrationFiles(): string[] {
  return readdirSync(DRIZZLE_DIR)
    .filter((f) => /^\d{4}_.*\.sql$/.test(f))
    .sort();
}

describe("append-only guards (migration 0008)", () => {
  let db: PGlite;

  beforeAll(async () => {
    db = new PGlite();
    for (const file of migrationFiles()) {
      const sql = readFileSync(join(DRIZZLE_DIR, file), "utf8");
      // drizzle writes statement breakpoints as this marker; PGlite takes the whole file.
      await db.exec(sql.split("--> statement-breakpoint").join("\n"));
    }
    await db.query(
      `INSERT INTO employees (employee_id, name, role) VALUES ('emp-1', 'Test Accountant', 'accountant')`,
    );
    await db.query(
      `INSERT INTO finance_ledger (id, day, account, direction, amount, head, source_type, source_id, posted_by)
       VALUES (1, '2026-12-01', 'Cash', 'in', 100.00, 'Test', 'test', 't1', 'emp-1')`,
    );
    await db.query(`INSERT INTO audit_log (action, entity, details) VALUES ('test', 'test', '{}')`);
  }, 60_000);

  afterAll(async () => {
    await db.close();
  });

  it("refuses UPDATE on finance_ledger", async () => {
    await expect(db.query(`UPDATE finance_ledger SET amount = 1 WHERE id = 1`)).rejects.toThrow(
      /append-only/,
    );
  });

  it("refuses DELETE on finance_ledger", async () => {
    await expect(db.query(`DELETE FROM finance_ledger WHERE id = 1`)).rejects.toThrow(
      /append-only/,
    );
  });

  it("refuses TRUNCATE on finance_ledger", async () => {
    await expect(db.query(`TRUNCATE finance_ledger`)).rejects.toThrow(/append-only/);
  });

  it("refuses UPDATE and DELETE on audit_log", async () => {
    await expect(db.query(`UPDATE audit_log SET action = 'x'`)).rejects.toThrow(/append-only/);
    await expect(db.query(`DELETE FROM audit_log`)).rejects.toThrow(/append-only/);
    await expect(db.query(`TRUNCATE audit_log`)).rejects.toThrow(/append-only/);
  });

  it("still allows INSERT, which is how a correction is written", async () => {
    await db.query(
      `INSERT INTO finance_ledger (id, day, account, direction, amount, head, source_type, source_id, posted_by, reverses_id)
       VALUES (2, '2026-12-02', 'Cash', 'out', 100.00, 'Reversal', 'reversal', 't1-rev', 'emp-1', 1)`,
    );
    const r = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM finance_ledger`);
    expect(r.rows[0]?.n).toBe(2);
  });

  it("refuses a money entry whose checker is the same person as its maker", async () => {
    await db.query(
      `INSERT INTO employees (employee_id, name, role) VALUES ('emp-2', 'Second Accountant', 'accountant')`,
    );
    await db.query(
      `INSERT INTO money_entries (id, kind, day, account, head, amount, by_id)
       VALUES ('me-1', 'income', '2026-12-03', 'Cash', 'Test', 10.00, 'emp-1')`,
    );
    await expect(
      db.query(
        `UPDATE money_entries SET status = 'Approved', checked_by = 'emp-1' WHERE id = 'me-1'`,
      ),
    ).rejects.toThrow(/money_entries_maker_not_checker_ck/);
    await db.query(
      `UPDATE money_entries SET status = 'Approved', checked_by = 'emp-2' WHERE id = 'me-1'`,
    );
  });

  it("refuses a fee receipt decided by the person who collected it", async () => {
    await db.query(`INSERT INTO students (student_id, name) VALUES ('S-1', 'Test Student')`);
    await db.query(
      `INSERT INTO fee_receipts (id, receipt_no, student_id, day, mode, reference, total, collected_by, collected_by_name, status, note)
       VALUES ('fr-1', 'R-1', 'S-1', '2026-12-03', 'Cash', '', 50.00, 'emp-1', 'Test Accountant', 'Pending', '')`,
    );
    await expect(
      db.query(
        `UPDATE fee_receipts SET status = 'Approved', decided_by = 'emp-1' WHERE id = 'fr-1'`,
      ),
    ).rejects.toThrow(/fee_receipts_maker_not_checker_ck/);
  });

  it("refuses a reversal that points at a ledger row that does not exist", async () => {
    await expect(
      db.query(
        `INSERT INTO finance_ledger (id, day, account, direction, amount, head, source_type, source_id, posted_by, reverses_id)
         VALUES (3, '2026-12-02', 'Cash', 'out', 5.00, 'Reversal', 'reversal', 't2-rev', 'emp-1', 999)`,
      ),
    ).rejects.toThrow(/finance_ledger_reverses_fk/);
  });
});
