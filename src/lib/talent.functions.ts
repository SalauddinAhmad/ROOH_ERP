// Server functions for HR talent. Each passes requireStaff("module.hr") except the two a person uses
// for their own daily tasks, which pass requireStaff() and are limited to their rows on the server.
// The login, the permission and every rule are checked again in talent.server.ts against the database.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";
import {
  APPLICANT_STATUS,
  APPLY_TYPES,
  EVAL_KINDS,
  FEEDBACK_SECTIONS,
  FEEDBACK_TERMS,
  FEEDBACK_TYPES,
  MAX_FILE,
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
const LINE = z.object({
  criterion: z.string().min(1).max(120),
  rating: z.enum(RATINGS),
  comment: z.string().max(200),
});
const FILE = z.object({
  name: z.string().min(1).max(200),
  type: z.enum(FEEDBACK_TYPES),
  size: z.number().int().min(1).max(MAX_FILE),
  data: z.string().max(Math.ceil(MAX_FILE / 3) * 4),
});
const ARCHIVE = z.object({ id: ID, idempotencyKey: KEY });

export const loadTalentFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.hr")])
  .handler(async ({ context }) => {
    const { loadTalent } = await import("./talent.server");
    return loadTalent(context.staff);
  });

export const myTasksFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { myTasks } = await import("./talent.server");
    return myTasks(context.staff);
  });

export const talentFileFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) => z.object({ list: z.enum(["cv", "feedback"]), id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { talentFile } = await import("./talent.server");
    return talentFile(data, context.staff);
  });

export const submitEvaluationFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    z
      .object({
        kind: z.enum(EVAL_KINDS),
        targetId: ID,
        month: MONTH,
        shareDate: z.union([DAY, z.literal("")]),
        lines: z.array(LINE).min(1).max(10),
        comment: z.string().max(500),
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

export const archiveEvaluationFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) => ARCHIVE.parse(d))
  .handler(async ({ data, context }) => {
    const { archiveEvaluation } = await import("./talent.server");
    return archiveEvaluation(data, context.staff);
  });

export const addFeedbackFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    z
      .object({
        term: z.enum(FEEDBACK_TERMS),
        department: z.string().max(80),
        className: z.string().max(40),
        section: z.enum(FEEDBACK_SECTIONS),
        teacherId: ID,
        file: FILE,
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { addFeedback } = await import("./talent.server");
    return addFeedback(data, context.staff);
  });

export const archiveFeedbackFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) => ARCHIVE.parse(d))
  .handler(async ({ data, context }) => {
    const { archiveFeedback } = await import("./talent.server");
    return archiveFeedback(data, context.staff);
  });

export const createRecRequestFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    z
      .object({
        requester: z.string().max(120),
        designation: z.string().max(120),
        department: z.string().max(80),
        type: z.enum(REC_TYPES),
        count: z.number().int(),
        deadline: DAY,
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { createRecRequest } = await import("./talent.server");
    return createRecRequest(data, context.staff);
  });

export const setRequestStatusFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    z
      .object({ id: ID, status: z.enum(["Approved", "Rejected", "Filled"]), idempotencyKey: KEY })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setRequestStatus } = await import("./talent.server");
    return setRequestStatus(data, context.staff);
  });

export const addApplicantFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    z
      .object({
        name: z.string().max(120),
        applyFor: z.string().max(120),
        type: z.enum(APPLY_TYPES),
        department: z.string().max(80),
        date: DAY,
        careOf: z.string().max(120),
        cv: FILE.optional(),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { addApplicant } = await import("./talent.server");
    return addApplicant(data, context.staff);
  });

export const updateApplicantFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID,
        status: z.enum(APPLICANT_STATUS).optional(),
        feedback: z.string().max(200).optional(),
        evaluatorId: z.string().max(80).optional(),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { updateApplicant } = await import("./talent.server");
    return updateApplicant(data, context.staff);
  });

export const archiveApplicantFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) => ARCHIVE.parse(d))
  .handler(async ({ data, context }) => {
    const { archiveApplicant } = await import("./talent.server");
    return archiveApplicant(data, context.staff);
  });

export const saveInterviewFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) =>
    z
      .object({
        applicantId: ID,
        scores: z.record(z.string().max(80), z.number().int().min(0).max(5)),
        recommendation: z.enum(RECOMMENDATIONS),
        interviewDate: DAY,
        demoDate: DAY,
        expectedSalary: z.number().int().min(0).max(99_999_999),
        noticeDays: z.number().int().min(0).max(999),
        strengths: z.string().max(500),
        concerns: z.string().max(500),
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
        date: DAY,
        due: DAY,
        task: z.string().max(200),
        remark: z.string().max(200),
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
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID,
        status: z.enum(TASK_STATUS),
        doneNote: z.string().max(200),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setTaskStatus } = await import("./talent.server");
    return setTaskStatus(data, context.staff);
  });

export const archiveTaskFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.hr")])
  .inputValidator((d: unknown) => ARCHIVE.parse(d))
  .handler(async ({ data, context }) => {
    const { archiveTask } = await import("./talent.server");
    return archiveTask(data, context.staff);
  });
