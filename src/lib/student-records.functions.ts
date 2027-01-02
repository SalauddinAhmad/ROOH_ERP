// Server functions for student records. requireStaff() refuses a missing session before any read or
// write; the permission check itself lives in student-records.server.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";
import { RECORD_MAX_BYTES } from "./student-records.limits";

export const saveStudentFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        mode: z.enum(["admit", "update"]),
        studentId: z.string().min(1).max(40),
        record: z
          .string()
          .min(2)
          .max(RECORD_MAX_BYTES * 4),
        legacyUpload: z.boolean().optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveStudentRecord } = await import("./student-records.server");
    return saveStudentRecord(data.mode, data.studentId, data.record, context.staff, {
      legacyUpload: data.legacyUpload,
    });
  });

export const listStudentsFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { listStudentRecords } = await import("./student-records.server");
    return listStudentRecords(context.staff);
  });
