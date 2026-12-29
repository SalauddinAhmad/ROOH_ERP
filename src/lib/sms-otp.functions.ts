// The office's SMS and login-code settings. Both functions need module.settings (checked by requireStaff).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const smsInput = z.object({
  enabled: z.boolean(),
  provider: z.string().trim().min(1).max(40),
  senderId: z.string().trim().min(1).max(20),
  apiUrl: z.string().trim().max(200),
  otpMinutes: z.number().int().min(1).max(30),
  maxTries: z.number().int().min(1).max(10),
  resendSeconds: z.number().int().min(0).max(600),
  template: z.string().trim().min(10).max(200),
});

export const getSmsSettingsFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.settings")])
  .handler(async ({ context }) => {
    const { getSmsSettings } = await import("./sms-otp.server");
    return { settings: await getSmsSettings(context.staff) };
  });

/** Provider status for the fees screens (due report). Needs module.fees; carries no key and no URL. */
export const getSmsStatusFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.fees")])
  .handler(async () => {
    const { getSmsStatus } = await import("./sms-otp.server");
    return getSmsStatus();
  });

export const saveSmsSettingsFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.settings")])
  .inputValidator((d: unknown) => smsInput.parse(d))
  .handler(async ({ data, context }) => {
    const { saveSmsSettings } = await import("./sms-otp.server");
    return saveSmsSettings(context.staff, data);
  });
