import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";

// Store, deals and procurement on the server, on an in-memory PostgreSQL with every committed
// migration applied (including 0030). Each rule is checked with concrete values. PGlite runs one
// connection, so the repeat-submit cases are sequential: they prove the replay path, not
// multi-connection lock contention (stated in the report).
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const DRIZZLE_DIR = join(process.cwd(), "drizzle");
const maker: StaffIdentity = { employeeId: "EMP-101", name: "Maker", role: "super_admin" };
const checker: StaffIdentity = { employeeId: "EMP-102", name: "Checker", role: "super_admin" };
const headAcc: StaffIdentity = {
  employeeId: "EMP-103",
  name: "Head Accountant",
  role: "head_accountant",
};
const staff: StaffIdentity = { employeeId: "EMP-090", name: "Staff", role: "staff" };

const FUTURE_EXPECTED = "2027-12-31";
const SALE_DAY = "2026-06-10";
const CLOSED_DAY = "2026-03-15";

let o: typeof import("./ops.server");

const q = async <T>(sql: string) => (await pg.query<T>(sql)).rows;
const qtyOf = async (id: string) =>
  Number((await q<{ qty: number }>(`SELECT qty FROM ops_products WHERE id='${id}'`))[0]?.qty);
const count = async (sql: string) => Number((await q<{ n: number }>(sql))[0]?.n);

/** Builds one requisition, approves it by the checker, and returns its id. */
async function approvedRequisition(key: string): Promise<string> {
  const r = await o.createRequisition(
    {
      type: "Admin",
      requester: "Office",
      designation: "Clerk",
      campus: "Uttara",
      location: "Main office",
      priority: "Regular",
      expected: FUTURE_EXPECTED,
      lines: [{ item: "Printer paper", description: "A4", qty: 5, unit: "ream" }],
      idempotencyKey: key,
    },
    maker,
  );
  if (!r.ok || !r.id) throw new Error(`requisition failed: ${JSON.stringify(r)}`);
  const d = await o.decideRequisition({ id: r.id, decision: "Approved" }, checker);
  expect(d.ok).toBe(true);
  return r.id;
}

const quotes = (price: number) => [
  { supplierId: "SUP-1", brand: "A", price, delivery: "3 days" },
  { supplierId: "SUP-2", brand: "B", price: price + 10, delivery: "5 days" },
  { supplierId: "SUP-3", brand: "C", price: price + 20, delivery: "7 days" },
];

describe("store, deals and procurement on the server", () => {
  beforeAll(async () => {
    const files = readdirSync(DRIZZLE_DIR)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const file of files) {
      const sql = readFileSync(join(DRIZZLE_DIR, file), "utf8");
      await pg.exec(sql.split("--> statement-breakpoint").join("\n"));
    }
    await pg.query(`INSERT INTO employees (employee_id, name, role, login_active) VALUES
      ('EMP-101', 'Maker', 'super_admin', true),
      ('EMP-102', 'Checker', 'super_admin', true),
      ('EMP-103', 'Head Accountant', 'head_accountant', true),
      ('EMP-090', 'Staff', 'staff', true)`);
    await pg.query(`INSERT INTO finance_settings (id, approval_limit) VALUES (1, 25000)`);
    await pg.query(`INSERT INTO ops_parties (id, kind, name, mobile) VALUES
      ('CUST-1', 'Customer', 'Walk-in buyer', '01711111111'),
      ('VEN-1', 'Vendor', 'Paper vendor', '01822222222')`);
    await pg.query(`INSERT INTO ops_suppliers (id, name, phone) VALUES
      ('SUP-1', 'Supplier One', '01933333331'),
      ('SUP-2', 'Supplier Two', '01933333332'),
      ('SUP-3', 'Supplier Three', '01933333333')`);
    await pg.query(`INSERT INTO ops_products (id, name, qty, buy, sell) VALUES
      ('P-1', 'Notebook', 0, 0, 50),
      ('P-2', 'Pen', 0, 0, 10)`);
    o = await import("./ops.server");
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("refuses a sale larger than stock and leaves stock unchanged", async () => {
    // Purchase 10 notebooks first (no payment, so no money entry).
    const buy = await o.recordDeal(
      {
        kind: "Purchase",
        partyId: "VEN-1",
        day: SALE_DAY,
        lines: [{ productId: "P-1", description: "Notebook", qty: 10, price: 30, discount: 0 }],
        extraDiscount: 0,
        discType: "৳",
        paid: 0,
        account: "Cash",
        idempotencyKey: "buy-notebooks-001",
      },
      maker,
    );
    expect(buy).toMatchObject({ ok: true });
    expect(await qtyOf("P-1")).toBe(10);

    const tooMany = await o.recordDeal(
      {
        kind: "Sale",
        partyId: "CUST-1",
        day: SALE_DAY,
        lines: [{ productId: "P-1", description: "Notebook", qty: 20, price: 50, discount: 0 }],
        extraDiscount: 0,
        discType: "৳",
        paid: 0,
        account: "Cash",
        idempotencyKey: "sale-too-many-001",
      },
      maker,
    );
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok)
      expect(tooMany.message).toBe("Not enough stock for Notebook: 10 in stock, 20 needed");
    expect(await qtyOf("P-1")).toBe(10);
  });

  it("a double-click replays the first sale once and refuses a changed payload on the same key", async () => {
    const payload = {
      kind: "Sale" as const,
      partyId: "CUST-1",
      day: SALE_DAY,
      lines: [{ productId: "P-1", description: "Notebook", qty: 3, price: 50, discount: 0 }],
      extraDiscount: 0,
      discType: "৳" as const,
      paid: 150,
      account: "Cash" as const,
      idempotencyKey: "sale-double-click-1",
    };
    const first = await o.recordDeal(payload, maker);
    const second = await o.recordDeal(payload, maker);
    expect(first).toMatchObject({ ok: true });
    expect(second).toMatchObject({ ok: true, replayed: true });
    expect(first.ok && second.ok && first.id === second.id).toBe(true);

    // Stock moves once: 10 - 3 = 7. The repeat did not sell three more.
    expect(await qtyOf("P-1")).toBe(7);
    expect(
      await count(
        `SELECT count(*)::int AS n FROM ops_deals WHERE idempotency_key='sale:sale-double-click-1'`,
      ),
    ).toBe(1);

    // A paid amount creates one Pending income entry, never an approved one.
    expect(
      await count(
        `SELECT count(*)::int AS n FROM money_entries WHERE idempotency_key='ops-pay:sale:sale-double-click-1:pay1' AND status='Pending' AND kind='income'`,
      ),
    ).toBe(1);

    const changed = await o.recordDeal(
      { ...payload, lines: [{ ...payload.lines[0]!, qty: 5 }] },
      maker,
    );
    expect(changed.ok).toBe(false);
    if (!changed.ok)
      expect(changed.message).toBe("This request key was already used for a different entry");
    expect(await qtyOf("P-1")).toBe(7);
  });

  it("refuses a sale in a closed month", async () => {
    await pg.query(`INSERT INTO closed_periods (month, closed_by) VALUES ('2026-03', 'EMP-101')`);
    const r = await o.recordDeal(
      {
        kind: "Sale",
        partyId: "CUST-1",
        day: CLOSED_DAY,
        lines: [{ productId: "P-2", description: "Pen", qty: 1, price: 10, discount: 0 }],
        extraDiscount: 0,
        discType: "৳",
        paid: 0,
        account: "Cash",
        idempotencyKey: "sale-closed-period-1",
      },
      maker,
    );
    expect(r).toEqual({ ok: false, message: "This accounting period is closed" });
  });

  it("maker cannot approve their own requisition; checker can", async () => {
    const r = await o.createRequisition(
      {
        type: "Admin",
        requester: "Office",
        designation: "Clerk",
        campus: "Uttara",
        location: "Main office",
        priority: "Urgent",
        expected: FUTURE_EXPECTED,
        lines: [{ item: "Chalk", description: "White", qty: 2, unit: "box" }],
        idempotencyKey: "mr-maker-checker-1",
      },
      maker,
    );
    expect(r.ok).toBe(true);
    if (!r.ok || !r.id) return;
    const self = await o.decideRequisition({ id: r.id, decision: "Approved" }, maker);
    expect(self).toEqual({
      ok: false,
      message: "You entered this — another person must approve it",
    });
    const other = await o.decideRequisition({ id: r.id, decision: "Approved" }, checker);
    expect(other).toMatchObject({ ok: true });
  });

  it("enforces step order: no PO before an approved CS", async () => {
    const reqId = await approvedRequisition("mr-step-order-1");
    // No CS yet, so the requisition is still Approved. A PO against a missing CS is refused.
    const early = await o.createPo(
      {
        csId: "CS-missing",
        type: "Purchase Order",
        supplierId: "SUP-1",
        location: "Uttara",
        contact: "",
        poc: "",
        startDate: FUTURE_EXPECTED,
        endDate: FUTURE_EXPECTED,
        vatPct: 0,
        taxPct: 0,
        terms: "",
        lines: [{ item: "Printer paper", description: "A4", brand: "A", qty: 5, amount: 500 }],
        idempotencyKey: "po-early-1",
      },
      maker,
    );
    expect(early.ok).toBe(false);

    const cs = await o.createCs(
      {
        reqId,
        items: [
          {
            item: "Printer paper",
            description: "A4",
            qty: 5,
            unit: "ream",
            chosenSupplierId: "SUP-1",
            quotes: quotes(500),
          },
        ],
        idempotencyKey: "cs-step-order-1",
      },
      maker,
    );
    expect(cs.ok).toBe(true);
    if (!cs.ok || !cs.id) return;
    // A CS still Pending cannot issue a PO.
    const beforeApproval = await o.createPo(
      {
        csId: cs.id,
        type: "Purchase Order",
        supplierId: "SUP-1",
        location: "Uttara",
        contact: "",
        poc: "",
        startDate: FUTURE_EXPECTED,
        endDate: FUTURE_EXPECTED,
        vatPct: 0,
        taxPct: 0,
        terms: "",
        lines: [{ item: "Printer paper", description: "A4", brand: "A", qty: 5, amount: 500 }],
        idempotencyKey: "po-before-cs-approval-1",
      },
      maker,
    );
    expect(beforeApproval.ok).toBe(false);
  });

  it("a CS needs at least three quotes", async () => {
    const reqId = await approvedRequisition("mr-three-quotes-1");
    const r = await o.createCs(
      {
        reqId,
        items: [
          {
            item: "Printer paper",
            description: "A4",
            qty: 5,
            unit: "ream",
            chosenSupplierId: "SUP-1",
            quotes: quotes(500).slice(0, 2),
          },
        ],
        idempotencyKey: "cs-two-quotes-1",
      },
      maker,
    );
    expect(r.ok).toBe(false);
  });

  it("refuses a supplier payment above the approval limit for a non-super-admin checker", async () => {
    const reqId = await approvedRequisition("mr-sp-limit-1");
    const cs = await o.createCs(
      {
        reqId,
        items: [
          {
            item: "Printer paper",
            description: "A4",
            qty: 5,
            unit: "ream",
            chosenSupplierId: "SUP-1",
            quotes: quotes(8000),
          },
        ],
        idempotencyKey: "cs-sp-limit-1",
      },
      maker,
    );
    expect(cs.ok).toBe(true);
    if (!cs.ok || !cs.id) return;
    expect((await o.decideCs({ id: cs.id, decision: "Approved" }, checker)).ok).toBe(true);

    const po = await o.createPo(
      {
        csId: cs.id,
        type: "Purchase Order",
        supplierId: "SUP-1",
        location: "Uttara",
        contact: "",
        poc: "",
        startDate: FUTURE_EXPECTED,
        endDate: FUTURE_EXPECTED,
        vatPct: 0,
        taxPct: 0,
        terms: "",
        lines: [{ item: "Printer paper", description: "A4", brand: "A", qty: 5, amount: 40000 }],
        idempotencyKey: "po-sp-limit-1",
      },
      maker,
    );
    expect(po.ok).toBe(true);
    if (!po.ok || !po.id) return;
    expect((await o.receivePo({ id: po.id }, maker)).ok).toBe(true);

    const fr = await o.createFr(
      {
        poId: po.id,
        expected: FUTURE_EXPECTED,
        lines: [
          { item: "Printer paper", campus: "Uttara", mop: "CHEQUE", amount: 40000, remark: "" },
        ],
        idempotencyKey: "fr-sp-limit-1",
      },
      maker,
    );
    expect(fr.ok).toBe(true);
    if (!fr.ok || !fr.id) return;
    expect((await o.decideFr({ id: fr.id, decision: "Approved" }, checker)).ok).toBe(true);

    const sp = await o.createSp(
      {
        frId: fr.id,
        expected: FUTURE_EXPECTED,
        lines: [
          {
            item: "Printer paper",
            campus: "Uttara",
            supplierId: "SUP-1",
            mop: "CHEQUE",
            amount: 30000,
            remark: "",
          },
        ],
        idempotencyKey: "sp-over-limit-1",
      },
      maker,
    );
    expect(sp.ok).toBe(true);
    if (!sp.ok || !sp.id) return;

    // Head accountant is not a super admin: 30,000 is above the 25,000 limit, so the approval is refused.
    const refused = await o.decideFr({ id: sp.id, decision: "Approved" }, headAcc);
    expect(refused.ok).toBe(false);
    expect(
      await count(
        `SELECT count(*)::int AS n FROM money_entries WHERE idempotency_key LIKE 'ops-sp:${sp.id}%'`,
      ),
    ).toBe(0);

    // Staff without operations access cannot decide anything.
    const noAccess = await o.decideFr({ id: sp.id, decision: "Approved" }, staff);
    expect(noAccess.ok).toBe(false);
  });

  it("an approved supplier payment posts Pending expense entries, never approved ones", async () => {
    const reqId = await approvedRequisition("mr-sp-post-1");
    const cs = await o.createCs(
      {
        reqId,
        items: [
          {
            item: "Printer paper",
            description: "A4",
            qty: 5,
            unit: "ream",
            chosenSupplierId: "SUP-1",
            quotes: quotes(500),
          },
        ],
        idempotencyKey: "cs-sp-post-1",
      },
      maker,
    );
    if (!cs.ok || !cs.id) throw new Error("cs");
    await o.decideCs({ id: cs.id, decision: "Approved" }, checker);
    const po = await o.createPo(
      {
        csId: cs.id,
        type: "Purchase Order",
        supplierId: "SUP-1",
        location: "Uttara",
        contact: "",
        poc: "",
        startDate: FUTURE_EXPECTED,
        endDate: FUTURE_EXPECTED,
        vatPct: 0,
        taxPct: 0,
        terms: "",
        lines: [{ item: "Printer paper", description: "A4", brand: "A", qty: 5, amount: 500 }],
        idempotencyKey: "po-sp-post-1",
      },
      maker,
    );
    if (!po.ok || !po.id) throw new Error("po");
    await o.receivePo({ id: po.id }, maker);
    const fr = await o.createFr(
      {
        poId: po.id,
        expected: FUTURE_EXPECTED,
        lines: [{ item: "Printer paper", campus: "Uttara", mop: "CASH", amount: 500, remark: "" }],
        idempotencyKey: "fr-sp-post-1",
      },
      maker,
    );
    if (!fr.ok || !fr.id) throw new Error("fr");
    await o.decideFr({ id: fr.id, decision: "Approved" }, checker);
    const sp = await o.createSp(
      {
        frId: fr.id,
        expected: FUTURE_EXPECTED,
        lines: [
          {
            item: "Printer paper",
            campus: "Uttara",
            supplierId: "SUP-1",
            mop: "CASH",
            amount: 500,
            remark: "",
          },
        ],
        idempotencyKey: "sp-post-1",
      },
      maker,
    );
    if (!sp.ok || !sp.id) throw new Error("sp");
    const ok = await o.decideFr({ id: sp.id, decision: "Approved" }, headAcc);
    expect(ok.ok).toBe(true);
    expect(
      await count(
        `SELECT count(*)::int AS n FROM money_entries WHERE idempotency_key='ops-sp:${sp.id}:1' AND kind='expense' AND status='Pending' AND amount=500`,
      ),
    ).toBe(1);
    expect(
      await count(
        `SELECT count(*)::int AS n FROM money_entries WHERE status='Approved' AND idempotency_key LIKE 'ops-%'`,
      ),
    ).toBe(0);
  });
});
