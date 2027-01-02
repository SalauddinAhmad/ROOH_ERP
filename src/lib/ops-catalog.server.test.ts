import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { dealDue, type PartyFields } from "./ops-rules";

// Customers, vendors, suppliers, products and the store reads, on an in-memory PostgreSQL with every
// committed migration applied. All people, shops and phone numbers are made up.
const pg = new PGlite();
const testDb = drizzle(pg, { schema });

vi.mock("./db/client.server", () => ({
  getDb: () => ({ db: testDb }),
  dbConfigured: () => true,
  pingDb: async () => ({ ok: true }),
}));

const boss: StaffIdentity = { employeeId: "EMP-101", name: "Boss", role: "super_admin" };
const accountant: StaffIdentity = { employeeId: "EMP-104", name: "Accounts", role: "accountant" };
const staff: StaffIdentity = { employeeId: "EMP-090", name: "Staff", role: "staff" };
const DAY = "2026-06-10";

let c: typeof import("./ops-catalog.server");
let o: typeof import("./ops.server");
let key = 0;
const nextKey = () => `catalog-key-${++key}`;

const q = async <T>(sql: string) => (await pg.query<T>(sql)).rows;
const count = async (sql: string) => Number((await q<{ n: number }>(sql))[0]?.n);

const person: PartyFields = {
  name: "Paper House",
  address: "Dhaka",
  deliveryAddress: "",
  mobile: "01812345680",
  whatsapp: "",
  district: "Dhaka",
  email: "shop@vendor.test",
  policeStation: "",
  notes: "",
};
const supplier = {
  category: "Stationery",
  name: "Pen House",
  phone: "01812345678",
  email: "",
  location: "Dhaka",
  poc: "",
  pocPhone: "",
};
const ids = { vendor: "", customer: "", product: "", supplier: "" };

describe("store lists on the server", () => {
  beforeAll(async () => {
    const dir = join(process.cwd(), "drizzle");
    const files = readdirSync(dir)
      .filter((f) => /^\d{4}_.*\.sql$/.test(f))
      .sort();
    for (const file of files)
      await pg.exec(
        readFileSync(join(dir, file), "utf8").split("--> statement-breakpoint").join("\n"),
      );
    await pg.query(`INSERT INTO employees (employee_id, name, role, login_active) VALUES
      ('EMP-101', 'Boss', 'super_admin', true),
      ('EMP-104', 'Accounts', 'accountant', true),
      ('EMP-090', 'Staff', 'staff', true)`);
    c = await import("./ops-catalog.server");
    o = await import("./ops.server");
  }, 60_000);

  afterAll(async () => {
    await pg.close();
  });

  it("numbers records from 10001 and refuses the same mobile or name twice", async () => {
    const vendor = await c.saveParty(
      { ...person, kind: "Vendor", idempotencyKey: nextKey() },
      boss,
    );
    expect(vendor).toEqual({ ok: true, id: "VN-10001" });
    const again = await c.saveParty({ ...person, kind: "Vendor", idempotencyKey: nextKey() }, boss);
    expect(again).toEqual({ ok: false, message: "This mobile number is already saved" });
    // The same mobile may be a customer as well as a vendor.
    const customer = await c.saveParty(
      { ...person, name: "Walk-in Shop", kind: "Customer", idempotencyKey: nextKey() },
      boss,
    );
    expect(customer).toEqual({ ok: true, id: "CU-10001" });

    const made = await c.saveSupplier({ ...supplier, idempotencyKey: nextKey() }, boss);
    expect(made).toEqual({ ok: true, id: "SU-10001" });
    const clash = await c.saveSupplier(
      { ...supplier, name: "PEN HOUSE", idempotencyKey: nextKey() },
      boss,
    );
    expect(clash).toEqual({ ok: false, message: "This supplier already exists" });

    const product = await c.saveProduct(
      {
        name: "A4 Paper",
        description: "80gsm",
        sell: 500,
        reorder: 5,
        idempotencyKey: nextKey(),
      },
      boss,
    );
    expect(product).toEqual({ ok: true, id: "PR-10001" });
    ids.vendor = "VN-10001";
    ids.customer = "CU-10001";
    ids.supplier = "SU-10001";
    ids.product = "PR-10001";
  });

  it("checks a vendor's address and email on the server", async () => {
    const r = await c.saveParty(
      { ...person, mobile: "01712345678", email: "", kind: "Vendor", idempotencyKey: nextKey() },
      boss,
    );
    expect(r).toEqual({ ok: false, message: "Vendor address and a valid email are required" });
  });

  it("a repeated save returns the first record and writes one audit line", async () => {
    const input = {
      name: "Ball Pen",
      description: "Blue",
      sell: 10,
      reorder: 20,
      idempotencyKey: "same-product-key",
    };
    expect(await c.saveProduct(input, boss)).toEqual({ ok: true, id: "PR-10002" });
    expect(await c.saveProduct(input, boss)).toEqual({ ok: true, id: "PR-10002", replayed: true });
    expect(await count(`SELECT count(*)::int AS n FROM ops_products WHERE name='Ball Pen'`)).toBe(
      1,
    );
    expect(await count(`SELECT count(*)::int AS n FROM audit_log WHERE entity_id='PR-10002'`)).toBe(
      1,
    );
  });

  it("refuses anyone without Store & Operations access, for writes and reads", async () => {
    for (const who of [staff, accountant]) {
      const r = await c.saveProduct(
        { name: "Glue", description: "", sell: 20, reorder: 1, idempotencyKey: nextKey() },
        who,
      );
      expect(r).toEqual({ ok: false, message: "You do not have access to this section" });
      expect(await c.opsData(who)).toBeNull();
    }
  });

  it("buys stock, sells it, takes a payment and shows it all in one read", async () => {
    const buy = await o.recordDeal(
      {
        kind: "Purchase",
        partyId: ids.vendor,
        day: DAY,
        lines: [{ productId: ids.product, description: "", qty: 5, price: 400, discount: 0 }],
        extraDiscount: 0,
        discType: "%",
        paid: 2000,
        account: "Bank",
        idempotencyKey: "catalog-buy-1",
      },
      boss,
    );
    expect(buy).toEqual({ ok: true, id: "PU-10001" });
    const sale = await o.recordDeal(
      {
        kind: "Sale",
        partyId: ids.customer,
        day: DAY,
        lines: [{ productId: ids.product, description: "", qty: 2, price: 500, discount: 0 }],
        extraDiscount: 10,
        discType: "%",
        paid: 0,
        account: "Cash",
        idempotencyKey: "catalog-sale-1",
      },
      boss,
    );
    expect(sale).toEqual({ ok: true, id: "SL-10001" });
    const pay = await o.recordDealPayment(
      { dealId: "SL-10001", amount: 400, account: "Cash", idempotencyKey: "catalog-pay-1" },
      boss,
    );
    expect(pay).toMatchObject({ ok: true });

    const data = await c.opsData(boss);
    expect(data?.products.find((p) => p.id === ids.product)).toMatchObject({ qty: 3, buy: 400 });
    const bill = data?.deals.find((d) => d.id === "SL-10001");
    // 2 × 500 less 10% = 900; 400 received, 500 still due.
    expect(bill && dealDue(bill)).toBe(500);
    expect(data?.audit.map((a) => a.action)).toContain("Payment received · ৳400");

    // Each payment is one Pending entry, in the words the Finance screens use. Nothing is approved.
    expect(
      await q(
        `SELECT kind, head, payee, note, amount::float AS amount, status FROM money_entries ORDER BY kind DESC`,
      ),
    ).toEqual([
      {
        kind: "income",
        head: "Store Sale",
        payee: "",
        note: "SL-10001",
        amount: 400,
        status: "Pending",
      },
      {
        kind: "expense",
        head: "Store Purchase",
        payee: "PU-10001",
        note: "",
        amount: 2000,
        status: "Pending",
      },
    ]);
  });

  it("keeps records that bills use, and archives unused ones without deleting them", async () => {
    expect(await c.archiveProduct({ id: ids.product, idempotencyKey: nextKey() }, boss)).toEqual({
      ok: false,
      message: "Used in a sale or purchase — cannot delete",
    });
    expect(await c.archiveParty({ id: ids.vendor, idempotencyKey: nextKey() }, boss)).toEqual({
      ok: false,
      message: "Used in a sale or purchase — cannot delete",
    });
    expect(await c.archiveProduct({ id: "PR-10002", idempotencyKey: nextKey() }, boss)).toEqual({
      ok: true,
      id: "PR-10002",
    });
    expect(await c.archiveSupplier({ id: ids.supplier, idempotencyKey: nextKey() }, boss)).toEqual({
      ok: true,
      id: ids.supplier,
    });
    const data = await c.opsData(boss);
    expect(data?.products.map((p) => p.id)).toEqual([ids.product]);
    expect(data?.suppliers).toEqual([]);
    expect(await count(`SELECT count(*)::int AS n FROM ops_products`)).toBe(2);
    // The name is free again once the old record is archived.
    expect(await c.saveSupplier({ ...supplier, idempotencyKey: nextKey() }, boss)).toEqual({
      ok: true,
      id: "SU-10002",
    });
  });

  it("rolls the bill and the stock back when the money entry is refused", async () => {
    // A paid amount above the ledger's limit per entry is refused after the lines are written.
    const r = await o.recordDeal(
      {
        kind: "Purchase",
        partyId: ids.vendor,
        day: DAY,
        lines: [
          { productId: ids.product, description: "", qty: 100, price: 100_000_000, discount: 0 },
        ],
        extraDiscount: 0,
        discType: "৳",
        paid: 10_000_000_000,
        account: "Bank",
        idempotencyKey: "catalog-too-large-1",
      },
      boss,
    );
    expect(r).toEqual({ ok: false, message: "Amount is too large" });
    expect(await count(`SELECT count(*)::int AS n FROM ops_deals WHERE kind='Purchase'`)).toBe(1);
    expect(await count(`SELECT qty::int AS n FROM ops_products WHERE id='${ids.product}'`)).toBe(3);
  });

  it("never lets an accountant remove a store record", async () => {
    // Even a role that reached the store could not: removal needs the delete permission and refuses accountants.
    const r = await c.archiveSupplier({ id: "SU-10002", idempotencyKey: nextKey() }, accountant);
    expect(r).toEqual({ ok: false, message: "You do not have access to this section" });
    expect((await c.opsData(boss))?.suppliers.map((x) => x.id)).toEqual(["SU-10002"]);
  });

  it("gives Finance the vendor and supplier names, and no one else", async () => {
    expect((await c.listPayees(accountant))?.map((p) => p.name)).toEqual([
      "Pen House",
      "Paper House",
    ]);
    expect(await c.listPayees(staff)).toBeNull();
  });
});
