import { createServerFn } from "@tanstack/react-start";
import { requireStaff } from "./require-staff";

export const staffNamesFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { staffNames } = await import("./staff-names.server");
    return staffNames(context.staff);
  });
