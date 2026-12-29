// Server functions for income, expense and transfer entries. Each call passes requireStaff(), so a
// missing session or permission is refused on the server before any data is read or written.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const ACCOUNT = z.enum(["Cash", "Bank", "Other"]);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const createMoneyEntryFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.entry")])
  .inputValidator((d: unknown) =>
    z
      .object({
        kind: z.enum(["income", "expense"]),
        day: DAY,
        account: ACCOUNT,
        head: z.string().min(1).max(120),
        studentId: z.string().max(40),
        description: z.string().max(300),
        amount: z.number(),
        idempotencyKey: z.string().min(8).max(80).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { createMoneyEntry } = await import("./finance-entries.server");
    const id = `ME-${crypto.randomUUID()}`;
    return createMoneyEntry(data, context.staff, id);
  });

export const decideMoneyEntryFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.approve")])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().min(1).max(80),
        decision: z.enum(["Approved", "Rejected"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { decideMoneyEntry } = await import("./finance-entries.server");
    return decideMoneyEntry(data.id, data.decision, context.staff);
  });

export const createTransferFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.entry")])
  .inputValidator((d: unknown) =>
    z
      .object({
        day: DAY,
        from: ACCOUNT,
        to: ACCOUNT,
        amount: z.number(),
        note: z.string().max(300),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { createTransfer } = await import("./finance-entries.server");
    const id = `TR-${crypto.randomUUID()}`;
    return createTransfer(data, context.staff, id);
  });
