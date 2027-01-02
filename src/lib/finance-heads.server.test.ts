import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// In-memory PostgreSQL (PGlite) with every committed migration, so the seeded heads and the real
// checks run.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });
vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const admin: StaffIdentity = { employeeId: "emp-1", name: "Admin", role: "super_admin" };
const teacher: StaffIdentity = { employeeId: "emp-2", name: "Teacher", role: "teacher" };

const heads = () => import("./finance-heads.server");
const entries = () => import("./finance-entries.server");
const today = async () => (await import("./dates")).today();

const money = async (id: string, kind: "income" | "expense", head: string, subHead = "") =>
  (await entries()).createMoneyEntry(
    {
      kind,
      day: await today(),
      account: "Cash",
      head,
      subHead,
      studentId: "",
      description: "",
      amount: 100,
    },
    admin,
    id,
  );
const REFUSED = (kind: string) => ({
  ok: false,
  message: `This ${kind} head is not in the list or is switched off. Choose an active head.`,
});
const count = async (sql: string) => (await pg.query<{ n: number }>(sql)).rows[0]!.n;

describe("income and expense heads on the server", () => {
  beforeAll(async () => {
    const dir = join(process.cwd(), "drizzle");
    for (const file of readdirSync(dir)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort())
      await pg.exec(
        readFileSync(join(dir, file), "utf8").split("--> statement-breakpoint").join("\n"),
      );
    await pg.query(
      `INSERT INTO employees (employee_id, name, role) VALUES ('emp-1', 'Admin', 'super_admin'), ('emp-2', 'Teacher', 'teacher')`,
    );
  }, 60_000);
  afterAll(async () => void (await pg.close()));

  it("starts with the school's 8 income and 8 expense heads", async () => {
    const list = await (await heads()).listFinanceHeads();
    expect(list.income.map((h) => h.name)).toEqual([
      "Diary",
      "Copies",
      "School Cap",
      "ID Card",
      "Parent Card",
      "Donation",
      "Hall Rent",
      "Scrap Sale",
    ]);
    expect(list.income[0]).toMatchObject({ type: "Student", price: 150, active: true });
    expect(list.expense).toHaveLength(8);
    expect(list.expense[6]).toMatchObject({ name: "Electricity", parent: "Utility Bills" });
  });

  it("adds a head once, with an audit row, and only with finance.entry", async () => {
    const { addFinanceHead } = await heads();
    const head = { kind: "income" as const, name: "Bus Card", parent: "", type: "Student" };
    expect((await addFinanceHead({ ...head, price: 120 }, teacher, "H-0")).ok).toBe(false);
    expect(await addFinanceHead({ ...head, price: 120 }, admin, "H-1")).toEqual({ ok: true });
    expect(await addFinanceHead({ ...head, name: "bus card", price: 5 }, admin, "H-2")).toEqual({
      ok: false,
      message: "This income head already exists",
    });
    expect(await count(`SELECT count(*)::int n FROM audit_log WHERE entity_id = 'H-1'`)).toBe(1);
  });

  it("puts a sub-head only under an active expense head", async () => {
    const { addFinanceHead } = await heads();
    const sub = { kind: "expense" as const, name: "Water", type: "OPEX", price: 0 };
    expect((await addFinanceHead({ ...sub, parent: "Nothing" }, admin, "H-3")).ok).toBe(false);
    expect(await addFinanceHead({ ...sub, parent: "utility bills" }, admin, "H-4")).toEqual({
      ok: true,
    });
    expect(
      await count(`SELECT count(*)::int n FROM finance_heads WHERE id = 'H-4'
      AND parent = 'Utility Bills'`),
    ).toBe(1);
  });

  it("refuses unknown, other-kind and switched-off heads on a money entry", async () => {
    const { setFinanceHeadActive } = await heads();
    expect(await money("ME-1", "income", "Tuition")).toEqual(REFUSED("income"));
    expect(await money("ME-2", "expense", "Donation")).toEqual(REFUSED("expense"));
    expect(await money("ME-3", "income", "donation")).toEqual({ ok: true });
    expect(await money("ME-4", "expense", "Utility Bills", "Internet")).toEqual({ ok: true });
    expect(await money("ME-5", "expense", "Asset Purchase", "Internet")).toEqual(
      REFUSED("expense"),
    );
    expect((await setFinanceHeadActive("FH-I06", false, teacher)).ok).toBe(false);
    expect(await setFinanceHeadActive("FH-I06", false, admin)).toEqual({ ok: true });
    // The same state again changes nothing and writes no second audit row.
    expect(await setFinanceHeadActive("FH-I06", false, admin)).toEqual({ ok: true });
    expect(await money("ME-6", "income", "Donation")).toEqual(REFUSED("income"));
    expect(await count(`SELECT count(*)::int n FROM audit_log WHERE entity_id = 'FH-I06'`)).toBe(1);
    expect(await count(`SELECT count(*)::int n FROM money_entries`)).toBe(2);
    // The stored name is the list's spelling.
    expect(await count(`SELECT count(*)::int n FROM money_entries WHERE head = 'Donation'`)).toBe(
      1,
    );
  });

  it("accepts a bill head only from the active expense list", async () => {
    const { addBill } = await import("./finance-petty-bills.server");
    const bill = {
      poNo: "",
      supplier: "Star Traders",
      contact: "",
      day: await today(),
      amount: 500,
      notes: "",
      summary: "",
      file: null,
    };
    const bad = await addBill({ ...bill, billNo: "B-1", head: "Anything" }, admin, "BL-1");
    expect(bad.ok).toBe(false);
    const good = { ...bill, billNo: "B-2", head: "utility bills / electricity" };
    expect((await addBill(good, admin, "BL-2")).ok).toBe(true);
    expect((await addBill({ ...bill, billNo: "B-3", head: "" }, admin, "BL-3")).ok).toBe(true);
    expect(
      await count(`SELECT count(*)::int n FROM bills WHERE head = 'Utility Bills / Electricity'`),
    ).toBe(1);
  });

  it("moves money once when a transfer is sent twice with one key", async () => {
    const { createTransfer } = await entries();
    await pg.query(
      `INSERT INTO finance_ledger (day, account, head, direction, amount, source_type, source_id, posted_by, approved_by)
       VALUES ('2026-01-01', 'Cash', 'Opening balance', 'in', 1000, 'opening', 'Cash', 'emp-1', 'emp-1')`,
    );
    const move = {
      day: await today(),
      from: "Cash" as const,
      to: "Bank" as const,
      amount: 600,
      note: "",
      idempotencyKey: "transfer-key-01",
    };
    expect(await createTransfer(move, admin, "TR-1")).toEqual({ ok: true });
    expect(await createTransfer(move, admin, "TR-2")).toEqual({ ok: true });
    expect(await count(`SELECT count(*)::int n FROM transfer_entries`)).toBe(1);
    expect(
      await count(`SELECT count(*)::int n FROM finance_ledger WHERE source_type = 'transfer'`),
    ).toBe(2);
  });

  it("lists closed months newest first", async () => {
    const { listClosedMonths } = await import("./finance-month-close.server");
    await pg.query(
      `INSERT INTO closed_periods (month, closed_by) VALUES ('2025-11', 'emp-1'), ('2025-12', 'emp-1')`,
    );
    expect(await listClosedMonths()).toEqual(["2025-12", "2025-11"]);
  });
});
