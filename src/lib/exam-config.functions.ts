// Server functions for exam configuration and decisions. Each passes requireStaff(), so a missing
// session is refused on the server. The permission, roster and maker≠checker rules live in
// exam-config.server.ts, never trusted from the browser.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const TEXT = z.string().trim().min(1).max(80);
const TERM = z.enum(["Mid Term", "Final Term"]);
const MARK10 = z.number().min(0).max(10);
const RATING = z.enum(["", "Excellent", "Very Good", "Good", "Needs Improvement"]);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const PART = z.number().int().min(0).max(100);

export const saveWeightsFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ className: TEXT, subject: TEXT, exam: PART, ct: PART, cw: PART, hw: PART }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveWeights } = await import("./exam-config.server");
    return saveWeights(context.staff, data);
  });

export const loadWeightsFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ className: TEXT }).parse(d))
  .handler(async ({ data, context }) => {
    const { loadWeights } = await import("./exam-config.server");
    return loadWeights(context.staff, data.className);
  });

const BAND = z.object({
  grade: z.string().trim().min(1).max(10),
  min: z.number().min(0).max(100),
  point: z.number().min(0).max(10),
  remark: z.string().max(80).optional(),
});

export const saveGradesFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ scope: z.string().max(80), bands: z.array(BAND).min(1).max(20) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveGrades } = await import("./exam-config.server");
    return saveGrades(context.staff, data.scope, data.bands);
  });

export const loadGradesFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ className: z.string().max(80).nullable() }).parse(d))
  .handler(async ({ data, context }) => {
    const { loadGrades } = await import("./exam-config.server");
    return loadGrades(context.staff, data.className);
  });

export const saveClassPerfFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        term: TERM,
        className: TEXT,
        section: TEXT,
        subject: TEXT,
        marks: z.record(z.string().min(1).max(80), MARK10),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveClassPerf } = await import("./exam-config.server");
    return saveClassPerf(context.staff, data);
  });

export const loadClassPerfFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ term: TERM, className: TEXT, section: TEXT, subject: TEXT }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { loadClassPerf } = await import("./exam-config.server");
    return loadClassPerf(context.staff, data);
  });

const BEHAVIOUR = z.object({
  punctuality: RATING,
  behavior: RATING,
  cleanliness: RATING,
  handwriting: RATING,
  comments: z.string().max(500),
});

export const saveBehaviourFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        term: TERM,
        className: TEXT,
        section: TEXT,
        rows: z.record(z.string().min(1).max(80), BEHAVIOUR),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveBehaviour } = await import("./exam-config.server");
    return saveBehaviour(context.staff, data);
  });

export const loadBehaviourFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ term: TERM, className: TEXT, section: TEXT }).parse(d))
  .handler(async ({ data, context }) => {
    const { loadBehaviour } = await import("./exam-config.server");
    return loadBehaviour(context.staff, data);
  });

export const setPublishedFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ term: TERM, className: TEXT, section: TEXT, published: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setPublished } = await import("./exam-config.server");
    return setPublished(context.staff, data);
  });

export const setEligibilityFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        term: TERM,
        studentIds: z.array(z.string().min(1).max(80)).min(1).max(500),
        status: z.enum(["Pending", "Approved", "Rejected"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setEligibility } = await import("./exam-config.server");
    return setEligibility(context.staff, data);
  });

export const requestPassFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        term: TERM,
        studentId: z.string().min(1).max(80),
        exam: TEXT,
        start: DAY,
        end: DAY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { requestPass } = await import("./exam-config.server");
    return requestPass(context.staff, data);
  });

export const decidePassFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().min(1).max(40), status: z.enum(["Approved", "Rejected"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { decidePass } = await import("./exam-config.server");
    return decidePass(context.staff, data);
  });

export const addScheduleFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        examType: z.enum(["Class Test", "Mid Term", "Final Term"]),
        className: TEXT,
        title: z.string().trim().min(1).max(120),
        file: z
          .object({
            name: z.string().trim().min(1).max(120),
            type: z.string().max(40),
            size: z
              .number()
              .int()
              .min(1)
              .max(2 * 1024 * 1024),
            data: z.string().max(2_800_000),
          })
          .optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { addSchedule } = await import("./exam-config.server");
    return addSchedule(context.staff, data);
  });

export const removeScheduleFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: z.string().min(1).max(40) }).parse(d))
  .handler(async ({ data, context }) => {
    const { removeSchedule } = await import("./exam-config.server");
    return removeSchedule(context.staff, data.id);
  });

export const listSchedulesFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { listSchedules } = await import("./exam-config.server");
    return listSchedules(context.staff);
  });

export const loadEligibilityFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ term: TERM }).parse(d))
  .handler(async ({ data, context }) => {
    const { loadEligibility } = await import("./exam-config.server");
    return loadEligibility(context.staff, data.term);
  });

export const clearClassGradesFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ className: TEXT }).parse(d))
  .handler(async ({ data, context }) => {
    const { clearClassGrades } = await import("./exam-config.server");
    return clearClassGrades(context.staff, data.className);
  });

export const listPassesFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { listPasses } = await import("./exam-config.server");
    return listPasses(context.staff);
  });

export const getScheduleFileFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: z.string().min(1).max(40) }).parse(d))
  .handler(async ({ data, context }) => {
    const { getScheduleFile } = await import("./exam-config.server");
    return getScheduleFile(context.staff, data.id);
  });

export const loadPublishedFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ term: TERM, className: TEXT, section: TEXT }).parse(d))
  .handler(async ({ data, context }) => {
    const { loadPublished } = await import("./exam-config.server");
    return loadPublished(context.staff, data);
  });

const MONTH_PERIOD = z.object({
  term: TERM,
  className: TEXT,
  section: TEXT,
  from: DAY,
  to: DAY,
});

export const createMonthlyFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => MONTH_PERIOD.parse(d))
  .handler(async ({ data, context }) => {
    const { createMonthly } = await import("./exam-monthly.server");
    return createMonthly(context.staff, data);
  });

export const setMonthlyPublishedFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ id: z.string().min(1).max(40), published: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setMonthlyPublished } = await import("./exam-monthly.server");
    return setMonthlyPublished(context.staff, data.id, data.published);
  });

export const archiveMonthlyFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: z.string().min(1).max(40) }).parse(d))
  .handler(async ({ data, context }) => {
    const { archiveMonthly } = await import("./exam-monthly.server");
    return archiveMonthly(context.staff, data.id);
  });

export const listMonthlyFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { listMonthly } = await import("./exam-monthly.server");
    return listMonthly(context.staff);
  });

const PROMOTE = z.object({
  studentIds: z.array(z.string().min(1).max(40)).min(1).max(500),
  toSession: z.string().min(1).max(20),
  toClass: z.string().max(40),
  toSection: z.string().max(20),
  promotionType: z.enum(["Passed", "Failed", "Conditional"]),
});

export const promoteStudentsFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => PROMOTE.parse(d))
  .handler(async ({ data, context }) => {
    const { promoteStudents } = await import("./exam-promotion.server");
    return promoteStudents(context.staff, data);
  });

export const listPromotionsFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ studentIds: z.array(z.string().min(1).max(40)).max(2000) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { listPromotions } = await import("./exam-promotion.server");
    return listPromotions(context.staff, data.studentIds);
  });
