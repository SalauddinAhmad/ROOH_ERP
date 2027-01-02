// Server functions for the procurement chain. Each passes requireStaff() with Store & Operations
// access; the role, the step order and the money limits are checked again in
// ops-procurement.server.ts against the database.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const ID = z.string().min(1).max(80);
const KEY = z.string().min(8).max(120);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const QTY = z.number().int().min(1).max(100_000);
const PRICE = z.number().positive().max(100_000_000);
const MAX_LINES = 50;
const DECIDE = z.object({ id: ID, decision: z.enum(["Approved", "Rejected"]) });

export const procurementDataFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.operations")])
  .handler(async ({ context }) => {
    const { procurementData } = await import("./ops-procurement.server");
    return procurementData(context.staff);
  });

export const createRequisitionFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
  .inputValidator((d: unknown) =>
    z
      .object({
        type: z.enum(["Academic", "Admin"]),
        designation: z.string().max(120),
        campus: z.string().max(120),
        location: z.string().max(200),
        priority: z.enum(["Urgent", "Regular"]),
        expected: DAY,
        docName: z.string().max(120).optional(),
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
    const { createRequisition } = await import("./ops-procurement.server");
    return createRequisition(data, context.staff);
  });

export const decideRequisitionFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
  .inputValidator((d: unknown) => DECIDE.parse(d))
  .handler(async ({ data, context }) => {
    const { decideRequisition } = await import("./ops-procurement.server");
    return decideRequisition(data, context.staff);
  });

export const createCsFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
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
                    price: PRICE,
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
    const { createCs } = await import("./ops-procurement.server");
    return createCs(data, context.staff);
  });

export const decideCsFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
  .inputValidator((d: unknown) => DECIDE.parse(d))
  .handler(async ({ data, context }) => {
    const { decideCs } = await import("./ops-procurement.server");
    return decideCs(data, context.staff);
  });

export const createPoFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
  .inputValidator((d: unknown) =>
    z
      .object({
        csId: ID,
        type: z.enum(["Purchase Order", "Work Order"]),
        supplierId: ID,
        location: z.string().max(200),
        startDate: DAY,
        endDate: DAY,
        vatPct: z.number().min(0).max(50),
        taxPct: z.number().min(0).max(50),
        terms: z.string().max(2000),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { createPo } = await import("./ops-procurement.server");
    return createPo(data, context.staff);
  });

export const receivePoFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { receivePo } = await import("./ops-procurement.server");
    return receivePo(data, context.staff);
  });

const FR_LINE = z.object({
  item: z.string().max(200),
  campus: z.string().max(120),
  mop: z.enum(["CASH", "CHEQUE"]),
  amount: PRICE,
  remark: z.string().max(500),
});

export const createFrFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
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
    const { createFr } = await import("./ops-procurement.server");
    return createFr(data, context.staff);
  });

export const createSpFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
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
    const { createSp } = await import("./ops-procurement.server");
    return createSp(data, context.staff);
  });

export const decideFrFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
  .inputValidator((d: unknown) => DECIDE.parse(d))
  .handler(async ({ data, context }) => {
    const { decideFr } = await import("./ops-procurement.server");
    return decideFr(data, context.staff);
  });
