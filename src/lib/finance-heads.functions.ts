// Server functions for income and expense heads. requireStaff() refuses a missing session or
// permission before anything is read or written; the rules are in finance-heads.server.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

export const listFinanceHeadsFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.finance")])
  .handler(async () => {
    const { listFinanceHeads } = await import("./finance-heads.server");
    return listFinanceHeads();
  });

export const addFinanceHeadFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.entry")])
  .inputValidator((d: unknown) =>
    z
      .object({
        kind: z.enum(["income", "expense"]),
        name: z.string().trim().min(1).max(60),
        parent: z.string().max(60),
        type: z.enum(["Student", "General", "OPEX", "CAPEX"]),
        price: z.number().min(0).max(10_000_000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { addFinanceHead } = await import("./finance-heads.server");
    return addFinanceHead(data, context.staff, `FH-${crypto.randomUUID()}`);
  });

export const setFinanceHeadActiveFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("finance.entry")])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().min(1).max(80), active: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setFinanceHeadActive } = await import("./finance-heads.server");
    return setFinanceHeadActive(data.id, data.active, context.staff);
  });
