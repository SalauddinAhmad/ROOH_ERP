// Server functions for the store lists and deals. Each passes requireStaff();
// the permission and the rules are checked again in ops.server.ts against the database role.
// Procurement is in ops-procurement.functions.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const ID = z.string().min(1).max(80);
const KEY = z.string().min(8).max(120);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const MONEY = z.number().min(0).max(100_000_000);
const QTY = z.number().int().min(1).max(100_000);
const ACCOUNT = z.enum(["Cash", "Bank", "Other"]);
const MAX_LINES = 50;

export const recordDealFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        kind: z.enum(["Sale", "Purchase"]),
        partyId: ID,
        day: DAY,
        lines: z
          .array(
            z.object({
              productId: ID,
              description: z.string().max(200),
              qty: QTY,
              price: MONEY,
              discount: MONEY,
            }),
          )
          .min(1)
          .max(MAX_LINES),
        extraDiscount: MONEY,
        discType: z.enum(["৳", "%"]),
        paid: MONEY,
        account: ACCOUNT,
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { recordDeal } = await import("./ops.server");
    return recordDeal(data, context.staff);
  });

export const recordDealPaymentFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        dealId: ID,
        amount: z.number().positive().max(100_000_000),
        account: ACCOUNT,
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { recordDealPayment } = await import("./ops.server");
    return recordDealPayment(data, context.staff);
  });

// ---------- Reads ----------

export const opsDataFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.operations")])
  .handler(async ({ context }) => {
    const { opsData } = await import("./ops-catalog.server");
    return opsData(context.staff);
  });

/** Vendor and supplier names for the Finance purchase-bill form. */
export const listPayeesFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.finance")])
  .handler(async ({ context }) => {
    const { listPayees } = await import("./ops-catalog.server");
    return listPayees(context.staff);
  });

// ---------- Customers, vendors, suppliers, products ----------

const TEXT = z.string().max(120);
const LONG = z.string().max(300);
const PHONE = z.string().max(11);
const ARCHIVE = z.object({ id: ID, idempotencyKey: KEY });

export const savePartyFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
  .inputValidator((d: unknown) =>
    z
      .object({
        kind: z.enum(["Customer", "Vendor"]),
        id: ID.optional(),
        name: TEXT,
        address: LONG,
        deliveryAddress: LONG,
        mobile: PHONE,
        whatsapp: PHONE,
        district: TEXT,
        email: TEXT,
        policeStation: TEXT,
        notes: LONG,
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveParty } = await import("./ops-catalog.server");
    return saveParty(data, context.staff);
  });

export const archivePartyFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
  .inputValidator((d: unknown) => ARCHIVE.parse(d))
  .handler(async ({ data, context }) => {
    const { archiveParty } = await import("./ops-catalog.server");
    return archiveParty(data, context.staff);
  });

export const saveSupplierFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID.optional(),
        category: TEXT,
        name: TEXT,
        phone: PHONE,
        email: TEXT,
        location: TEXT,
        poc: TEXT,
        pocPhone: PHONE,
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveSupplier } = await import("./ops-catalog.server");
    return saveSupplier(data, context.staff);
  });

export const archiveSupplierFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
  .inputValidator((d: unknown) => ARCHIVE.parse(d))
  .handler(async ({ data, context }) => {
    const { archiveSupplier } = await import("./ops-catalog.server");
    return archiveSupplier(data, context.staff);
  });

export const saveProductFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID.optional(),
        name: TEXT,
        description: TEXT,
        sell: MONEY,
        reorder: z.number().int().min(0).max(100_000),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveProduct } = await import("./ops-catalog.server");
    return saveProduct(data, context.staff);
  });

export const archiveProductFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
  .inputValidator((d: unknown) => ARCHIVE.parse(d))
  .handler(async ({ data, context }) => {
    const { archiveProduct } = await import("./ops-catalog.server");
    return archiveProduct(data, context.staff);
  });
