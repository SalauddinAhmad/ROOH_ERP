// Server functions for coursework tasks and their marks. Each passes requireStaff(); the permission
// and roster rules live in academic-tasks.server.ts, never trusted from the browser.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const TEXT = z.string().trim().min(1).max(80);
const TASK_FIELDS = z.object({
  id: z.string().min(1).max(40).optional(),
  kind: z.enum(["Home Work", "Class Work", "Class Test", "Term Project"]),
  term: z.enum(["Mid Term", "Final Term"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  className: TEXT,
  section: TEXT,
  subject: TEXT,
  title: z.string().trim().min(1).max(120),
  details: z.string().max(1000),
  fullMarks: z.number().int().min(1).max(200),
});

export const saveTaskFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => TASK_FIELDS.parse(d))
  .handler(async ({ data, context }) => {
    const { saveTask } = await import("./academic-tasks.server");
    return saveTask(context.staff, data);
  });

export const setTaskMarksFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        taskId: z.string().min(1).max(40),
        marks: z.record(z.string().min(1).max(40), z.number().min(0).max(200)),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setTaskMarks } = await import("./academic-tasks.server");
    return setTaskMarks(context.staff, data.taskId, data.marks);
  });

export const archiveTaskFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: z.string().min(1).max(40) }).parse(d))
  .handler(async ({ data, context }) => {
    const { archiveTask } = await import("./academic-tasks.server");
    return archiveTask(context.staff, data.id);
  });

export const listTasksFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ className: TEXT, section: TEXT }).parse(d))
  .handler(async ({ data, context }) => {
    const { listTasks } = await import("./academic-tasks.server");
    return listTasks(context.staff, data.className, data.section);
  });
