// Server function to close a month. It passes requireStaff(); the finance.close check, the date rule,
// the pending check and the month-end reconciliations all run inside finance-month-close.server.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

export const closeMonthFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { closeMonth } = await import("./finance-month-close.server");
    return closeMonth(data.month, context.staff);
  });

/** The month-end position for one accounting month. Read only; the close itself is closeMonthFn. */
export const loadMonthEndFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.finance")])
  .inputValidator((d: unknown) =>
    z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { monthEndView } = await import("./finance-month-close.server");
    const r = await monthEndView(data.month, context.staff);
    if (!r.ok) throw new Error(r.message);
    return r.view;
  });

/** Which months are closed, for the early warning on finance and fee screens. */
export const listClosedMonthsFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.finance")])
  .handler(async () => {
    const { listClosedMonths } = await import("./finance-month-close.server");
    return listClosedMonths();
  });
