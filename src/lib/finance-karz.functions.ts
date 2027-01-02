// Server functions for Karz-e-Hassana staff loans. Each call passes requireStaff(), so a missing
// session is refused on the server before any data is read or written. The real rules (who may
// request for whom, who signs which step, who pays out) are checked inside finance-karz.server.ts,
// because HR signs without finance.approve, so a single permission here would be wrong.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const ACCOUNT = z.enum(["Cash", "Bank", "Other"]);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const LOAN_ID = z.string().min(1).max(80);
const STEP = z.enum(["HR", "Manager", "Super Admin"]);

export const requestKarzFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        empId: z.string().min(1).max(40),
        designation: z.string().max(120),
        day: DAY,
        reason: z.string().max(500),
        amount: z.number(),
        months: z.number().int(),
        session: z.string().max(40),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { requestKarz } = await import("./finance-karz.server");
    return requestKarz(data, context.staff, `KZ-${crypto.randomUUID()}`);
  });

/** HR's narrow read: requests waiting for the HR step, nothing else from Finance. */
export const karzHrQueueFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("finance.karz_hr")])
  .handler(async ({ context }) => {
    const { loadKarzHrQueue } = await import("./finance-karz.server");
    return loadKarzHrQueue(context.staff);
  });

export const signKarzFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        loanId: LOAN_ID,
        step: STEP,
        decision: z.enum(["Approved", "Rejected"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { signKarz } = await import("./finance-karz.server");
    return signKarz(data.loanId, data.step, data.decision, context.staff);
  });

export const disburseKarzFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.approve")])
  .inputValidator((d: unknown) => z.object({ loanId: LOAN_ID, account: ACCOUNT }).parse(d))
  .handler(async ({ data, context }) => {
    const { disburseKarz } = await import("./finance-karz.server");
    return disburseKarz(data.loanId, data.account, context.staff);
  });

export const repayKarzFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.entry")])
  .inputValidator((d: unknown) =>
    z
      .object({
        loanId: LOAN_ID,
        amount: z.number(),
        idempotencyKey: z
          .string()
          .min(8)
          .max(80)
          .regex(/^[A-Za-z0-9_-]+$/)
          .optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { repayKarz } = await import("./finance-karz.server");
    return repayKarz(data.loanId, data.amount, context.staff, data.idempotencyKey);
  });
