// Server functions for the fee price list (fee types and fee amounts). Each call passes requireStaff(),
// so a missing session is refused on the server. The permission and approval rules are checked in
// fee-config.server.ts, never trusted from the browser.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const ID = z.string().min(1).max(80);

export const loadFeeConfigFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { loadFeeConfig } = await import("./fee-config.server");
    return loadFeeConfig(context.staff);
  });

export const addFeeTypeFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ name: z.string().min(2).max(120) }).parse(d))
  .handler(async ({ data, context }) => {
    const { addFeeType } = await import("./fee-config.server");
    return addFeeType(data.name, context.staff);
  });

export const approveFeeTypeFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { approveFeeType } = await import("./fee-config.server");
    return approveFeeType(data.id, context.staff);
  });

export const removeFeeTypeFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { removeFeeType } = await import("./fee-config.server");
    return removeFeeType(data.id, context.staff);
  });

export const saveFeeAmountFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID.optional(),
        scope: z.enum(["Global", "Specific"]),
        branchId: z.string().max(40),
        typeName: z.string().min(1).max(120),
        className: z.string().max(60),
        description: z.string().max(300),
        amount: z.number(),
        recurring: z.boolean(),
        active: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveFeeAmount } = await import("./fee-config.server");
    return saveFeeAmount(data, context.staff);
  });

export const toggleFeeAmountFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { toggleFeeAmount } = await import("./fee-config.server");
    return toggleFeeAmount(data.id, context.staff);
  });
