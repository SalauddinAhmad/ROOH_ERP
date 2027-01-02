// Server functions for attendance and term exam marks. Each call passes requireStaff(), so a missing
// session is refused on the server. The permission, school-day and roster rules live in
// academic-records.server.ts, never trusted from the browser.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const TEXT = z.string().trim().min(1).max(80);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const MARK = z.enum(["P", "A", "L"]);
const TERM = z.enum(["Mid Term", "Final Term"]);

export const saveAttendanceFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        className: TEXT,
        section: TEXT,
        date: DAY,
        special: z.boolean(),
        marks: z.record(z.string().min(1).max(80), MARK),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveAttendance } = await import("./academic-records.server");
    return saveAttendance(context.staff, data);
  });

export const loadAttendanceFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ className: TEXT, section: TEXT, date: DAY }).parse(d))
  .handler(async ({ data, context }) => {
    const { loadAttendance } = await import("./academic-records.server");
    return loadAttendance(context.staff, data.className, data.section, data.date);
  });

export const saveExamMarksFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        term: TERM,
        className: TEXT,
        section: TEXT,
        subject: TEXT,
        marks: z.record(z.string().min(1).max(80), z.number()),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveExamMarks } = await import("./academic-records.server");
    return saveExamMarks(context.staff, data);
  });

export const loadExamMarksFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ term: TERM, className: TEXT, section: TEXT, subject: TEXT }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { loadExamMarks } = await import("./academic-records.server");
    return loadExamMarks(context.staff, data.term, data.className, data.section, data.subject);
  });

export const studentAttendanceFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ studentId: z.string().min(1).max(40) }).parse(d))
  .handler(async ({ data, context }) => {
    const { studentAttendance } = await import("./academic-records.server");
    return studentAttendance(context.staff, data.studentId);
  });

export const attendanceDaySummaryFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { attendanceDaySummary } = await import("./academic-records.server");
    return attendanceDaySummary(data.date);
  });
