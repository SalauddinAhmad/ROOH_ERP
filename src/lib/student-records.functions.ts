// Server functions for student master records. requireStaff() refuses a missing session before any
// read or write; the permission check itself lives in student-records.server.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const STATUS = z.enum(["active", "left", "transferred", "inactive"]);

export const saveStudentFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        studentId: z.string().min(1).max(40),
        name: z.string().min(1).max(160),
        className: z.string().max(40).nullable(),
        section: z.string().max(10).nullable(),
        roll: z.string().max(20).nullable(),
        branchId: z.string().max(40).nullable(),
        sessionId: z.string().max(40).nullable(),
        status: STATUS,
        guardianName: z.string().max(160).nullable(),
        guardianPhone: z.string().max(30).nullable(),
        profile: z.record(
          z.string().max(60),
          z.union([z.string().max(2000), z.number(), z.boolean(), z.null()]),
        ),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveStudentRecord } = await import("./student-records.server");
    return saveStudentRecord(data, context.staff);
  });

export const listStudentsFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { listStudentRecords } = await import("./student-records.server");
    return listStudentRecords(context.staff);
  });
