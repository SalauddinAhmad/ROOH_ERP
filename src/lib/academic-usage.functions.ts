// Server function: asks whether a class-section or subject is used in server-side class work, before
// the browser deletes or renames it. Staff only (requireStaff); the rule lives in academic-usage.server.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const TEXT = (max: number) => z.string().trim().min(1).max(max);

const QUERY = z
  .object({
    className: TEXT(80),
    section: TEXT(40).optional(),
    subject: TEXT(60).optional(),
  })
  .refine((q) => (q.section === undefined) !== (q.subject === undefined), {
    message: "Give exactly one of section or subject",
  });

export const academicUseFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => QUERY.parse(d))
  .handler(async ({ data, context }) => {
    const { academicUse } = await import("./academic-usage.server");
    return academicUse(context.staff, data);
  });
