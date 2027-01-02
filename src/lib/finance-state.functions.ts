// Server functions for the finance state that is not a money entry: the read model (petty cash, bills,
// karz, budgets, opening balances) and budget approvals. requireStaff() refuses a missing session or
// permission before any data is read or written; the detailed rules are checked in the *.server.ts modules.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const BUDGET_LINE = z.object({
  purpose: z.string().max(200),
  unit: z.number(),
  qty: z.number(),
  details: z.string().max(500),
  remark: z.string().max(500),
});
const BUDGET_INPUT = z.object({
  id: z.string().min(1).max(80).optional(),
  program: z.string().max(200),
  guests: z.number().int(),
  campus: z.string().max(120),
  day: DAY,
  lines: z.array(BUDGET_LINE).max(200),
  idempotencyKey: z
    .string()
    .min(8)
    .max(80)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
});

export const loadFinanceStateFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.finance")])
  .handler(async () => {
    const { loadFinanceState } = await import("./finance-state.server");
    return loadFinanceState();
  });

export const saveBudgetFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.entry")])
  .inputValidator((d: unknown) => BUDGET_INPUT.parse(d))
  .handler(async ({ data, context }) => {
    const { saveBudget } = await import("./finance-budget.server");
    return saveBudget(data, context.staff, `BG-${crypto.randomUUID()}`);
  });

export const submitBudgetFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.entry")])
  .inputValidator((d: unknown) => z.object({ id: z.string().min(1).max(80) }).parse(d))
  .handler(async ({ data, context }) => {
    const { submitBudget } = await import("./finance-budget.server");
    return submitBudget(data.id, context.staff);
  });

export const decideBudgetFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.approve")])
  .inputValidator((d: unknown) =>
    z
      .object({ id: z.string().min(1).max(80), decision: z.enum(["Approved", "Rejected"]) })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { decideBudget } = await import("./finance-budget.server");
    return decideBudget(data.id, data.decision, context.staff);
  });
