// Server functions for the staff login page. Every call passes through requireStaff("staff.manage"),
// so a missing session or permission is refused on the server before any data is read or written.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const createInput = z.object({
  employeeId: z.string().max(40),
  name: z.string().max(120),
  role: z.string().max(40),
  username: z.string().max(40).nullable(),
});

export const listStaffAccountsFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("staff.manage")])
  .handler(async () => {
    const { listStaffAccounts } = await import("./staff-accounts.server");
    return listStaffAccounts();
  });

export const createStaffAccountFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("staff.manage")])
  .inputValidator((d: unknown) => createInput.parse(d))
  .handler(async ({ data, context }) => {
    const { createStaffAccount } = await import("./staff-accounts.server");
    const username = data.username?.trim().toLowerCase() || null;
    return createStaffAccount(
      { ...data, employeeId: data.employeeId.trim(), username },
      context.staff,
    );
  });

export const resetStaffAccountPasswordFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("staff.manage")])
  .inputValidator((d: unknown) => z.object({ employeeId: z.string().max(40) }).parse(d))
  .handler(async ({ data, context }) => {
    const { resetStaffAccountPassword } = await import("./staff-accounts.server");
    return resetStaffAccountPassword(data.employeeId.trim(), context.staff);
  });
