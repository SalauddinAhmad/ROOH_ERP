import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// The cash book and month-end functions reach the database through getDb(). Here that is an in-memory
// PostgreSQL (PGlite) with every committed migration applied, so the real SQL and transactions run.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const actor: StaffIdentity = { employeeId: "emp-1", name: "Chairman", role: "super_admin" };
const teacher: StaffIdentity = { employeeId: "emp-9", name: "Teacher", role: "teacher" };

describe("cash book and month-end on the server", () => {
  beforeAll(async () => {
    const files = readdirSync(DRIZZLE_DIR)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const file of files) {
      const sql = readFileSync(join(DRIZZLE_DIR, file), "utf8");
      await pg.exec(sql.split("--> statement-breakpoint").join("\n"));
    }
    await pg.query(
      `INSERT INTO employees (employee_id, name, role) VALUES ('emp-1', 'Chairman', 'super_admin'), ('emp-9', 'Teacher', 'teacher')`,
    );
    // Opening balances and approved movements, posted straight to the append-only ledger.
    const rows: [string, string, string, string, number, string, string][] = [
      ["2026-09-01", "Cash", "Opening balance", "in", 1000, "opening", "OP-1"],
      ["2026-09-01", "Bank", "Opening balance", "in", 300, "opening", "OP-2"],
      ["2026-10-05", "Cash", "Student fees · S-1", "in", 500, "fee", "FR-1"],
      ["2026-10-20", "Cash", "Office supplies · Shop", "out", 200, "entry", "EX-1"],
      ["2026-11-02", "Cash", "Later income", "in", 999, "entry", "IN-9"],
    ];
    for (const [day, account, head, direction, amount, sourceType, sourceId] of rows) {
      await pg.query(
        `INSERT INTO finance_ledger (day, account, head, direction, amount, source_type, source_id, posted_by, approved_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'emp-1', 'emp-1')`,
        [day, account, head, direction, amount, sourceType, sourceId],
      );
    }
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("lists every approved ledger row oldest first, with opening balances as rows", async () => {
    const { listCashBook } = await import("./finance-ledger.server");
    const book = await listCashBook();
    expect(book.map((r) => r.sourceType)).toEqual(["opening", "opening", "fee", "entry", "entry"]);
    expect(book[0]).toMatchObject({
      day: "2026-09-01",
      account: "Cash",
      amount: 1000,
      direction: "in",
    });
    expect(book[3]).toMatchObject({
      direction: "out",
      amount: 200,
      head: "Office supplies · Shop",
    });
  });

  it("shows October month-end as not ready until every account is reconciled", async () => {
    const { monthEndView } = await import("./finance-month-close.server");
    const r = await monthEndView("2026-10", actor);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.view.closed).toBe(false);
    expect(r.view.accounts.find((a) => a.account === "Cash")).toMatchObject({
      opening: 1000,
      inAmt: 500,
      outAmt: 200,
      closing: 1300,
      reconciled: false,
    });
    expect(r.view.pendingCount).toBe(0);
    expect(r.view.closeProblem).not.toBeNull();
  });

  it("refuses to close while accounts are unreconciled, and writes no closed period", async () => {
    const { closeMonth } = await import("./finance-month-close.server");
    const result = await closeMonth("2026-10", actor);
    expect(result.ok).toBe(false);
    const closes = await pg.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM closed_periods WHERE month = '2026-10'`,
    );
    expect(closes.rows[0]?.n).toBe(0);
  });

  it("reconciles each account to its book balance, then closes October", async () => {
    const { saveReconciliation, accountBalance } = await import("./finance-ledger.server");
    for (const [i, account] of (["Cash", "Bank", "Other"] as const).entries()) {
      const book = await accountBalance(account, "2026-10-31");
      const saved = await saveReconciliation(
        { account, day: "2026-10-31", statement: book, adjustment: 0, note: "Count sheet" },
        actor,
        `RC-TEST-${i}`,
      );
      expect(saved.ok).toBe(true);
    }
    const { monthEndView, closeMonth } = await import("./finance-month-close.server");
    const before = await monthEndView("2026-10", actor);
    expect(before.ok && before.view.accounts.every((a) => a.reconciled)).toBe(true);
    expect(before.ok && before.view.closeProblem).toBeNull();
    const closed = await closeMonth("2026-10", actor);
    expect(closed.ok).toBe(true);
    const after = await monthEndView("2026-10", actor);
    expect(after.ok && after.view.closed).toBe(true);
    expect(after.ok && after.view.closeProblem).toMatch(/already closed/);
    expect(after.ok && after.view.closedPeriods.map((c) => c.month)).toContain("2026-10");
  });

  it("does not let a teacher close a month, and closes nothing for them", async () => {
    const { closeMonth } = await import("./finance-month-close.server");
    const result = await closeMonth("2026-11", teacher);
    expect(result.ok).toBe(false);
    const closes = await pg.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM closed_periods WHERE month = '2026-11'`,
    );
    expect(closes.rows[0]?.n).toBe(0);
  });

  it("lists saved reconciliations with the server book balance and a zero difference", async () => {
    const { listReconciliations } = await import("./finance-ledger.server");
    const rows = await listReconciliations();
    const oct = rows.filter((r) => r.day === "2026-10-31");
    expect(oct.map((r) => r.account).sort()).toEqual(["Bank", "Cash", "Other"]);
    const cash = oct.find((r) => r.account === "Cash");
    expect(cash).toMatchObject({
      book: 1300,
      statement: 1300,
      adjustment: 0,
      difference: 0,
      byId: "emp-1",
    });
  });

  it("reads approved fee lines with their fee type, and leaves out pending receipts", async () => {
    await pg.query(
      `INSERT INTO fee_charges (id, student_id, month, type_name, amount, due_date, kind, created_on, status, created_by)
       VALUES ('CH-F1', 'S-1', '2026-10', 'Tuition', 300.00, '2026-10-10', 'Regular', '2026-10-01', 'Active', 'emp-1')`,
    );
    await pg.query(
      `INSERT INTO fee_receipts (id, receipt_no, student_id, day, mode, reference, total, collected_by, collected_by_name, status, note)
       VALUES ('FR-F1', 'RC-0001', 'S-1', '2026-10-12', 'Cash', '', 300.00, 'emp-1', 'Chairman', 'Approved', ''),
              ('FR-F2', 'RC-0002', 'S-1', '2026-10-13', 'Cash', '', 50.00, 'emp-1', 'Chairman', 'Pending', '')`,
    );
    await pg.query(
      `INSERT INTO fee_receipt_lines (payment_id, invoice_id, amount) VALUES ('FR-F1', 'CH-F1', 300.00), ('FR-F2', 'CH-F1', 50.00)`,
    );
    const { listApprovedFeeLines } = await import("./finance-ledger.server");
    const lines = await listApprovedFeeLines("2026-10-01", "2026-10-31");
    expect(lines).toEqual([
      {
        receiptNo: "RC-0001",
        day: "2026-10-12",
        studentId: "S-1",
        mode: "Cash",
        typeName: "Tuition",
        amount: 300,
      },
    ]);
  });

  it("limits the cash book to a date range when asked", async () => {
    const { listCashBook } = await import("./finance-ledger.server");
    const october = await listCashBook({ from: "2026-10-01", to: "2026-10-31" });
    expect(october.map((r) => r.sourceType)).toEqual(["fee", "entry"]);
    expect(october.every((r) => r.day >= "2026-10-01" && r.day <= "2026-10-31")).toBe(true);
    expect(october.some((r) => r.sourceType === "opening")).toBe(false);
  });
});
