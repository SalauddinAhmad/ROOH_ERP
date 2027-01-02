import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Same in-memory PostgreSQL setup as finance-idempotency.server.test.ts: every committed migration
// is applied, so the real SQL, the new detail columns and the list queries run.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const actor: StaffIdentity = { employeeId: "emp-1", name: "Test Admin", role: "super_admin" };

describe("finance entries keep their detail fields on the server", () => {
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
    // Money entries accept only heads that are in the list.
    await pg.query(
      `INSERT INTO finance_heads (id, kind, name, parent, type) VALUES
         ('T-1', 'income', 'Tuition', '', 'General'), ('T-2', 'income', 'Books', '', 'Student'),
         ('T-3', 'income', 'Uniform', '', 'Student'), ('T-4', 'expense', 'Stationery', '', 'OPEX'),
         ('T-5', 'expense', 'Office', 'Stationery', 'OPEX')`,
    );
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("stores and returns campus, qty, note, received-by, sub-head, expense type and payee", async () => {
    const { createMoneyEntry, listMoneyEntries } = await import("./finance-entries.server");
    const day = (await import("./dates")).today();
    const result = await createMoneyEntry(
      {
        kind: "income",
        day,
        account: "Bank",
        head: "Tuition",
        studentId: "",
        description: "April fee",
        amount: 1500.5,
        campus: " Main Campus ",
        qty: 3,
        note: "  term 2  ",
        receivedBy: "Accounts Desk",
      },
      actor,
      "ME-detail-1",
    );
    expect(result).toEqual({ ok: true });
    const rows = await listMoneyEntries("income");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: "ME-detail-1",
      kind: "income",
      date: day,
      account: "Bank",
      head: "Tuition",
      studentId: "",
      campus: "Main Campus",
      qty: 3,
      note: "term 2",
      receivedBy: "Accounts Desk",
      subHead: "",
      expenseType: "",
      payee: "",
      amount: 1500.5,
      status: "Pending",
      byId: "emp-1",
      checkedBy: "",
    });
  });

  it("lists expenses separately from income and keeps payee and expense type", async () => {
    const { createMoneyEntry, listMoneyEntries } = await import("./finance-entries.server");
    const day = (await import("./dates")).today();
    await createMoneyEntry(
      {
        kind: "expense",
        day,
        account: "Cash",
        head: "Stationery",
        studentId: "",
        description: "Paper reams",
        amount: 250,
        subHead: "Office",
        expenseType: "OPEX",
        payee: "Star Traders",
      },
      actor,
      "ME-detail-2",
    );
    const expenses = await listMoneyEntries("expense");
    expect(expenses.map((r) => r.id)).toEqual(["ME-detail-2"]);
    expect(expenses[0]).toMatchObject({
      subHead: "Office",
      expenseType: "OPEX",
      payee: "Star Traders",
      qty: 1,
      amount: 250,
    });
    const incomes = await listMoneyEntries("income");
    expect(incomes.map((r) => r.id)).toEqual(["ME-detail-1"]);
  });

  it("gives the student record only that student's income", async () => {
    const { createMoneyEntry, listMoneyEntries } = await import("./finance-entries.server");
    const day = (await import("./dates")).today();
    const sale = { kind: "income" as const, day, account: "Cash" as const, description: "" };
    await createMoneyEntry(
      { ...sale, head: "Books", studentId: "RIS-2026-001", amount: 800 },
      actor,
      "ME-student-1",
    );
    await createMoneyEntry(
      { ...sale, head: "Uniform", studentId: "RIS-2026-002", amount: 900 },
      actor,
      "ME-student-2",
    );
    const rows = await listMoneyEntries("income", "RIS-2026-001");
    expect(rows.map((r) => [r.id, r.amount])).toEqual([["ME-student-1", 800]]);
    expect(await listMoneyEntries("expense", "RIS-2026-001")).toEqual([]);
    await pg.query(`DELETE FROM money_entries WHERE id LIKE 'ME-student-%'`);
  });

  it("rejects a non-positive quantity at the database", async () => {
    await expect(
      pg.query(
        `INSERT INTO money_entries (id, kind, day, account, head, amount, status, by_id, qty)
         VALUES ('ME-bad-qty', 'income', '2026-01-01', 'Cash', 'X', 10, 'Pending', 'emp-1', 0)`,
      ),
    ).rejects.toThrow();
  });

  it("lists transfers with their accounts and amounts", async () => {
    const { createTransfer, listTransfers } = await import("./finance-entries.server");
    const day = (await import("./dates")).today();
    await pg.query(
      `INSERT INTO finance_ledger (day, account, head, direction, amount, source_type, source_id, posted_by, approved_by)
       VALUES ('${day}', 'Bank', 'Opening', 'in', 5000, 'opening', 'OB-1', 'emp-1', 'emp-1')`,
    );
    const result = await createTransfer(
      { day, from: "Bank", to: "Cash", amount: 1000, note: "Bank to cash" },
      actor,
      "TR-detail-1",
    );
    expect(result).toEqual({ ok: true });
    const transfers = await listTransfers();
    expect(transfers).toHaveLength(1);
    expect(transfers[0]).toMatchObject({
      id: "TR-detail-1",
      from: "Bank",
      to: "Cash",
      amount: 1000,
      note: "Bank to cash",
    });
  });
});
