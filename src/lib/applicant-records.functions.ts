// Server functions for admission applications. Each one is gated by requireStaff() and checked again in the server module.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";
import { RECORD_MAX_BYTES } from "./student-records.limits";

export const saveApplicantFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        mode: z.enum(["submit", "update"]),
        record: z
          .string()
          .min(2)
          .max(RECORD_MAX_BYTES * 4),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveApplicantRecord } = await import("./applicant-records.server");
    return saveApplicantRecord(data.mode, data.record, context.staff);
  });

export const listApplicantsFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { listApplicantRecords } = await import("./applicant-records.server");
    return { rows: (await listApplicantRecords(context.staff)) ?? [] };
  });
