// Server functions for canteen wallet and stock (Batch 2). Each passes requireStaff(); the permission
// for each action is checked again in canteen.server.ts against the database role, never the browser.
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireStaff } from "./require-staff";
import { guardianSafe } from "./guardian-fault";

const ID = z.string().min(1).max(80);
const KEY = z.string().min(8).max(120);
const CART = z
  .array(z.object({ itemId: ID, qty: z.number().int().min(1).max(1000) }))
  .min(1)
  .max(50);

export const recordTopUpFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        personId: ID,
        amount: z.number().positive().max(10_000_000),
        reference: z.string().trim().min(1).max(80),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { recordTopUp } = await import("./canteen.server");
    return recordTopUp(data, context.staff);
  });

export const setWalletControlFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        personId: ID,
        frozen: z.boolean(),
        dailyLimit: z.number().min(0).max(10_000_000),
        blockedItems: z.array(ID).max(200),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setWalletControl } = await import("./canteen.server");
    return setWalletControl(data, context.staff);
  });

export const checkoutFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        idempotencyKey: KEY,
        cart: CART,
        mode: z.enum(["Cash", "Wallet"]),
        personId: z.string().max(40),
        tendered: z.number().min(0).max(10_000_000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { checkout } = await import("./canteen.server");
    return checkout(data, context.staff);
  });

export const recordStockMoveFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        itemId: ID,
        kind: z.enum(["Receive", "Waste", "Count"]),
        qty: z.number().int().min(0).max(1_000_000),
        ref: z.string().trim().min(1).max(120),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { recordStockMove } = await import("./canteen.server");
    return recordStockMove(data, context.staff);
  });

export const requestRefundFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        saleId: ID,
        reason: z.string().trim().min(1).max(300),
        restock: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { requestRefund } = await import("./canteen.server");
    return requestRefund(data, context.staff);
  });

export const decideRefundFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ refundId: ID, decision: z.enum(["Approve", "Reject"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { decideRefund } = await import("./canteen.server");
    return decideRefund(data, context.staff);
  });

export const saveMenuItemFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID.optional(),
        name: z.string().trim().min(1).max(120),
        category: z.string().trim().min(1).max(80),
        price: z.number().positive().max(10_000_000),
        cost: z.number().min(0).max(10_000_000),
        reorder: z.number().int().min(0).max(1_000_000),
        allergens: z.string().max(200),
        active: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveMenuItem } = await import("./canteen.server");
    return saveMenuItem(data, context.staff);
  });

export const loadCanteenFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { loadCanteen } = await import("./canteen.server");
    return loadCanteen(context.staff);
  });

export const openShiftFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ opening: z.number().min(0).max(10_000_000), idempotencyKey: KEY }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { openShift } = await import("./canteen.server");
    return openShift(data, context.staff);
  });

export const closeShiftFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        shiftId: ID,
        counted: z.number().min(0).max(10_000_000),
        note: z.string().max(300),
        seenExpected: z.number().optional(),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { closeShift } = await import("./canteen.server");
    return closeShift(data, context.staff);
  });

export const submitSettlementFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ shiftId: ID, idempotencyKey: KEY }).parse(d))
  .handler(async ({ data, context }) => {
    const { submitSettlement } = await import("./canteen.server");
    return submitSettlement(data, context.staff);
  });

/** Guardian portal: the signed-in student's wallet and purchases. Null when not signed in. */
export const guardianCanteenFn = createServerFn({ method: "GET" }).handler(async () =>
  guardianSafe("canteen read", async () => {
    const { dbConfigured } = await import("./db/client.server");
    if (!dbConfigured()) return null;
    const { GUARDIAN_COOKIE } = await import("./guardian-session.server");
    const { unlockedGuardian } = await import("./portal.server");
    const g = await unlockedGuardian(getCookie(GUARDIAN_COOKIE));
    if (!g) return null;
    const { guardianCanteen } = await import("./canteen.server");
    return guardianCanteen(g.studentId);
  }),
);
