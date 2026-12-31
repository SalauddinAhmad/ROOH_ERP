// Server functions for HR and payroll inputs (Batch 1). Each passes requireStaff(), and the rules
// (who may do what, maker ≠ checker) are enforced in hr-payroll.server.ts against the database.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const MONTH = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const EMP = z.string().min(1).max(40);
const TIME = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .nullable();
const DECISION = z.enum(["Approve", "Reject"]);

export const proposeSalaryChangeFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ employeeId: EMP, increment: z.number(), month: MONTH }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { proposeSalaryChange } = await import("./hr-payroll.server");
    return proposeSalaryChange(data, context.staff);
  });

export const decideSalaryChangeFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().min(1).max(80), decision: DECISION }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { decideSalaryChange } = await import("./hr-payroll.server");
    return decideSalaryChange(data.id, data.decision, context.staff);
  });

export const setMonthInputsFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        employeeId: EMP,
        month: MONTH,
        overtimeHours: z.number(),
        festival: z.number(),
        adjustmentAdd: z.number(),
        adjustmentDeduct: z.number(),
        adjustmentNote: z.string().max(500),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setMonthInputs } = await import("./hr-payroll.server");
    return setMonthInputs(data, context.staff);
  });

export const requestLeaveFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        type: z.string().min(1).max(60),
        from: DAY,
        to: DAY,
        reason: z.string().max(1000),
        contact: z.string().max(120),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { requestLeave } = await import("./hr-payroll.server");
    return requestLeave(data, context.staff);
  });

export const decideLeaveFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().min(1).max(80), decision: DECISION }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { decideLeave } = await import("./hr-payroll.server");
    return decideLeave(data.id, data.decision, context.staff);
  });

export const recordCheckinFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ employeeId: EMP, day: DAY, inTime: TIME, outTime: TIME }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { recordCheckin } = await import("./hr-payroll.server");
    return recordCheckin(data, context.staff);
  });

export const requestResignFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ lastDay: DAY, reason: z.string().max(1000), approverId: EMP }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { requestResign } = await import("./hr-payroll.server");
    return requestResign(data, context.staff);
  });

export const decideResignFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().min(1).max(80), decision: DECISION }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { decideResign } = await import("./hr-payroll.server");
    return decideResign(data.id, data.decision, context.staff);
  });

export const issueLetterFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        employeeId: EMP,
        kind: z.string().min(1).max(60),
        day: DAY,
        startDay: DAY.nullable(),
        body: z.string().max(20000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { issueLetter } = await import("./hr-payroll.server");
    return issueLetter(data, context.staff);
  });

export const recordExitInterviewFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        employeeId: EMP,
        day: DAY,
        reasons: z.array(z.string().max(120)).max(30),
        strongest: z.string().max(1000),
        improve: z.string().max(1000),
        supervisor: z.string().max(200),
        rating: z.number(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { recordExitInterview } = await import("./hr-payroll.server");
    return recordExitInterview(data, context.staff);
  });
