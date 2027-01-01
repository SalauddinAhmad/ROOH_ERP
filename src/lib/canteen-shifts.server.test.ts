import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Cash shifts and the settlement hand-off on an in-memory PostgreSQL with every committed migration
// applied. PGlite runs one connection, so repeat requests are proved as serialised outcomes.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

// Lets a test take one permission away, to prove the check that asks for it.
const withheld = vi.hoisted(() => new Set<string>());
vi.mock("./hr-store", async (original) => {
  const real = await original<typeof import("./hr-store")>();
  return {
    ...real,
    serverPermsOf: (role: string) => real.serverPermsOf(role).filter((x) => !withheld.has(x)),
  };
});

const admin = (employeeId: string): StaffIdentity => ({
  employeeId,
  name: employeeId,
  role: "super_admin",
});
const cashier = admin("EMP-101");
const checker = admin("EMP-102");
const third = admin("EMP-103");
const teacher: StaffIdentity = { employeeId: "EMP-014", name: "Teacher", role: "teacher" };

let c: typeof import("./canteen.server");
let f: typeof import("./finance-entries.server");

const q = async <T>(sql: string) => (await pg.query<T>(sql)).rows;
const count = async (sql: string) => Number((await q<{ n: number }>(sql))[0]?.n);
const idOf = (r: { ok: boolean; id?: string; message?: string }) => {
  if (!r.ok || !r.id) throw new Error(`expected success, got ${r.message}`);
  return r.id;
};
const cashSale = (key: string, who: StaffIdentity) =>
  c.checkout(
    {
      idempotencyKey: key,
      cart: [{ itemId: "FOOD-001", qty: 1 }],
      mode: "Cash",
      personId: "",
      tendered: 100,
    },
    who,
  );
const topUp = (key: string, amount: number, who: StaffIdentity) =>
  c.recordTopUp({ personId: "EMP-014", amount, reference: `ref-${key}`, idempotencyKey: key }, who);

let shiftId = "";
let cashSaleId = "";

describe("canteen cash shifts on the server", () => {
  beforeAll(async () => {
    const dir = join(process.cwd(), "drizzle");
    for (const file of readdirSync(dir)
      .filter((x) => /^\d{4}_.*\.sql$/.test(x))
      .sort()) {
      const text = readFileSync(join(dir, file), "utf8");
      await pg.exec(text.split("--> statement-breakpoint").join("\n"));
    }
    await pg.query(`INSERT INTO employees (employee_id, name, role, login_active) VALUES
      ('EMP-101', 'Cashier', 'super_admin', true),
      ('EMP-102', 'Checker', 'super_admin', true),
      ('EMP-103', 'Third', 'super_admin', true),
      ('EMP-014', 'Teacher', 'teacher', true)`);
    await pg.query(`INSERT INTO finance_settings (id, approval_limit) VALUES (1, 25000)`);
    await testDb.insert(schema.canteenItems).values({
      id: "FOOD-001",
      name: "Chicken sandwich",
      category: "Snacks",
      price: "80",
      cost: "50",
      stock: 20,
    });
    c = await import("./canteen.server");
    f = await import("./finance-entries.server");
  }, 120_000);

  afterAll(async () => {
    await pg.close();
  });

  it("refuses a cash sale and a cash top-up while no shift is open, and writes nothing", async () => {
    expect(await cashSale("sale-closed-1", cashier)).toEqual({
      ok: false,
      message: "Open your cash shift first",
    });
    expect(await topUp("topup-closed", 100, cashier)).toEqual({
      ok: false,
      message: "Open your cash shift first",
    });
    expect(await count("SELECT count(*)::int AS n FROM canteen_sales")).toBe(0);
    expect(await count("SELECT count(*)::int AS n FROM canteen_wallet_entries")).toBe(0);
    expect(await count("SELECT stock::int AS n FROM canteen_items WHERE id='FOOD-001'")).toBe(20);
  });

  it("opens one shift per cashier and replays a double click", async () => {
    const input = { opening: 100, idempotencyKey: "open-shift-1" };
    shiftId = idOf(await c.openShift(input, cashier));
    expect(await c.openShift(input, cashier)).toEqual({ ok: true, id: shiftId, replayed: true });
    expect(await c.openShift({ opening: 5, idempotencyKey: "open-shift-2" }, cashier)).toEqual({
      ok: false,
      message: "You already have an open shift",
    });
    expect((await c.openShift({ opening: 5, idempotencyKey: "open-teach" }, teacher)).ok).toBe(
      false,
    );
    expect(
      await c.openShift({ opening: 999, idempotencyKey: "open-shift-1" }, cashier),
    ).toMatchObject({ ok: false });
    expect(await c.openShift(input, checker)).toMatchObject({ ok: false });
    expect(await count("SELECT count(*)::int AS n FROM canteen_shifts")).toBe(1);
    expect(
      await count("SELECT count(*)::int AS n FROM audit_log WHERE action='canteen.shift_open'"),
    ).toBe(1);
  });

  it("puts sales and top-ups in the drawer and computes expected cash on the server", async () => {
    cashSaleId = idOf(await cashSale("sale-open-0001", cashier));
    expect(await cashSale("sale-open-0001", cashier)).toMatchObject({ replayed: true });
    idOf(await topUp("topup-open-1", 200, cashier));
    expect(
      await count(`SELECT count(*)::int AS n FROM canteen_sales WHERE shift_id='${shiftId}'`),
    ).toBe(1);
  });

  it("closes with a difference only when it is explained, and replays a double click", async () => {
    // Opening 100 + sale 80 + top-up 200 = 380 expected; 370 counted.
    const input = { shiftId, counted: 370, note: "", idempotencyKey: "close-shift-1" };
    expect(await c.closeShift(input, cashier)).toEqual({
      ok: false,
      message: "Explain the cash difference before closing",
    });
    expect((await c.closeShift({ ...input, note: "x" }, checker)).ok).toBe(false);
    const closed = { ...input, note: "10 taka short" };
    expect(await c.closeShift(closed, cashier)).toEqual({ ok: true, id: shiftId });
    expect(await c.closeShift(closed, cashier)).toEqual({ ok: true, id: shiftId, replayed: true });
    const [row] = await q<{ expected: string; difference: string }>(
      `SELECT expected, difference FROM canteen_shifts WHERE id='${shiftId}'`,
    );
    expect(Number(row?.expected)).toBe(380);
    expect(Number(row?.difference)).toBe(-10);
    expect(
      await count("SELECT count(*)::int AS n FROM audit_log WHERE action='canteen.shift_close'"),
    ).toBe(1);
    expect((await cashSale("sale-after-close", cashier)).ok).toBe(false);
    expect(
      await c.submitSettlement({ shiftId, idempotencyKey: "settle-short-1" }, cashier),
    ).toEqual({ ok: false, message: "Reconcile the cash difference before settlement" });
  });

  it("keeps a closed shift's figures final and never deletes a shift", async () => {
    await expect(
      pg.query(`UPDATE canteen_shifts SET counted = 380, difference = 0 WHERE id='${shiftId}'`),
    ).rejects.toThrow();
    await expect(pg.query(`DELETE FROM canteen_shifts WHERE id='${shiftId}'`)).rejects.toThrow();
    // A closed row with missing figures is refused, not passed as unknown.
    await expect(
      pg.query(`INSERT INTO canteen_shifts (id, cashier_id, opening, open_key, closed_at, expected)
        VALUES ('BAD', 'EMP-103', 0, 'bad-key', now(), 100)`),
    ).rejects.toThrow();
  });

  it("refuses a cash refund the drawer cannot pay, and one without a shift", async () => {
    const refundId = idOf(
      await c.requestRefund({ saleId: cashSaleId, reason: "Wrong", restock: false }, cashier),
    );
    const approve = { refundId, decision: "Approve" as const };
    expect(await c.decideRefund(approve, checker)).toEqual({
      ok: false,
      message: "Open your shift to process a refund",
    });
    const drawer = idOf(
      await c.openShift({ opening: 50, idempotencyKey: "open-checker-1" }, checker),
    );
    expect(await c.decideRefund(approve, checker)).toEqual({
      ok: false,
      message: "Not enough cash in the refund shift",
    });
    expect(await count(`SELECT count(*)::int AS n FROM canteen_sales WHERE refunded`)).toBe(0);
    idOf(
      await c.closeShift(
        { shiftId: drawer, counted: 50, note: "", idempotencyKey: "close-ck-1" },
        checker,
      ),
    );
    const enough = idOf(
      await c.openShift({ opening: 80, idempotencyKey: "open-checker-2" }, checker),
    );
    expect((await c.decideRefund(approve, checker)).ok).toBe(true);
    expect(await c.decideRefund(approve, checker)).toMatchObject({ replayed: true });
    // 80 opening - 80 paid back.
    idOf(
      await c.closeShift(
        { shiftId: enough, counted: 0, note: "", idempotencyKey: "close-ck-2" },
        checker,
      ),
    );
    const [row] = await q<{ expected: string }>(
      `SELECT expected FROM canteen_shifts WHERE id='${enough}'`,
    );
    expect(Number(row?.expected)).toBe(0);
  });

  it("refuses a wallet sale and a wallet refund without a shift too", async () => {
    idOf(await c.openShift({ opening: 0, idempotencyKey: "open-wallet-1" }, third));
    idOf(await topUp("topup-wallet", 100, third));
    const sale = {
      cart: [{ itemId: "FOOD-001", qty: 1 }],
      mode: "Wallet" as const,
      personId: "EMP-014",
      tendered: 0,
    };
    const paid = idOf(await c.checkout({ ...sale, idempotencyKey: "sale-wallet-001" }, third));
    const refundId = idOf(
      await c.requestRefund({ saleId: paid, reason: "Wrong", restock: false }, third),
    );
    // checker has no open drawer at this point.
    expect(await c.checkout({ ...sale, idempotencyKey: "sale-wallet-002" }, checker)).toEqual({
      ok: false,
      message: "Open your cash shift first",
    });
    expect(await c.decideRefund({ refundId, decision: "Approve" }, checker)).toEqual({
      ok: false,
      message: "Open your shift to process a refund",
    });
    expect((await c.decideRefund({ refundId, decision: "Reject" }, checker)).ok).toBe(true);
  });

  it("refuses to close against an expected amount that is out of date", async () => {
    const id = idOf(await c.openShift({ opening: 10, idempotencyKey: "open-stale-1" }, checker));
    idOf(await cashSale("sale-stale-0001", checker));
    const input = { shiftId: id, counted: 10, note: "typed early", idempotencyKey: "close-stale" };
    expect((await c.closeShift({ ...input, seenExpected: 10 }, checker)).ok).toBe(false);
    idOf(await c.closeShift({ ...input, counted: 90, note: "", seenExpected: 90 }, checker));
  });

  it("hands a balanced shift to Accounts as one Pending entry and posts nothing", async () => {
    const id = idOf(await c.openShift({ opening: 100, idempotencyKey: "open-settle" }, cashier));
    idOf(await cashSale("sale-settle-001", cashier));
    idOf(await topUp("topup-settle", 20, cashier));
    const input = { shiftId: id, idempotencyKey: "settle-key-1" };
    expect((await c.submitSettlement(input, checker)).ok).toBe(false);
    idOf(
      await c.closeShift(
        { shiftId: id, counted: 200, note: "", idempotencyKey: "close-settle" },
        cashier,
      ),
    );
    expect((await c.submitSettlement(input, teacher)).ok).toBe(false);
    // Another cashier's takings need both office permissions, not canteen.settle alone.
    for (const missing of ["finance.entry", "canteen.reports"]) {
      withheld.add(missing);
      expect(await c.submitSettlement(input, third)).toEqual({
        ok: false,
        message: "You can hand over only your own shift",
      });
      withheld.clear();
    }
    const entry = idOf(await c.submitSettlement(input, third));
    expect(await c.submitSettlement(input, third)).toEqual({ ok: true, id: entry, replayed: true });
    expect(
      (await c.submitSettlement({ shiftId: id, idempotencyKey: "settle-key-2" }, third)).ok,
    ).toBe(false);
    const rows = await q<{ status: string; amount: string; by_id: string }>(
      "SELECT status, amount, by_id FROM money_entries",
    );
    // Net takings 80 + 20; the 100 float stays with the cashier.
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("Pending");
    expect(Number(rows[0]?.amount)).toBe(100);
    expect(rows[0]?.by_id).toBe("EMP-103");
    expect(await count("SELECT count(*)::int AS n FROM finance_ledger")).toBe(0);
    expect(
      await count(
        "SELECT count(*)::int AS n FROM audit_log WHERE action='canteen.settlement_submit'",
      ),
    ).toBe(1);
  });

  it("lets neither the submitter nor the cashier approve, then follows Finance's decision", async () => {
    const [entry] = await q<{ id: string }>("SELECT id FROM money_entries");
    const id = entry?.id ?? "";
    expect((await f.decideMoneyEntry(id, "Approved", third)).ok).toBe(false);
    expect(await f.decideMoneyEntry(id, "Approved", cashier)).toEqual({
      ok: false,
      message: "This is cash from your own shift — another person must approve it",
    });
    expect((await f.decideMoneyEntry(id, "Rejected", cashier)).ok).toBe(false);
    expect((await f.decideMoneyEntry(id, "Rejected", checker)).ok).toBe(true);
    // The first key must not report success once Accounts has said no.
    const [sent] = await q<{ id: string }>(
      "SELECT id FROM canteen_shifts WHERE settlement_ref IS NOT NULL",
    );
    expect(
      (await c.submitSettlement({ shiftId: sent?.id ?? "", idempotencyKey: "settle-key-1" }, third))
        .ok,
    ).toBe(false);
    const status = async () =>
      (
        await q<{ settlement_status: string }>(
          `SELECT settlement_status FROM canteen_shifts WHERE settlement_ref IS NOT NULL`,
        )
      )[0]?.settlement_status;
    expect(await status()).toBe("Rejected");
    // A rejected hand-over can be sent again, as a new Pending entry.
    const [shift] = await q<{ id: string }>(
      "SELECT id FROM canteen_shifts WHERE settlement_ref IS NOT NULL",
    );
    const again = idOf(
      await c.submitSettlement({ shiftId: shift?.id ?? "", idempotencyKey: "settle-key-3" }, third),
    );
    expect((await f.decideMoneyEntry(again, "Approved", checker)).ok).toBe(true);
    expect(await status()).toBe("Approved");
    expect(await count("SELECT count(*)::int AS n FROM finance_ledger")).toBe(1);
  });

  it("shows a cashier only their own drawers unless they hold canteen.reports", async () => {
    const all = await c.loadCanteen(cashier);
    const total = await count("SELECT count(*)::int AS n FROM canteen_shifts");
    expect(all.ok && all.shifts.length).toBe(total);
    withheld.add("canteen.reports");
    const own = await c.loadCanteen(cashier);
    withheld.clear();
    expect(own.ok && own.shifts.every((x) => x.cashierId === "EMP-101")).toBe(true);
    expect(own.ok && own.shifts.length).toBeLessThan(total);
  });
});
