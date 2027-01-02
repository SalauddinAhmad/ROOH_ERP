// Server functions for student fees. Each call passes requireStaff(), so a missing session is refused
// on the server before any data is read or written. The real permission and approval rules are checked
// inside finance-fees.server.ts, so the server never relies on the browser's RequirePerm.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const MONTH = z.string().regex(/^\d{4}-\d{2}$/);
const ID = z.string().min(1).max(80);
const STUDENT_ID = z.string().min(1).max(40);
const MODE = z.enum(["Cash", "Bank", "bKash", "Nagad", "Other"]);
const DECISION = z.enum(["Approved", "Rejected"]);

export const addChargesFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        items: z
          .array(
            z.object({
              studentId: STUDENT_ID,
              month: MONTH,
              typeName: z.string().min(1).max(120),
              description: z.string().max(300),
              amount: z.number(),
              dueDate: DAY,
              kind: z.enum(["Regular", "Dues", "Extra"]),
            }),
          )
          .min(1)
          .max(500),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { addCharges } = await import("./finance-fees.server");
    return addCharges(data.items, context.staff);
  });

export const voidChargeFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { voidCharge } = await import("./finance-fees.server");
    return voidCharge(data.id, context.staff);
  });

export const collectFeeFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        studentId: STUDENT_ID,
        day: DAY,
        mode: MODE,
        reference: z.string().max(120),
        note: z.string().max(300),
        lines: z
          .array(z.object({ chargeId: ID, amount: z.number() }))
          .min(1)
          .max(100),
        idempotencyKey: z.string().min(8).max(80).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { collectFee } = await import("./finance-fees.server");
    return collectFee(data, context.staff);
  });

export const decideFeeReceiptFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID, decision: DECISION }).parse(d))
  .handler(async ({ data, context }) => {
    const { decideFeeReceipt } = await import("./finance-fees.server");
    return decideFeeReceipt(data.id, data.decision, context.staff);
  });

export const recommendConcessionFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        studentId: STUDENT_ID,
        discountType: z.string().min(1).max(120),
        applicableFor: z.string().min(1).max(120),
        mode: z.enum(["%", "Fixed"]),
        value: z.number(),
        reason: z.string().max(500),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { recommendConcession } = await import("./finance-fees.server");
    return recommendConcession(data, context.staff);
  });

export const decideConcessionFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID, decision: DECISION }).parse(d))
  .handler(async ({ data, context }) => {
    const { decideConcession } = await import("./finance-fees.server");
    return decideConcession(data.id, data.decision, context.staff);
  });

export const loadStudentFeesFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ studentId: STUDENT_ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { loadStudentFees } = await import("./finance-fees.server");
    return loadStudentFees(data.studentId, context.staff);
  });

export const loadDueFlagsFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.exams")])
  .inputValidator((d: unknown) =>
    z.object({ studentIds: z.array(STUDENT_ID).min(1).max(500) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { loadDueFlags } = await import("./finance-fees.server");
    return loadDueFlags(data.studentIds, context.staff);
  });

export const loadFeeStateFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { loadFeeState } = await import("./finance-fees.server");
    return loadFeeState(context.staff);
  });
