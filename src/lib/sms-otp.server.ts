// Guardian login codes (SMS), SMS gateways and their settings. Server only.
// A code is sent only after the guardian's password has been checked (guardianSignInFn calls startGuardianOtp).
// Gateways are added from the dashboard (name, sender ID, https API URL). The API key is read from the
// server environment (SMS_API_KEY) and is never stored, returned or logged.
import { randomInt, randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  auditLog,
  guardianLogins,
  guardianOtps,
  smsGateways,
  smsSettings,
  students,
} from "./db/schema";
import { sha256, type StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";
import { chargeStates } from "./finance-fees.server";

const ROW = "default";
const SMS_OFF = "Not connected";
const BAD_CODE = "The code is not correct.";
const HTTPS = /^https:\/\/\S+$/;

export const SMS_DEFAULTS = {
  enabled: false,
  provider: SMS_OFF,
  otpMinutes: 10,
  maxTries: 5,
  resendSeconds: 60,
  template: "Your ROOH login code is {code}. Valid for {minutes} minutes. Do not share it.",
} as const;

export interface SmsSettingsInput {
  enabled: boolean;
  /** "Not connected" or the name of a gateway in the list. */
  provider: string;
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

export interface SmsGatewayInput {
  name: string;
  senderId: string;
  apiUrl: string;
}

export interface SmsGatewayView extends SmsGatewayInput {
  id: string;
}

type Result = { ok: true } | { ok: false; message: string };
const deny = (message: string) => ({ ok: false as const, message });
const norm = (id: string) => id.trim().toUpperCase();
const maskPhone = (p: string) =>
  p.length > 4 ? `${"•".repeat(Math.max(0, p.length - 4))}${p.slice(-4)}` : p;

/** Returns a reason the settings cannot be saved, or null when they are fine. Gateway existence is checked in the DB. */
export function checkSmsSettings(i: SmsSettingsInput): string | null {
  if (i.enabled && i.provider === SMS_OFF)
    return "Choose an SMS gateway before turning login codes on";
  if (!i.template.includes("{code}")) return "The message must contain {code}";
  return null;
}

/** Returns a reason the gateway cannot be added, or null when it is fine. */
export function checkSmsGateway(g: SmsGatewayInput): string | null {
  if (g.name.trim().length < 2 || g.name.trim().length > 40)
    return "The gateway name must be 2 to 40 characters";
  if (g.name.trim() === SMS_OFF) return "That name is reserved";
  if (g.senderId.trim().length < 1 || g.senderId.trim().length > 20)
    return "The sender ID must be 1 to 20 characters";
  if (!HTTPS.test(g.apiUrl.trim()) || g.apiUrl.trim().length > 200)
    return "The API URL must start with https:// (from the provider)";
  return null;
}

async function readSettings(): Promise<SmsSettingsInput & { updatedAt: string | null }> {
  const { db } = getDb();
  const [row] = await db.select().from(smsSettings).where(eq(smsSettings.id, ROW));
  if (!row) return { ...SMS_DEFAULTS, updatedAt: null };
  return {
    enabled: row.enabled,
    provider: row.provider,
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

/** The gateways the office added. Needs module.settings. */
export async function listSmsGateways(actor: StaffIdentity): Promise<SmsGatewayView[] | null> {
  if (!serverPermsOf(actor.role).includes("module.settings")) return null;
  const { db } = getDb();
  const rows = await db.select().from(smsGateways);
  return rows
    .map((r) => ({ id: r.id, name: r.name, senderId: r.senderId, apiUrl: r.apiUrl }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Adds a gateway from the dashboard. Needs module.settings. Audited. Its key is set on the server as SMS_API_KEY. */
export async function addSmsGateway(actor: StaffIdentity, input: SmsGatewayInput): Promise<Result> {
  if (!serverPermsOf(actor.role).includes("module.settings"))
    return deny("You do not have permission to add an SMS gateway");
  const problem = checkSmsGateway(input);
  if (problem) return deny(problem);
  const name = input.name.trim();
  const { db } = getDb();
  const [taken] = await db
    .select({ id: smsGateways.id })
    .from(smsGateways)
    .where(eq(smsGateways.name, name));
  if (taken) return deny("A gateway with this name already exists");
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.insert(smsGateways).values({
      id: randomUUID(),
      name,
      senderId: input.senderId.trim(),
      apiUrl: input.apiUrl.trim(),
      createdBy: actor.employeeId,
      createdAt: now,
      updatedAt: now,
    });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "sms.gateway_added",
      entity: "sms_gateways",
      entityId: name,
      details: { senderId: input.senderId.trim() },
    });
  });
  return { ok: true as const };
}

/** Saves the login-code settings. Needs module.settings. Audited; the key is not part of it. */
export async function saveSmsSettings(
  actor: StaffIdentity,
  input: SmsSettingsInput,
): Promise<Result> {
  if (!serverPermsOf(actor.role).includes("module.settings"))
    return deny("You do not have permission to change SMS settings");
  const problem = checkSmsSettings(input);
  if (problem) return deny(problem);
  const { db } = getDb();
  if (input.provider !== SMS_OFF) {
    const [gw] = await db
      .select({ id: smsGateways.id })
      .from(smsGateways)
      .where(eq(smsGateways.name, input.provider));
    if (!gw) return deny("Choose a gateway from the list, or add it first");
  }
  const now = new Date();
  const values = { ...input, template: input.template.trim() };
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
        otpMinutes: input.otpMinutes,
        maxTries: input.maxTries,
        resendSeconds: input.resendSeconds,
      },
    });
  });
  return { ok: true as const };
}

/** Sends one SMS through the chosen gateway. The URL must be https and redirects are refused, so the key stays put. */
export async function sendSms(
  gw: { apiUrl: string; senderId: string },
  to: string,
  text: string,
): Promise<void> {
  const key = process.env["SMS_API_KEY"];
  if (!key) throw new Error("SMS_API_KEY is not set on the server");
  const res = await fetch(gw.apiUrl, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({ to, from: gw.senderId, message: text }),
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
  const [gw] = await db
    .select({ senderId: smsGateways.senderId, apiUrl: smsGateways.apiUrl })
    .from(smsGateways)
    .where(eq(smsGateways.name, cfg.provider));
  if (!gw)
    return {
      kind: "failed",
      message: "Login codes are on but no SMS gateway is chosen. Please contact the school office.",
    };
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
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const codeHash = await sha256(`otp:${id}:${code}`);
  // Check and save together, so sign-ins arriving at once send one SMS, not one each.
  const alreadySent = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"guardian_otp:" + id}))`);
    const [pending] = await tx
      .select({ sentAt: guardianOtps.sentAt })
      .from(guardianOtps)
      .where(eq(guardianOtps.studentId, id));
    const now = Date.now();
    // A resend inside the wait time sends nothing: the code already sent is still good.
    if (pending && now - pending.sentAt.getTime() < cfg.resendSeconds * 1000) return true;
    const row = {
      codeHash,
      expiresAt: new Date(now + cfg.otpMinutes * 60_000),
      tries: 0,
      sentAt: new Date(now),
    };
    await tx
      .insert(guardianOtps)
      .values({ studentId: id, ...row })
      .onConflictDoUpdate({ target: guardianOtps.studentId, set: row });
    return false;
  });
  if (alreadySent) return { kind: "sent", maskedPhone: maskPhone(phone) };
  const text = cfg.template
    .replaceAll("{code}", code)
    .replaceAll("{minutes}", String(cfg.otpMinutes));
  try {
    await sendSms(gw, phone, text);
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
export async function verifyGuardianOtp(studentId: string, code: string): Promise<Result> {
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

export type DueRemindersResult =
  | { ok: true; sent: number; failed: number; noPhone: number; noDue: number }
  | { ok: false; message: string };

const DUE_LIMIT = 200;

/** "2026-01" -> "Jan 2026", the same wording the fee screens use. */
const monthText = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y!, mo! - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
};

/**
 * Sends one due reminder per student to the guardian phone held on the server. The amount and months are
 * worked out here from the charges, not taken from the browser. Needs module.fees. Audited (counts only).
 */
export async function sendDueReminders(
  actor: StaffIdentity,
  studentIds: string[],
  template: string,
): Promise<DueRemindersResult> {
  if (!serverPermsOf(actor.role).includes("module.fees"))
    return deny("You do not have permission to send fee reminders");
  const ids = [...new Set(studentIds)];
  if (ids.length > DUE_LIMIT) return deny(`Send at most ${DUE_LIMIT} reminders at a time`);
  const cfg = await readSettings();
  if (cfg.provider === SMS_OFF)
    return deny("Choose an SMS gateway in Guardian login code (SMS) first");
  const { db } = getDb();
  const [gw] = await db
    .select({ senderId: smsGateways.senderId, apiUrl: smsGateways.apiUrl })
    .from(smsGateways)
    .where(eq(smsGateways.name, cfg.provider));
  if (!gw) return deny("The chosen SMS gateway is missing. Add it again.");

  let sent = 0;
  let failed = 0;
  let noPhone = 0;
  let noDue = 0;
  for (const id of ids) {
    const [st] = await db
      .select({ name: students.name, phone: students.guardianPhone, status: students.status })
      .from(students)
      .where(eq(students.studentId, id));
    if (!st || st.status !== "Active") {
      noDue++;
      continue;
    }
    const charges = await chargeStates(db, id);
    const due = charges.reduce((a, c) => a + c.due, 0);
    if (due <= 0) {
      noDue++;
      continue;
    }
    const phone = (st.phone ?? "").replace(/[\s-]/g, "");
    if (!/^\+?\d{8,15}$/.test(phone)) {
      noPhone++;
      continue;
    }
    const months = [...new Set(charges.filter((c) => c.due > 0).map((c) => c.month))].sort();
    const values: Record<string, string> = {
      name: st.name,
      id,
      due: Math.round(due).toLocaleString("en-IN"),
      months: months.map(monthText).join(", "),
    };
    const text = template.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? "");
    try {
      await sendSms(gw, phone, text);
      sent++;
    } catch (e) {
      failed++;
      console.error(
        "[sms] due reminder not sent:",
        e instanceof Error ? e.message : "unknown error",
      );
    }
  }
  await db.insert(auditLog).values({
    actorId: actor.employeeId,
    action: "sms.due_sent",
    entity: "fee_charges",
    entityId: "due-reminders",
    details: { requested: ids.length, sent, failed, noPhone, noDue },
  });
  return { ok: true, sent, failed, noPhone, noDue };
}
