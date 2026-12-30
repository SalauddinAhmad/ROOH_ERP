// The office's SMS gateways and login-code settings. All functions need module.settings (checked by requireStaff).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const gatewayInput = z.object({
  name: z.string().trim().min(2).max(40),
  senderId: z.string().trim().min(1).max(20),
  apiUrl: z.string().trim().max(200),
});

const smsInput = z.object({
  enabled: z.boolean(),
  provider: z.string().trim().min(1).max(40),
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

export const listSmsGatewaysFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.settings")])
  .handler(async ({ context }) => {
    const { listSmsGateways } = await import("./sms-otp.server");
    return { gateways: await listSmsGateways(context.staff) };
  });

export const addSmsGatewayFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.settings")])
  .inputValidator((d: unknown) => gatewayInput.parse(d))
  .handler(async ({ data, context }) => {
    const { addSmsGateway } = await import("./sms-otp.server");
    return addSmsGateway(context.staff, data);
  });

const dueInput = z.object({
  studentIds: z.array(z.string().trim().min(1).max(40)).max(200),
  template: z.string().trim().min(10).max(200),
});

/** Sends due reminders. Needs module.fees; amounts and phone numbers are worked out on the server. */
export const sendDueRemindersFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.fees")])
  .inputValidator((d: unknown) => dueInput.parse(d))
  .handler(async ({ data, context }) => {
    const { sendDueReminders } = await import("./sms-otp.server");
    return sendDueReminders(context.staff, data.studentIds, data.template);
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
