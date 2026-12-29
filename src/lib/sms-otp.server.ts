// Guardian login codes (SMS) and the SMS gateway settings. Server only.
// A code is sent only after the guardian's password has been checked (guardianSignInFn calls startGuardianOtp).
// The API key is read from the server environment (SMS_API_KEY) and is never stored, returned or logged.
import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, guardianLogins, guardianOtps, smsSettings, students } from "./db/schema";
import { sha256, type StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";

const ROW = "default";
const SMS_OFF = "Not connected";
const BAD_CODE = "The code is not correct.";
const HTTPS = /^https:\/\/\S+$/;

export const SMS_DEFAULTS = {
  enabled: false,
  provider: SMS_OFF,
  senderId: "ROOH",
  apiUrl: "",
  otpMinutes: 10,
  maxTries: 5,
  resendSeconds: 60,
  template: "Your ROOH login code is {code}. Valid for {minutes} minutes. Do not share it.",
} as const;

export interface SmsSettingsInput {
  enabled: boolean;
  provider: string;
  senderId: string;
  apiUrl: string;
  otpMinutes: number;
  maxTries: number;
  resendSeconds: number;
  template: string;
}

export interface SmsSettingsView extends SmsSettingsInput {
  /** Only whether the server has the key, never the key. */
  apiKeySet: boolean;
  updatedAt: string | null;
}

const deny = (message: string) => ({ ok: false as const, message });
const norm = (id: string) => id.trim().toUpperCase();
const maskPhone = (p: string) =>
  p.length > 4 ? `${"•".repeat(Math.max(0, p.length - 4))}${p.slice(-4)}` : p;

/** Returns a reason the settings cannot be saved, or null when they are fine. */
export function checkSmsSettings(i: SmsSettingsInput): string | null {
  if (i.apiUrl && !HTTPS.test(i.apiUrl)) return "The API URL must start with https://";
  if (i.enabled) {
    if (i.provider === SMS_OFF) return "Choose an SMS provider before turning login codes on";
    if (!HTTPS.test(i.apiUrl))
      return "Enter the provider's https:// API URL before turning login codes on";
  }
  if (!i.template.includes("{code}")) return "The message must contain {code}";
  return null;
}

async function readSettings(): Promise<SmsSettingsInput & { updatedAt: string | null }> {
  const { db } = getDb();
  const [row] = await db.select().from(smsSettings).where(eq(smsSettings.id, ROW));
  if (!row) return { ...SMS_DEFAULTS, updatedAt: null };
  return {
    enabled: row.enabled,
    provider: row.provider,
    senderId: row.senderId,
    apiUrl: row.apiUrl,
    otpMinutes: row.otpMinutes,
    maxTries: row.maxTries,
    resendSeconds: row.resendSeconds,
    template: row.template,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Only the provider name and on/off, for screens that just need to know if an SMS service is chosen. No secrets. */
export async function getSmsStatus(): Promise<{ enabled: boolean; provider: string }> {
  const s = await readSettings();
  return { enabled: s.enabled, provider: s.provider };
}

/** The office's view of the SMS settings. Needs module.settings. */
export async function getSmsSettings(actor: StaffIdentity): Promise<SmsSettingsView | null> {
  if (!serverPermsOf(actor.role).includes("module.settings")) return null;
  const s = await readSettings();
  return { ...s, apiKeySet: Boolean(process.env["SMS_API_KEY"]) };
}

/** Saves the SMS settings. Needs module.settings. Audited; the key is not part of it. */
export async function saveSmsSettings(
  actor: StaffIdentity,
  input: SmsSettingsInput,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!serverPermsOf(actor.role).includes("module.settings"))
    return deny("You do not have permission to change SMS settings");
  const problem = checkSmsSettings(input);
  if (problem) return deny(problem);
  const { db } = getDb();
  const now = new Date();
  const values = { ...input, senderId: input.senderId.trim(), template: input.template.trim() };
  await db.transaction(async (tx) => {
    await tx
      .insert(smsSettings)
      .values({ id: ROW, ...values, updatedBy: actor.employeeId, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({
        target: smsSettings.id,
        set: { ...values, updatedBy: actor.employeeId, updatedAt: now },
      });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "sms.settings_saved",
      entity: "sms_settings",
      entityId: ROW,
      details: {
        enabled: input.enabled,
        provider: input.provider,
        senderId: values.senderId,
        otpMinutes: input.otpMinutes,
        maxTries: input.maxTries,
        resendSeconds: input.resendSeconds,
      },
    });
  });
  return { ok: true as const };
}

/** Sends one SMS through the school's gateway. The URL must be https and redirects are refused, so the key stays put. */
async function sendSms(
  cfg: { apiUrl: string; senderId: string },
  to: string,
  text: string,
): Promise<void> {
  const key = process.env["SMS_API_KEY"];
  if (!key) throw new Error("SMS_API_KEY is not set on the server");
  const res = await fetch(cfg.apiUrl, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ to, from: cfg.senderId, message: text }),
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`SMS gateway answered ${res.status}`);
}

export type OtpStart =
  { kind: "skip" } | { kind: "sent"; maskedPhone: string } | { kind: "failed"; message: string };

/**
 * Called only after the password is right. Creates a fresh code and sends it to the guardian's number.
 * "skip" means login codes are off, so the sign-in goes on without one.
 */
export async function startGuardianOtp(studentId: string): Promise<OtpStart> {
  const id = norm(studentId);
  const cfg = await readSettings();
  if (!cfg.enabled) return { kind: "skip" };
  const { db } = getDb();
  const [student] = await db
    .select({ phone: students.guardianPhone })
    .from(students)
    .where(eq(students.studentId, id));
  const phone = (student?.phone ?? "").replace(/[\s-]/g, "");
  if (!/^\+?\d{8,15}$/.test(phone))
    return {
      kind: "failed",
      message: "No guardian mobile number on file. Please contact the school office.",
    };
  const [pending] = await db
    .select({ sentAt: guardianOtps.sentAt })
    .from(guardianOtps)
    .where(eq(guardianOtps.studentId, id));
  const now = Date.now();
  // A resend inside the wait time sends nothing: the code already sent is still good.
  if (pending && now - pending.sentAt.getTime() < cfg.resendSeconds * 1000)
    return { kind: "sent", maskedPhone: maskPhone(phone) };
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const codeHash = await sha256(`otp:${id}:${code}`);
  const row = {
    codeHash,
    expiresAt: new Date(now + cfg.otpMinutes * 60_000),
    tries: 0,
    sentAt: new Date(now),
  };
  await db
    .insert(guardianOtps)
    .values({ studentId: id, ...row })
    .onConflictDoUpdate({ target: guardianOtps.studentId, set: row });
  const text = cfg.template
    .replaceAll("{code}", code)
    .replaceAll("{minutes}", String(cfg.otpMinutes));
  try {
    await sendSms(cfg, phone, text);
  } catch (e) {
    // Never keep a code the guardian did not receive.
    console.error("[sms] login code not sent:", e instanceof Error ? e.message : "unknown error");
    await db.delete(guardianOtps).where(eq(guardianOtps.studentId, id));
    return {
      kind: "failed",
      message: "We could not send the login code. Please try again, or contact the school office.",
    };
  }
  return { kind: "sent", maskedPhone: maskPhone(phone) };
}

/**
 * Checks the code the guardian typed. A right code clears the pending row and marks the phone verified.
 * Wrong codes count; at the limit the code is dead and a new sign-in is needed.
 */
export async function verifyGuardianOtp(
  studentId: string,
  code: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const id = norm(studentId);
  const cfg = await readSettings();
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(guardianOtps)
      .where(eq(guardianOtps.studentId, id))
      .for("update");
    if (!row) return deny(BAD_CODE);
    if (row.expiresAt.getTime() < Date.now())
      return deny("The code has expired. Please sign in again.");
    if (row.tries >= cfg.maxTries) return deny("Too many wrong codes. Please sign in again.");
    // The login must still be open and the student still Active, as at sign-in.
    const [login] = await tx
      .select({ active: guardianLogins.active })
      .from(guardianLogins)
      .where(eq(guardianLogins.studentId, id));
    const [student] = await tx
      .select({ status: students.status })
      .from(students)
      .where(eq(students.studentId, id));
    if (!login?.active || student?.status !== "Active") return deny(BAD_CODE);
    const given = code.trim();
    const hash = /^\d{6}$/.test(given) ? await sha256(`otp:${id}:${given}`) : "";
    if (hash !== row.codeHash) {
      await tx
        .update(guardianOtps)
        .set({ tries: row.tries + 1 })
        .where(eq(guardianOtps.studentId, id));
      return deny(BAD_CODE);
    }
    await tx.delete(guardianOtps).where(eq(guardianOtps.studentId, id));
    await tx
      .update(guardianLogins)
      .set({ phoneVerified: true, updatedAt: new Date() })
      .where(eq(guardianLogins.studentId, id));
    return { ok: true as const };
  });
}
