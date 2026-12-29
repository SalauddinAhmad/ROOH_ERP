// Server functions for petty cash and purchase bills. Each call passes requireStaff(), so a missing
// session or permission is refused on the server before any data is read or written.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const ACCOUNT = z.enum(["Cash", "Bank", "Other"]);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
// Optional client key: the same key sent twice (double click, retry) writes one row.
const KEY = z
  .string()
  .min(8)
  .max(80)
  .regex(/^[A-Za-z0-9_-]+$/)
  .optional();

export const assignPettyFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.entry")])
  .inputValidator((d: unknown) =>
    z
      .object({
        empId: z.string().min(1).max(40),
        day: DAY,
        assigned: z.number(),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { assignPetty } = await import("./finance-petty-bills.server");
    const { idempotencyKey, ...input } = data;
    return assignPetty(input, context.staff, `PC-${crypto.randomUUID()}`, idempotencyKey);
  });

export const addPettyLineFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.entry")])
  .inputValidator((d: unknown) =>
    z
      .object({
        advanceId: z.string().min(1).max(80),
        day: DAY,
        description: z.string().max(300),
        amount: z.number(),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { addPettyLine } = await import("./finance-petty-bills.server");
    const { advanceId, idempotencyKey, ...line } = data;
    return addPettyLine(advanceId, line, context.staff, idempotencyKey);
  });

export const settlePettyFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.approve")])
  .inputValidator((d: unknown) => z.object({ advanceId: z.string().min(1).max(80) }).parse(d))
  .handler(async ({ data, context }) => {
    const { settlePetty } = await import("./finance-petty-bills.server");
    return settlePetty(data.advanceId, context.staff);
  });

export const addBillFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.entry")])
  .inputValidator((d: unknown) =>
    z
      .object({
        poNo: z.string().max(60),
        supplier: z.string().min(1).max(160),
        contact: z.string().max(120),
        billNo: z.string().min(1).max(80),
        day: DAY,
        amount: z.number(),
        notes: z.string().max(500),
        head: z.string().max(120),
        summary: z.string().max(300),
        file: z.object({ name: z.string(), size: z.number(), type: z.string() }).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { addBill } = await import("./finance-petty-bills.server");
    return addBill(data, context.staff, `BL-${crypto.randomUUID()}`);
  });

export const payBillFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.approve")])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().min(1).max(80), from: ACCOUNT }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { payBill } = await import("./finance-petty-bills.server");
    return payBill(data.id, data.from, context.staff);
  });
