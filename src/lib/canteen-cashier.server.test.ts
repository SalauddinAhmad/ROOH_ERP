import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { isRole, serverPermsOf, type Permission } from "./hr-store";

// What a canteen cashier may and may not do, on the server, with every committed migration applied.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const who = (employeeId: string, role: string): StaffIdentity => ({
  employeeId,
  name: employeeId,
  role,
});
const cashier = who("CSH-001", "canteen_cashier");
const other = who("CSH-002", "canteen_cashier");
const admin = who("EMP-101", "super_admin");
const REFUSED = { ok: false, message: "You do not have permission for this canteen action" };

let c: typeof import("./canteen.server");
let f: typeof import("./finance-entries.server");
let auth: typeof import("./auth.server");

const q = async <T>(sql: string) => (await pg.query<T>(sql)).rows;
const count = async (sql: string) => Number((await q<{ n: number }>(sql))[0]?.n);
const idOf = (r: { ok: boolean; id?: string; message?: string }) => {
  if (!r.ok || !r.id) throw new Error(`expected success, got ${r.message}`);
  return r.id;
};

let shiftId = "";
let otherShiftId = "";
let saleId = "";
let refundId = "";

describe("canteen cashier role", () => {
  beforeAll(async () => {
    const dir = join(process.cwd(), "drizzle");
    for (const file of readdirSync(dir)
      .filter((x) => /^\d{4}_.*\.sql$/.test(x))
      .sort()) {
      const text = readFileSync(join(dir, file), "utf8");
      await pg.exec(text.split("--> statement-breakpoint").join("\n"));
    }
    await pg.query(`INSERT INTO employees (employee_id, name, role, login_active) VALUES
      ('CSH-001', 'Cashier', 'canteen_cashier', true),
      ('CSH-002', 'Other cashier', 'canteen_cashier', true),
      ('EMP-101', 'Admin', 'super_admin', true),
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
    auth = await import("./auth.server");
  }, 120_000);

  afterAll(async () => {
    await pg.close();
  });

  it("holds exactly the counter permissions", () => {
    expect(isRole("canteen_cashier")).toBe(true);
    expect(serverPermsOf("canteen_cashier")).toEqual([
      "module.canteen",
      "canteen.sell",
      "canteen.topup",
      "canteen.settle",
    ]);
  });

  it("is let through requireStaff for counter work only", async () => {
    const hash = await auth.hashPassword("counter-test-pass-1");
    await pg.query(`UPDATE employees SET password_hash = $1 WHERE employee_id = 'CSH-001'`, [hash]);
    const login = await auth.staffLogin("CSH-001", "counter-test-pass-1", null, null);
    if (login.status !== "ok") throw new Error("login failed");
    const gate = async (perm: Permission) => (await auth.checkStaff(login.token, perm)).ok;
    expect(await gate("canteen.sell")).toBe(true);
    for (const perm of [
      "finance.approve",
      "finance.entry",
      "finance.close",
      "module.finance",
      "canteen.refund",
      "canteen.reports",
      "canteen.wallet",
      "canteen.stock",
      "roles.manage",
      "staff.manage",
      "staff.view",
      "students.view",
      "module.settings",
      "fees.collect",
    ] as Permission[]) {
      expect([perm, await gate(perm)]).toEqual([perm, false]);
    }
  });

  it("opens a shift, tops up a wallet and sells", async () => {
    shiftId = idOf(await c.openShift({ opening: 100, idempotencyKey: "csh-open-01" }, cashier));
    otherShiftId = idOf(await c.openShift({ opening: 100, idempotencyKey: "csh-open-02" }, other));
    idOf(
      await c.recordTopUp(
        { personId: "EMP-014", amount: 50, reference: "R-1", idempotencyKey: "csh-topup-1" },
        cashier,
      ),
    );
    saleId = idOf(
      await c.checkout(
        {
          idempotencyKey: "csh-sale-001",
          cart: [{ itemId: "FOOD-001", qty: 1 }],
          mode: "Cash",
          personId: "",
          tendered: 100,
        },
        cashier,
      ),
    );
    refundId = idOf(
      await c.requestRefund({ saleId, reason: "Wrong item", restock: false }, cashier),
    );
  });

  it("cannot credit their own wallet; a colleague can do it for them", async () => {
    const own = { personId: "csh-001", amount: 5000, reference: "OWN-1" };
    expect(await c.recordTopUp({ ...own, idempotencyKey: "csh-self-001" }, cashier)).toEqual({
      ok: false,
      message: "Another person must top up your own wallet",
    });
    expect(
      await count(
        "SELECT count(*)::int AS n FROM canteen_wallet_entries WHERE person_id='CSH-001'",
      ),
    ).toBe(0);
    idOf(await c.recordTopUp({ ...own, idempotencyKey: "csh-peer-001", amount: 10 }, other));
  });

  it("gets the counter's customer list with ID, name and kind only", async () => {
    await pg.query(`INSERT INTO students (student_id, name, guardian_phone, status) VALUES
      ('STU-001', 'Amina', '01700000000', 'active'), ('STU-002', 'Left', '', 'inactive')`);
    const view = await c.loadCanteen(cashier);
    if (!view.ok) throw new Error(view.message);
    expect(view.customers.find((x) => x.id === "STU-001")).toEqual({
      id: "STU-001",
      name: "Amina",
      kind: "Student",
    });
    expect(view.customers.some((x) => x.id === "STU-002")).toBe(false);
    expect((await c.loadCanteen(who("EMP-014", "teacher"))).ok).toBe(false);
  });

  it("cannot change wallet controls, stock or the menu", async () => {
    expect(
      await c.setWalletControl(
        { personId: "EMP-014", frozen: false, dailyLimit: 9999, blockedItems: [] },
        cashier,
      ),
    ).toEqual(REFUSED);
    expect(
      await c.recordStockMove(
        { itemId: "FOOD-001", kind: "Count", qty: 0, ref: "x", idempotencyKey: "csh-stock-1" },
        cashier,
      ),
    ).toEqual(REFUSED);
    expect(
      await c.saveMenuItem(
        {
          id: "FOOD-001",
          name: "Chicken sandwich",
          category: "Snacks",
          price: 1,
          cost: 0,
          reorder: 0,
          allergens: "",
          active: true,
        },
        cashier,
      ),
    ).toEqual(REFUSED);
  });

  it("cannot approve or reject any refund", async () => {
    for (const actor of [cashier, other]) {
      expect(await c.decideRefund({ refundId, decision: "Approve" }, actor)).toEqual(REFUSED);
      expect(await c.decideRefund({ refundId, decision: "Reject" }, actor)).toEqual(REFUSED);
    }
    expect(await count("SELECT count(*)::int AS n FROM canteen_sales WHERE refunded")).toBe(0);
  });

  it("closes and hands over only their own shift", async () => {
    const close = { counted: 100, note: "", idempotencyKey: "csh-close-x" };
    expect((await c.closeShift({ ...close, shiftId: otherShiftId }, cashier)).ok).toBe(false);
    // The other drawer holds its float and the 10 it took for a colleague.
    idOf(await c.closeShift({ ...close, counted: 110, shiftId: otherShiftId }, other));
    // 100 float + 50 top-up + 80 sale.
    idOf(
      await c.closeShift(
        { shiftId, counted: 230, note: "", idempotencyKey: "csh-close-1" },
        cashier,
      ),
    );
    expect(
      await c.submitSettlement({ shiftId: otherShiftId, idempotencyKey: "csh-settle-x" }, cashier),
    ).toEqual({ ok: false, message: "You can hand over only your own shift" });
    idOf(await c.submitSettlement({ shiftId, idempotencyKey: "csh-settle-1" }, cashier));
    const rows = await q<{ status: string; amount: string; by_id: string }>(
      "SELECT status, amount, by_id FROM money_entries",
    );
    expect(rows.map((r) => [r.status, Number(r.amount), r.by_id])).toEqual([
      ["Pending", 130, "CSH-001"],
    ]);
  });

  it("cannot approve the settlement or enter money; another person can approve it", async () => {
    const [entry] = await q<{ id: string }>("SELECT id FROM money_entries");
    const id = entry?.id ?? "";
    for (const actor of [cashier, other]) {
      expect((await f.decideMoneyEntry(id, "Approved", actor)).ok).toBe(false);
      expect((await f.decideMoneyEntry(id, "Rejected", actor)).ok).toBe(false);
    }
    expect(
      (
        await f.createMoneyEntry(
          {
            kind: "income",
            day: "2026-01-01",
            account: "Cash",
            head: "x",
            studentId: "",
            description: "",
            amount: 1,
          },
          cashier,
          "ME-X",
        )
      ).ok,
    ).toBe(false);
    expect(
      (
        await f.createTransfer(
          { day: "2026-01-01", from: "Cash", to: "Bank", amount: 1, note: "" },
          cashier,
          "TR-X",
        )
      ).ok,
    ).toBe(false);
    expect(await count("SELECT count(*)::int AS n FROM finance_ledger")).toBe(0);
    expect((await f.decideMoneyEntry(id, "Approved", admin)).ok).toBe(true);
  });

  it("sees only their own drawers", async () => {
    const view = await c.loadCanteen(cashier);
    expect(view.ok && view.shifts.map((x) => x.cashierId)).toEqual(["CSH-001"]);
  });
});
