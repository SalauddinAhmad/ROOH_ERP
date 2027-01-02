// Server functions for the salary sheet workflow. Each call passes requireStaff(), so a missing
// session is refused before any data is read. Who may send, approve or return a sheet is decided in
// payroll-run.server.ts from the database, because HR and the Managing Director use the same screen.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const MONTH = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const KEY = z.string().uuid();

export const submitPayRunFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        month: MONTH,
        seen: z.array(z.object({ empId: z.string().min(1).max(40), net: z.number() })).max(2000),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { submitPayRun } = await import("./payroll-run.server");
    return submitPayRun(data, context.staff);
  });

export const decidePayRunFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        month: MONTH,
        decision: z.enum(["Approve", "Return"]),
        reason: z.string().max(1000),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { decidePayRun } = await import("./payroll-run.server");
    return decidePayRun(data, context.staff);
  });
