// Server functions for HR talent (Batch 5). Each passes requireStaff("module.hr"); the login, the
// permission and every rule are checked again in talent.server.ts against the database.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";
import {
  APPLY_TYPES,
  EVAL_KINDS,
  RATINGS,
  RECOMMENDATIONS,
  REC_TYPES,
  TASK_PRIORITY,
  TASK_STATUS,
} from "./talent-rules";

const ID = z.string().min(1).max(80);
const KEY = z.string().min(8).max(120);
const MONTH = z.string().regex(/^\d{4}-\d{2}$/);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const LINE = z.object({ criterion: z.string().min(1).max(120), rating: z.enum(RATINGS) });

export const submitEvaluationFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    z
      .object({
        kind: z.enum(EVAL_KINDS),
        targetId: ID,
        month: MONTH,
        lines: z.array(LINE).min(1).max(10),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { submitEvaluation } = await import("./talent.server");
    return submitEvaluation(data, context.staff);
  });

export const decideEvaluationFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    z.object({ id: ID, decision: z.enum(["Approved", "Rejected"]), idempotencyKey: KEY }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { decideEvaluation } = await import("./talent.server");
    return decideEvaluation(data, context.staff);
  });

export const createRecRequestFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    z
      .object({
        type: z.enum(REC_TYPES),
        count: z.number().int().min(1).max(100),
        deadline: DAY,
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { createRecRequest } = await import("./talent.server");
    return createRecRequest(data, context.staff);
  });

export const addApplicantFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    z
      .object({
        name: z.string().max(120),
        applyType: z.enum(APPLY_TYPES),
        appliedFor: z.string().max(120),
        phone: z.string().max(30),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { addApplicant } = await import("./talent.server");
    return addApplicant(data, context.staff);
  });

export const saveInterviewFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    z
      .object({
        applicantId: ID,
        scores: z.record(z.string().max(80), z.number().int().min(0).max(5)),
        recommendation: z.union([z.enum(RECOMMENDATIONS), z.literal("")]),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveInterview } = await import("./talent.server");
    return saveInterview(data, context.staff);
  });

export const createTaskFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    z
      .object({
        assigneeId: ID,
        due: DAY,
        task: z.string().max(300),
        priority: z.enum(TASK_PRIORITY),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { createTask } = await import("./talent.server");
    return createTask(data, context.staff);
  });

export const setTaskStatusFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    z.object({ id: ID, status: z.enum(TASK_STATUS), idempotencyKey: KEY }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setTaskStatus } = await import("./talent.server");
    return setTaskStatus(data, context.staff);
  });

export const pendingEvaluationsFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.hr")])
  .handler(async ({ context }) => {
    const { pendingEvaluations } = await import("./talent.server");
    return pendingEvaluations(context.staff);
  });
