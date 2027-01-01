import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Canteen wallet and stock on the server, on an in-memory PostgreSQL with every committed migration
// applied. Each rule is checked with concrete values. PGlite runs one connection, so the "concurrent"
// cases here prove serialised outcomes, not multi-connection lock contention (stated in the report).
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const adminA: StaffIdentity = { employeeId: "EMP-101", name: "Admin A", role: "super_admin" };
const adminB: StaffIdentity = { employeeId: "EMP-102", name: "Admin B", role: "super_admin" };
const teacher: StaffIdentity = { employeeId: "EMP-014", name: "Teacher", role: "teacher" };
const staff: StaffIdentity = { employeeId: "EMP-090", name: "Staff", role: "staff" };
const CUSTOMER = "EMP-014";

let c: typeof import("./canteen.server");

/** Reads rows from PGlite. */
const q = async <T>(sql: string) => (await pg.query<T>(sql)).rows;
const balance = async (personId = CUSTOMER) =>
  Number(
    (
      await q<{ balance: string }>(
        `SELECT balance FROM canteen_wallets WHERE person_id='${personId}'`,
      )
    )[0]?.balance ?? 0,
  );
const stock = async (itemId: string) =>
  Number(
    (await q<{ stock: number }>(`SELECT stock FROM canteen_items WHERE id='${itemId}'`))[0]?.stock,
  );
const count = async (sql: string) => Number((await q<{ n: number }>(sql))[0]?.n);

describe("canteen wallet and stock on the server", () => {
  beforeAll(async () => {
    const files = readdirSync(DRIZZLE_DIR)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const file of files) {
      const sql = readFileSync(join(DRIZZLE_DIR, file), "utf8");
      await pg.exec(sql.split("--> statement-breakpoint").join("\n"));
    }
    await pg.query(`INSERT INTO employees (employee_id, name, role, login_active) VALUES
      ('EMP-101', 'Admin A', 'super_admin', true),
      ('EMP-102', 'Admin B', 'super_admin', true),
      ('EMP-014', 'Teacher', 'teacher', true),
      ('EMP-090', 'Staff', 'staff', true)`);
    await pg.query(`INSERT INTO finance_settings (id, approval_limit) VALUES (1, 25000)`);
    c = await import("./canteen.server");
    // Every sale, top-up and refund approval needs the handling cashier's drawer to be open.
    await c.openShift({ opening: 500, idempotencyKey: "open-admin-a" }, adminA);
    await c.openShift({ opening: 500, idempotencyKey: "open-admin-b" }, adminB);
    await testDb.insert(schema.canteenItems).values([
      {
        id: "FOOD-001",
        name: "Chicken sandwich",
        category: "Snacks",
        price: "80",
        cost: "50",
        stock: 0,
        reorder: 2,
        allergens: "gluten",
        active: true,
      },
      {
        id: "FOOD-002",
        name: "Drinking water",
        category: "Drinks",
        price: "20",
        cost: "12",
        stock: 0,
        reorder: 5,
        allergens: "",
        active: true,
      },
    ]);
    c = await import("./canteen.server");
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("refuses a top-up from a user without canteen.wallet, and writes nothing", async () => {
    const res = await c.recordTopUp(
      { personId: CUSTOMER, amount: 500, reference: "RCPT-0", idempotencyKey: "topup-teacher-01" },
      teacher,
    );
    expect(res.ok).toBe(false);
    expect(await balance()).toBe(0);
  });

  it("a double-clicked top-up credits once, and a reused key with a new amount is refused", async () => {
    const first = await c.recordTopUp(
      { personId: CUSTOMER, amount: 100, reference: "RCPT-1001", idempotencyKey: "topup-key-0001" },
      adminA,
    );
    const again = await c.recordTopUp(
      { personId: CUSTOMER, amount: 100, reference: "RCPT-1001", idempotencyKey: "topup-key-0001" },
      adminA,
    );
    expect(first.ok).toBe(true);
    expect(again).toEqual({ ok: true, id: first.ok ? first.id : "", replayed: true });
    expect(await balance()).toBe(100);
    const changed = await c.recordTopUp(
      { personId: CUSTOMER, amount: 999, reference: "RCPT-1002", idempotencyKey: "topup-key-0001" },
      adminA,
    );
    expect(changed.ok).toBe(false);
    expect(await balance()).toBe(100);
  });

  it("refuses a second recharge with the same receipt reference, case-insensitively", async () => {
    const dup = await c.recordTopUp(
      { personId: CUSTOMER, amount: 300, reference: "rcpt-1001", idempotencyKey: "topup-key-0002" },
      adminA,
    );
    expect(dup).toEqual({ ok: false, message: "This recharge reference is already recorded" });
    expect(await balance()).toBe(100);
  });

  it("stock receipts are idempotent, and waste cannot take stock below zero", async () => {
    const rcv = {
      itemId: "FOOD-001",
      kind: "Receive" as const,
      qty: 5,
      ref: "GRN-1",
      idempotencyKey: "stock-key-0001",
    };
    expect((await c.recordStockMove(rcv, adminA)).ok).toBe(true);
    expect((await c.recordStockMove(rcv, adminA)).ok).toBe(true);
    expect(await stock("FOOD-001")).toBe(5);
    const waste = await c.recordStockMove(
      {
        itemId: "FOOD-001",
        kind: "Waste",
        qty: 6,
        ref: "spoiled",
        idempotencyKey: "stock-key-0002",
      },
      adminA,
    );
    expect(waste).toEqual({ ok: false, message: "Stock cannot become negative" });
    expect(await stock("FOOD-001")).toBe(5);
  });

  it("a cash sale takes stock, gives change, and a double-click sells once", async () => {
    const sale = {
      idempotencyKey: "sale-cash-0001",
      cart: [{ itemId: "FOOD-001", qty: 2 }],
      mode: "Cash" as const,
      personId: "",
      tendered: 200,
    };
    const first = await c.checkout(sale, adminA);
    const again = await c.checkout(sale, adminA);
    expect(first.ok).toBe(true);
    expect(again.ok).toBe(true);
    if (!first.ok || !first.id) throw new Error("sale failed");
    expect(again).toEqual({ ok: true, id: first.id, replayed: true });
    expect(await stock("FOOD-001")).toBe(3);
    const [row] = await q<{ total: string; change: string }>(
      `SELECT total, change FROM canteen_sales WHERE id='${first.id}'`,
    );
    expect(Number(row?.total)).toBe(160);
    expect(Number(row?.change)).toBe(40);
    expect(
      await count(
        `SELECT count(*)::int AS n FROM canteen_sales WHERE idempotency_key='sale:sale-cash-0001'`,
      ),
    ).toBe(1);
  });

  it("refuses a cash sale that does not cover the total, with no stock taken", async () => {
    const res = await c.checkout(
      {
        idempotencyKey: "sale-cash-0002",
        cart: [{ itemId: "FOOD-001", qty: 1 }],
        mode: "Cash",
        personId: "",
        tendered: 50,
      },
      adminA,
    );
    expect(res).toEqual({ ok: false, message: "Cash received must cover the total" });
    expect(await stock("FOOD-001")).toBe(3);
  });

  it("refuses a wallet sale above the balance and takes no stock or money", async () => {
    const res = await c.checkout(
      {
        idempotencyKey: "sale-wallet-0001",
        cart: [{ itemId: "FOOD-001", qty: 2 }],
        mode: "Wallet",
        personId: CUSTOMER,
        tendered: 0,
      },
      adminA,
    );
    expect(res.ok).toBe(false);
    expect(await balance()).toBe(100);
    expect(await stock("FOOD-001")).toBe(3);
  });

  it("two concurrent 80 purchases on a balance of 100 let exactly one through", async () => {
    await c.recordTopUp(
      {
        personId: CUSTOMER,
        amount: 0.01,
        reference: "RCPT-SMALL",
        idempotencyKey: "topup-key-0003",
      },
      adminA,
    );
    // Brings the balance to 100.01 so both purchases are judged against a known starting point.
    const results = await Promise.all([
      c.checkout(
        {
          idempotencyKey: "sale-race-0001",
          cart: [{ itemId: "FOOD-001", qty: 1 }],
          mode: "Wallet",
          personId: CUSTOMER,
          tendered: 0,
        },
        adminA,
      ),
      c.checkout(
        {
          idempotencyKey: "sale-race-0002",
          cart: [{ itemId: "FOOD-001", qty: 1 }],
          mode: "Wallet",
          personId: CUSTOMER,
          tendered: 0,
        },
        adminA,
      ),
    ]);
    expect(results.filter((r) => r.ok).length).toBe(1);
    expect(await balance()).toBe(20.01);
    expect(await stock("FOOD-001")).toBe(2);
  });

  it("a double-clicked wallet purchase debits once, never twice", async () => {
    await c.recordStockMove(
      {
        itemId: "FOOD-002",
        kind: "Receive",
        qty: 5,
        ref: "GRN-2",
        idempotencyKey: "stock-key-0003",
      },
      adminA,
    );
    const sale = {
      idempotencyKey: "sale-wallet-water",
      cart: [{ itemId: "FOOD-002", qty: 1 }],
      mode: "Wallet" as const,
      personId: CUSTOMER,
      tendered: 0,
    };
    expect((await c.checkout(sale, adminA)).ok).toBe(true);
    expect((await c.checkout(sale, adminA)).ok).toBe(true);
    expect(await balance()).toBe(0.01);
    expect(await stock("FOOD-002")).toBe(4);
  });

  it("a frozen wallet and a blocked item are refused until the control is lifted", async () => {
    await c.recordTopUp(
      { personId: CUSTOMER, amount: 100, reference: "RCPT-1003", idempotencyKey: "topup-key-0004" },
      adminA,
    );
    await c.setWalletControl(
      { personId: CUSTOMER, frozen: true, dailyLimit: 0, blockedItems: [] },
      adminA,
    );
    const frozen = await c.checkout(
      {
        idempotencyKey: "sale-frozen-01",
        cart: [{ itemId: "FOOD-002", qty: 1 }],
        mode: "Wallet",
        personId: CUSTOMER,
        tendered: 0,
      },
      adminA,
    );
    expect(frozen).toEqual({ ok: false, message: "This wallet is frozen" });
    await c.setWalletControl(
      { personId: CUSTOMER, frozen: false, dailyLimit: 0, blockedItems: ["FOOD-002"] },
      adminA,
    );
    const blocked = await c.checkout(
      {
        idempotencyKey: "sale-blocked-01",
        cart: [{ itemId: "FOOD-002", qty: 1 }],
        mode: "Wallet",
        personId: CUSTOMER,
        tendered: 0,
      },
      adminA,
    );
    expect(blocked).toEqual({ ok: false, message: "This customer has a blocked food item" });
    await c.setWalletControl(
      { personId: CUSTOMER, frozen: false, dailyLimit: 0, blockedItems: [] },
      adminA,
    );
    expect(await balance()).toBe(100.01);
  });

  it("a daily limit stops a wallet purchase that would pass it", async () => {
    await c.setWalletControl(
      { personId: CUSTOMER, frozen: false, dailyLimit: 100, blockedItems: [] },
      adminA,
    );
    // Spent today so far: 80 (the race sale) + 20 (the water) = 100, so any more is refused.
    const res = await c.checkout(
      {
        idempotencyKey: "sale-limit-01",
        cart: [{ itemId: "FOOD-002", qty: 1 }],
        mode: "Wallet",
        personId: CUSTOMER,
        tendered: 0,
      },
      adminA,
    );
    expect(res).toEqual({
      ok: false,
      message: "This purchase exceeds the customer's daily spending limit",
    });
    await c.setWalletControl(
      { personId: CUSTOMER, frozen: false, dailyLimit: 0, blockedItems: [] },
      adminA,
    );
  });

  it("the last unit is sold once when two tills race for it", async () => {
    await c.recordStockMove(
      {
        itemId: "FOOD-002",
        kind: "Count",
        qty: 1,
        ref: "count-1",
        idempotencyKey: "stock-key-0004",
      },
      adminA,
    );
    expect(await stock("FOOD-002")).toBe(1);
    const results = await Promise.all([
      c.checkout(
        {
          idempotencyKey: "sale-last-0001",
          cart: [{ itemId: "FOOD-002", qty: 1 }],
          mode: "Cash",
          personId: "",
          tendered: 20,
        },
        adminA,
      ),
      c.checkout(
        {
          idempotencyKey: "sale-last-0002",
          cart: [{ itemId: "FOOD-002", qty: 1 }],
          mode: "Cash",
          personId: "",
          tendered: 20,
        },
        adminB,
      ),
    ]);
    expect(results.filter((r) => r.ok).length).toBe(1);
    expect(await stock("FOOD-002")).toBe(0);
  });

  it("a user without canteen.sell cannot sell, and nothing is written", async () => {
    const res = await c.checkout(
      {
        idempotencyKey: "sale-staff-0001",
        cart: [{ itemId: "FOOD-001", qty: 1 }],
        mode: "Cash",
        personId: "",
        tendered: 80,
      },
      staff,
    );
    expect(res.ok).toBe(false);
    expect(
      await count(
        `SELECT count(*)::int AS n FROM canteen_sales WHERE idempotency_key='sale-staff-0001'`,
      ),
    ).toBe(0);
  });

  it("a refund is decided by someone else, is credited back once, and restocks", async () => {
    // FOOD-002 is at 0 after the race, so receive 2 before making a refundable sale.
    await c.recordStockMove(
      {
        itemId: "FOOD-002",
        kind: "Receive",
        qty: 2,
        ref: "GRN-3",
        idempotencyKey: "stock-key-0005",
      },
      adminA,
    );
    const paid = await c.checkout(
      {
        idempotencyKey: "sale-refund-wal",
        cart: [{ itemId: "FOOD-002", qty: 1 }],
        mode: "Wallet",
        personId: CUSTOMER,
        tendered: 0,
      },
      adminA,
    );
    if (!paid.ok || !paid.id) throw new Error("setup sale failed");
    const before = await balance();
    const stockBefore = await stock("FOOD-002");
    const req = await c.requestRefund(
      { saleId: paid.id, reason: "Wrong item", restock: true },
      adminA,
    );
    if (!req.ok || !req.id) throw new Error("request failed");
    expect(await c.decideRefund({ refundId: req.id, decision: "Approve" }, adminA)).toEqual({
      ok: false,
      message: "Another authorised employee must decide this refund",
    });
    expect((await c.decideRefund({ refundId: req.id, decision: "Approve" }, adminB)).ok).toBe(true);
    expect(await balance()).toBe(before + 20);
    expect(await stock("FOOD-002")).toBe(stockBefore + 1);
    // The same decider repeating the same decision is answered, and nothing moves a second time.
    expect(await c.decideRefund({ refundId: req.id, decision: "Approve" }, adminB)).toEqual({
      ok: true,
      id: req.id,
      replayed: true,
    });
    expect(await c.decideRefund({ refundId: req.id, decision: "Reject" }, adminB)).toEqual({
      ok: false,
      message: "Refund is no longer pending",
    });
    expect(await balance()).toBe(before + 20);
    expect(await stock("FOOD-002")).toBe(stockBefore + 1);
    expect(
      (await c.requestRefund({ saleId: paid.id, reason: "again", restock: false }, adminA)).ok,
    ).toBe(false);
  });

  it("a rejected refund changes no money and no stock", async () => {
    const paid = await c.checkout(
      {
        idempotencyKey: "sale-reject-src",
        cart: [{ itemId: "FOOD-002", qty: 1 }],
        mode: "Cash",
        personId: "",
        tendered: 20,
      },
      adminA,
    );
    if (!paid.ok || !paid.id) throw new Error("setup sale failed");
    const req = await c.requestRefund(
      { saleId: paid.id, reason: "Changed mind", restock: true },
      adminA,
    );
    if (!req.ok || !req.id) throw new Error("request failed");
    const stockBefore = await stock("FOOD-002");
    expect((await c.decideRefund({ refundId: req.id, decision: "Reject" }, adminB)).ok).toBe(true);
    expect(await stock("FOOD-002")).toBe(stockBefore);
    expect(
      (
        await q<{ refunded: boolean }>(`SELECT refunded FROM canteen_sales WHERE id='${paid.id}'`)
      )[0]?.refunded,
    ).toBe(false);
  });

  it("the database refuses edits to the ledger, negative balances and negative stock", async () => {
    await expect(
      pg.query(`UPDATE canteen_wallet_entries SET amount = 1 WHERE id IS NOT NULL`),
    ).rejects.toThrow();
    await expect(pg.query(`DELETE FROM canteen_stock_moves`)).rejects.toThrow();
    await expect(
      pg.query(`UPDATE canteen_wallets SET balance = -1 WHERE person_id='${CUSTOMER}'`),
    ).rejects.toThrow();
    await expect(
      pg.query(`UPDATE canteen_items SET stock = -1 WHERE id='FOOD-001'`),
    ).rejects.toThrow();
  });

  it("every write leaves an audit row", async () => {
    expect(
      await count(`SELECT count(*)::int AS n FROM audit_log WHERE entity='canteen_sales'`),
    ).toBeGreaterThan(0);
    expect(
      await count(`SELECT count(*)::int AS n FROM audit_log WHERE action='canteen.topup'`),
    ).toBeGreaterThan(0);
    expect(
      await count(`SELECT count(*)::int AS n FROM audit_log WHERE action='canteen.refund_approve'`),
    ).toBe(1);
  });

  it("a closed month stops new sales and top-ups, checked last", async () => {
    const month = new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 7);
    await pg.query(`INSERT INTO closed_periods (month, closed_by) VALUES ('${month}', 'EMP-101')`);
    const sale = await c.checkout(
      {
        idempotencyKey: "sale-closed-01",
        cart: [{ itemId: "FOOD-002", qty: 1 }],
        mode: "Cash",
        personId: "",
        tendered: 20,
      },
      adminA,
    );
    expect(sale).toEqual({ ok: false, message: "This accounting period is closed" });
    const topup = await c.recordTopUp(
      {
        personId: CUSTOMER,
        amount: 10,
        reference: "RCPT-CLOSED",
        idempotencyKey: "topup-closed-01",
      },
      adminA,
    );
    expect(topup).toEqual({ ok: false, message: "This accounting period is closed" });
  });

  // These use their own item and the next month, after the closed-month case above.
  it("creates a menu item with no stock, and a repeat of it returns the same item", async () => {
    const input = {
      name: "Vegetable roll",
      category: "Snacks",
      price: 40,
      cost: 25,
      reorder: 5,
      allergens: "",
      active: true,
    };
    const first = await c.saveMenuItem(input, adminA);
    const again = await c.saveMenuItem(input, adminA);
    expect(first.ok).toBe(true);
    expect(again.ok && again.replayed).toBe(true);
    if (first.ok && again.ok) expect(again.id).toBe(first.id);
    expect(
      await count(`SELECT count(*)::int AS n FROM canteen_items WHERE name='Vegetable roll'`),
    ).toBe(1);
    expect(await stock(first.ok ? (first.id ?? "") : "")).toBe(0);
    const clash = await c.saveMenuItem({ ...input, price: 45 }, adminA);
    expect(clash.ok).toBe(false);
  });

  it("refuses a menu item from a user without canteen.stock, and a zero price", async () => {
    const input = {
      name: "Juice",
      category: "Drinks",
      price: 30,
      cost: 20,
      reorder: 0,
      allergens: "",
      active: true,
    };
    expect((await c.saveMenuItem(input, teacher)).ok).toBe(false);
    expect((await c.saveMenuItem({ ...input, price: 0 }, adminA)).ok).toBe(false);
    expect(await count(`SELECT count(*)::int AS n FROM canteen_items WHERE name='Juice'`)).toBe(0);
  });

  it("gives the canteen screens the server's stock and balances, and nothing to a teacher", async () => {
    const view = await c.loadCanteen(adminA);
    expect(view.ok).toBe(true);
    if (!view.ok) return;
    const item = view.items.find((i) => i.id === "FOOD-001");
    expect(item?.stock).toBe(await stock("FOOD-001"));
    const wallet = view.wallets.find((w) => w.personId === CUSTOMER);
    expect(wallet?.balance).toBe(await balance());
    expect((await c.loadCanteen(teacher)).ok).toBe(false);
  });
});
