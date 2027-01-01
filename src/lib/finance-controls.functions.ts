// Server functions for the finance approval limit. Each call passes requireStaff(), so a missing
// session or permission is refused on the server before any data is read or written.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

export const getApprovalLimitFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.finance")])
  .handler(async () => {
    const { getSavedApprovalLimit } = await import("./finance-controls.server");
    return { approvalLimit: await getSavedApprovalLimit() };
  });

export const setApprovalLimitFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.settings")])
  .inputValidator((d: unknown) => z.object({ approvalLimit: z.unknown() }).parse(d))
  .handler(async ({ data, context }) => {
    const { setApprovalLimit } = await import("./finance-controls.server");
    return setApprovalLimit(data.approvalLimit, context.staff);
  });
