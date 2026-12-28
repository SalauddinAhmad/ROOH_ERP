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
