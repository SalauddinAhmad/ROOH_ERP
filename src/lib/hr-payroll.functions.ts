// Server functions for HR and payroll. Each passes requireStaff(), validates its input, and the rules
// (who may do what, maker ≠ checker) are enforced in hr-payroll.server.ts against the database.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const MONTH = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const EMP = z.string().min(1).max(40);
const ID = z.string().min(1).max(80);
const TIME = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/);
const DECISION = z.enum(["Approve", "Reject"]);
const KIND = z.enum(["titles", "designations", "departments"]);
const TYPE = z.enum(["Academic", "Admin", "Support Staff"]);
const NUM = z.number().finite();
const keyed = <T extends z.ZodRawShape>(shape: T) =>
  z.object({ ...shape, idempotencyKey: z.string().uuid() });

const EDIT = z
  .object({
    basicPct: NUM,
    allowance: NUM,
    lunch: NUM,
    loan: NUM,
    otherDeduction: NUM,
    payType: z.enum(["Bank Account", "Cash"]),
    bankName: z.string().max(60),
    accountName: z.string().max(100),
    accountNo: z.string().max(24),
    branch: z.string().max(60),
    gender: z.enum(["Male", "Female"]),
    fileNo: z.string().max(60),
    title: z.string().max(60),
  })
  .partial()
  .strict()
  // A field that is absent stays as it is; it is never sent as undefined.
  .transform((v) => v as { [K in keyof typeof v]: Exclude<(typeof v)[K], undefined> });

/** What the signed-in person may see of the staff, leave, attendance and payroll records. */
export const hrSnapshotFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { hrSnapshot } = await import("./hr-reads.server");
    return hrSnapshot(context.staff);
  });

export const saveProfileFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) => keyed({ employeeId: EMP, edit: EDIT }).parse(d))
  .handler(async ({ data, context }) => {
    const { saveProfile } = await import("./hr-payroll.server");
    return saveProfile(data, context.staff);
  });

export const savePayrollSettingsFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    keyed({
      ait: z.object({
        exemptPct: NUM,
        maleThreshold: NUM,
        femaleThreshold: NUM,
        ratePct: NUM,
      }),
      otRate: NUM,
      lateRule: NUM,
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveSettings } = await import("./hr-payroll.server");
    return saveSettings(data, context.staff);
  });

export const setMonthInputsFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    keyed({
      employeeId: EMP,
      month: MONTH,
      overtimeHours: NUM.optional(),
      festival: NUM.optional(),
      adjustment: z.object({ add: NUM, deduct: NUM, note: z.string().max(500) }).optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setMonthInputs } = await import("./hr-payroll.server");
    return setMonthInputs(data, context.staff);
  });

export const proposeSalaryChangeFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) => keyed({ employeeId: EMP, increment: NUM, month: MONTH }).parse(d))
  .handler(async ({ data, context }) => {
    const { proposeSalaryChange } = await import("./hr-payroll.server");
    return proposeSalaryChange(data, context.staff);
  });

export const decideSalaryChangeFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) => keyed({ id: ID, decision: DECISION }).parse(d))
  .handler(async ({ data, context }) => {
    const { decideSalaryChange } = await import("./hr-payroll.server");
    return decideSalaryChange(data, context.staff);
  });

export const requestLeaveFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    keyed({
      type: z.enum(["Annual", "Special", "Short", "Early"]),
      from: DAY,
      to: DAY,
      reason: z.string().max(1000),
      contact: z.string().max(120),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { requestLeave } = await import("./hr-payroll.server");
    return requestLeave(data, context.staff);
  });

export const cancelLeaveFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => keyed({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { cancelLeave } = await import("./hr-payroll.server");
    return cancelLeave(data, context.staff);
  });

export const decideLeaveFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("leave.approve")])
  .inputValidator((d: unknown) => keyed({ id: ID, decision: DECISION }).parse(d))
  .handler(async ({ data, context }) => {
    const { decideLeave } = await import("./hr-payroll.server");
    return decideLeave(data, context.staff);
  });

export const recordCheckinFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => keyed({ action: z.enum(["in", "out"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const { recordCheckin } = await import("./hr-payroll.server");
    return recordCheckin(data, context.staff);
  });

export const correctAttendanceFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    keyed({ employeeId: EMP, day: DAY, inTime: TIME, outTime: TIME }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { correctAttendance } = await import("./hr-payroll.server");
    return correctAttendance(data, context.staff);
  });

export const requestResignFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    keyed({
      employeeId: EMP,
      lastDay: DAY,
      reason: z.string().max(1000),
      approverId: EMP,
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { requestResign } = await import("./hr-payroll.server");
    return requestResign(data, context.staff);
  });

export const decideResignFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) => keyed({ id: ID, decision: DECISION }).parse(d))
  .handler(async ({ data, context }) => {
    const { decideResign } = await import("./hr-payroll.server");
    return decideResign(data, context.staff);
  });

export const setClearanceFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    keyed({ id: ID, dept: z.string().max(40), ok: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setClearance } = await import("./hr-payroll.server");
    return setClearance(data, context.staff);
  });

export const saveSettlementFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    keyed({ id: ID, payable: NUM, deduction: NUM, note: z.string().max(300) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveSettlement } = await import("./hr-payroll.server");
    return saveSettlement(data, context.staff);
  });

export const issueLetterFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    keyed({
      employeeId: EMP,
      kind: z.string().min(1).max(60),
      day: DAY,
      startDay: DAY.nullable(),
      body: z.string().max(4000),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { issueLetter } = await import("./hr-payroll.server");
    return issueLetter(data, context.staff);
  });

export const withdrawLetterFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) => keyed({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { withdrawLetter } = await import("./hr-payroll.server");
    return withdrawLetter(data, context.staff);
  });

export const recordExitInterviewFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    keyed({
      employeeId: EMP,
      day: DAY,
      reasons: z.array(z.string().max(120)).max(30),
      strongest: z.string().max(500),
      improve: z.string().max(500),
      supervisor: z.string().max(200),
      rating: NUM,
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { recordExitInterview } = await import("./hr-payroll.server");
    return recordExitInterview(data, context.staff);
  });

export const addListItemFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    keyed({ kind: KIND, name: z.string().max(60), type: TYPE.optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { addListItem } = await import("./hr-payroll.server");
    return addListItem(data, context.staff);
  });

export const removeListItemFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) => keyed({ kind: KIND, name: z.string().max(60) }).parse(d))
  .handler(async ({ data, context }) => {
    const { removeListItem } = await import("./hr-payroll.server");
    return removeListItem(data, context.staff);
  });
