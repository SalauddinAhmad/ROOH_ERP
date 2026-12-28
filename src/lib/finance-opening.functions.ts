// Server function for an account's opening balance. It passes requireStaff(); the Chairman-only rule and
// the one-time check run inside finance-opening.server.ts, not in the browser.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

export const setOpeningBalanceFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        account: z.enum(["Cash", "Bank", "Other"]),
        amount: z.number(),
        asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setOpeningBalance } = await import("./finance-opening.server");
    return setOpeningBalance(data, context.staff);
  });
