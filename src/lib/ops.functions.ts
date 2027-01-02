// Server functions for the store lists, deals and procurement chain. Each passes requireStaff();
// the permission and the rules are checked again in ops.server.ts against the database role.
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

export const createRequisitionFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        type: z.enum(["Academic", "Admin"]),
        requester: z.string().max(120),
        designation: z.string().max(120),
        campus: z.string().max(120),
        location: z.string().max(200),
        priority: z.enum(["Urgent", "Regular"]),
        expected: DAY,
        lines: z
          .array(
            z.object({
              item: z.string().max(200),
              description: z.string().max(500),
              qty: QTY,
              unit: z.string().max(40),
            }),
          )
          .min(1)
          .max(MAX_LINES),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { createRequisition } = await import("./ops.server");
    return createRequisition(data, context.staff);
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

const DECISION = z.enum(["Approved", "Rejected"]);

export const decideRequisitionFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID, decision: DECISION }).parse(d))
  .handler(async ({ data, context }) => {
    const { decideRequisition } = await import("./ops.server");
    return decideRequisition(data, context.staff);
  });

export const createCsFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        reqId: ID,
        items: z
          .array(
            z.object({
              item: z.string().max(200),
              description: z.string().max(500),
              qty: QTY,
              unit: z.string().max(40),
              chosenSupplierId: ID,
              quotes: z
                .array(
                  z.object({
                    supplierId: ID,
                    brand: z.string().max(120),
                    price: z.number().positive().max(100_000_000),
                    delivery: z.string().max(120),
                  }),
                )
                .min(1)
                .max(20),
            }),
          )
          .min(1)
          .max(MAX_LINES),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { createCs } = await import("./ops.server");
    return createCs(data, context.staff);
  });

export const decideCsFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID, decision: DECISION }).parse(d))
  .handler(async ({ data, context }) => {
    const { decideCs } = await import("./ops.server");
    return decideCs(data, context.staff);
  });

export const createPoFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        csId: ID,
        type: z.enum(["Purchase Order", "Work Order"]),
        supplierId: ID,
        location: z.string().max(200),
        contact: z.string().max(120),
        poc: z.string().max(120),
        startDate: DAY,
        endDate: DAY,
        vatPct: z.number().min(0).max(50),
        taxPct: z.number().min(0).max(50),
        terms: z.string().max(2000),
        lines: z
          .array(
            z.object({
              item: z.string().max(200),
              description: z.string().max(500),
              brand: z.string().max(120),
              qty: QTY,
              amount: z.number().positive().max(100_000_000),
            }),
          )
          .min(1)
          .max(MAX_LINES),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { createPo } = await import("./ops.server");
    return createPo(data, context.staff);
  });

export const receivePoFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { receivePo } = await import("./ops.server");
    return receivePo(data, context.staff);
  });

const FR_LINE = z.object({
  item: z.string().max(200),
  campus: z.string().max(120),
  mop: z.enum(["CASH", "CHEQUE"]),
  amount: z.number().positive().max(100_000_000),
  remark: z.string().max(500),
});

export const createFrFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        poId: ID,
        expected: DAY,
        lines: z.array(FR_LINE).min(1).max(MAX_LINES),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { createFr } = await import("./ops.server");
    return createFr(data, context.staff);
  });

export const createSpFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        frId: ID,
        expected: DAY,
        lines: z
          .array(FR_LINE.extend({ supplierId: ID }))
          .min(1)
          .max(MAX_LINES),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { createSp } = await import("./ops.server");
    return createSp(data, context.staff);
  });

export const decideFrFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID, decision: DECISION }).parse(d))
  .handler(async ({ data, context }) => {
    const { decideFr } = await import("./ops.server");
    return decideFr(data, context.staff);
  });
