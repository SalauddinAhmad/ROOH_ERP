// Server functions for the staff directory. Each call passes requireStaff(), so a missing session
// or permission is refused on the server before any data is read or written.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

export const listStaffDirectoryFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("staff.view")])
  .handler(async () => {
    const { listStaffDirectory } = await import("./staff-directory.server");
    return listStaffDirectory();
  });

export const createStaffDirectoryFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("staff.manage")])
  .inputValidator((d: unknown) => z.object({ record: z.unknown() }).parse(d))
  .handler(async ({ data, context }) => {
    const { createStaffDirectory } = await import("./staff-directory.server");
    return createStaffDirectory(data.record, context.staff);
  });

export const updateStaffProfileFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("staff.manage")])
  .inputValidator((d: unknown) =>
    z.object({ employeeId: z.string().max(40), record: z.unknown() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { updateStaffProfile } = await import("./staff-directory.server");
    return updateStaffProfile(data.employeeId.trim(), data.record, context.staff);
  });

export const changeStaffRoleFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("staff.manage")])
  .inputValidator((d: unknown) =>
    z.object({ employeeId: z.string().max(40), role: z.string().max(40) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { changeStaffRole } = await import("./staff-directory.server");
    return changeStaffRole(data.employeeId.trim(), data.role, context.staff);
  });

export const setStaffLoginActiveFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("staff.manage")])
  .inputValidator((d: unknown) =>
    z.object({ employeeId: z.string().max(40), active: z.boolean() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setStaffLoginActive } = await import("./staff-directory.server");
    return setStaffLoginActive(data.employeeId.trim(), data.active, context.staff);
  });
