import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// A retried request (same idempotency key) must return success without writing a second row.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

vi.mock("./finance-controls.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./finance-controls.server")>()),
  getLatestClosedMonth: async () => null,
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const chairman: StaffIdentity = { employeeId: "emp-1", name: "Chairman", role: "super_admin" };
const accountant: StaffIdentity = {
  employeeId: "emp-2",
  name: "Accountant",
  role: "head_accountant",
};
const teacher: StaffIdentity = { employeeId: "emp-3", name: "Teacher", role: "teacher" };
const hr: StaffIdentity = { employeeId: "emp-4", name: "HR", role: "hr_admin" };

async function count(table: string, where = "true"): Promise<number> {
  const r = await pg.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`);
  return r.rows[0]!.n;
}

describe("retried money writes do not post twice", () => {
  beforeAll(async () => {
    const files = readdirSync(DRIZZLE_DIR)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const file of files) {
      await pg.exec(
        readFileSync(join(DRIZZLE_DIR, file), "utf8").split("--> statement-breakpoint").join("\n"),
      );
    }
    await pg.query(`INSERT INTO employees (employee_id, name, role) VALUES
      ('emp-1', 'Chairman', 'super_admin'),
      ('emp-2', 'Accountant', 'head_accountant'),
      ('emp-3', 'Teacher', 'teacher'),
      ('emp-4', 'HR', 'hr_admin')`);
    await pg.query(`INSERT INTO finance_ledger (day, account, head, direction, amount, source_type, source_id, posted_by, approved_by)
      VALUES ('2026-01-01', 'Cash', 'Opening balance', 'in', 100000, 'opening', 'OPEN-cash', 'emp-1', 'emp-1')`);
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("petty assign, petty line and karz repayment: same key twice writes one row each", async () => {
    const { assignPetty, addPettyLine } = await import("./finance-petty-bills.server");
    const { requestKarz, signKarz, disburseKarz, repayKarz } =
      await import("./finance-karz.server");

    const assign = { empId: "emp-3", day: "2026-02-01", assigned: 500 };
    expect(await assignPetty(assign, accountant, "PC-1", "assign-key-001")).toEqual({ ok: true });
    expect(await assignPetty(assign, accountant, "PC-2", "assign-key-001")).toEqual({ ok: true });
    expect(await count("petty_advances", "idempotency_key = 'assign-key-001'")).toBe(1);
    expect(await count("finance_ledger", "source_type = 'petty'")).toBe(1);

    const line = { day: "2026-02-02", description: "Chalk", amount: 50 };
    expect(await addPettyLine("PC-1", line, accountant, "line-key-0001")).toEqual({ ok: true });
    expect(await addPettyLine("PC-1", line, accountant, "line-key-0001")).toEqual({ ok: true });
    expect(await count("petty_lines", "idempotency_key = 'line-key-0001'")).toBe(1);

    expect(
      await requestKarz(
        {
          empId: "emp-3",
          designation: "Teacher",
          day: "2026-02-03",
          reason: "Medical",
          amount: 6000,
          months: 6,
          session: "2026-2027",
        },
        teacher,
        "KZ-1",
      ),
    ).toEqual({ ok: true });
    expect(await signKarz("KZ-1", "HR", "Approved", hr)).toEqual({ ok: true });
    expect(await signKarz("KZ-1", "Manager", "Approved", chairman)).toEqual({ ok: true });
    expect(await signKarz("KZ-1", "Super Admin", "Approved", chairman)).toEqual({ ok: true });
    expect(await disburseKarz("KZ-1", "Cash", chairman)).toEqual({ ok: true });

    expect(await repayKarz("KZ-1", 1000, accountant, "repay-key-0001")).toEqual({ ok: true });
    expect(await repayKarz("KZ-1", 1000, accountant, "repay-key-0001")).toEqual({ ok: true });
    expect(await count("karz_repayments", "idempotency_key = 'repay-key-0001'")).toBe(1);
    expect(await count("finance_ledger", "source_type = 'karz_repay'")).toBe(1);
  });

  it("a reused key with different details or another user is refused, not dropped silently", async () => {
    const { assignPetty, addPettyLine } = await import("./finance-petty-bills.server");
    const { repayKarz } = await import("./finance-karz.server");
    const { REPLAY_MISMATCH } = await import("./idempotency-rules");

    const assign = { empId: "emp-3", day: "2026-02-01", assigned: 500 };
    expect(
      await assignPetty({ ...assign, assigned: 999 }, accountant, "PC-3", "assign-key-001"),
    ).toEqual({
      ok: false,
      message: REPLAY_MISMATCH,
    });
    expect(await assignPetty(assign, chairman, "PC-4", "assign-key-001")).toEqual({
      ok: false,
      message: REPLAY_MISMATCH,
    });
    expect(await count("petty_advances", "idempotency_key = 'assign-key-001'")).toBe(1);

    const line = { day: "2026-02-02", description: "Chalk", amount: 50 };
    expect(
      await addPettyLine("PC-1", { ...line, description: "Pens" }, accountant, "line-key-0001"),
    ).toEqual({ ok: false, message: REPLAY_MISMATCH });
    expect(await count("petty_lines", "idempotency_key = 'line-key-0001'")).toBe(1);

    expect(await repayKarz("KZ-1", 2000, accountant, "repay-key-0001")).toEqual({
      ok: false,
      message: REPLAY_MISMATCH,
    });
    expect(await count("karz_repayments", "idempotency_key = 'repay-key-0001'")).toBe(1);
  });

  it("opening balance: Chairman only, and only once per account", async () => {
    const { setOpeningBalance } = await import("./finance-opening.server");
    const bank = { account: "Bank" as const, amount: 5000, asOf: "2026-01-15" };

    expect(await setOpeningBalance(bank, accountant)).toEqual({
      ok: false,
      message: "Only the Chairman may set an opening balance",
    });
    expect(await setOpeningBalance(bank, chairman)).toEqual({ ok: true });
    expect(await setOpeningBalance(bank, chairman)).toEqual({
      ok: false,
      message: "Opening balance is already set for this account",
    });
    expect(await count("finance_ledger", "source_type = 'opening' AND account = 'Bank'")).toBe(1);
  });
});
