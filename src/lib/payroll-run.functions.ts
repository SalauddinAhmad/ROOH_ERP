// Server functions for the salary sheet workflow. Each call passes requireStaff(), so a missing
// session is refused before any data is read. Who may send, approve or return a sheet is decided in
// payroll-run.server.ts from the database, because HR and the Managing Director use the same screen.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const MONTH = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const ROW = z
  .object({
    empId: z.string().min(1).max(40),
    totalEarning: z.number(),
    totalDeduction: z.number(),
    net: z.number(),
    payableDays: z.number(),
  })
  .passthrough();

export const submitPayRunFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ month: MONTH, rows: z.array(ROW).max(2000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { submitPayRun } = await import("./payroll-run.server");
    return submitPayRun(data.month, data.rows, context.staff);
  });

export const decidePayRunFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        month: MONTH,
        decision: z.enum(["Approve", "Return"]),
        reason: z.string().max(1000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { decidePayRun } = await import("./payroll-run.server");
    return decidePayRun(data.month, data.decision, data.reason, context.staff);
  });
