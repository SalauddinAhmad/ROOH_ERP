// Guardian (parent) app logins, server side. Passwords are PBKDF2-hashed here and never leave the server.
// Lockout counts live in guardian_logins, so it holds across browsers and restarts.
// Every call that changes a login is audited. Nothing here logs a password.
import { and, eq } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, authSessions, guardianLogins, students } from "./db/schema";
import { hashPassword, verifyPassword, type StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";

export const GUARDIAN_MIN_PASSWORD = 6;
export const GUARDIAN_MAX_PASSWORD = 64;
export const GUARDIAN_MAX_FAILS = 5;
export const GUARDIAN_LOCK_MS = 5 * 60_000;

const norm = (id: string) => id.trim().toUpperCase();
const deny = (message: string) => ({ ok: false as const, message });

/** The office sets or resets a guardian password. Needs module.settings. */
export async function setGuardianPassword(
  studentId: string,
  password: string,
  actor: StaffIdentity,
): Promise<{ ok: true; studentId: string } | { ok: false; message: string }> {
  if (!serverPermsOf(actor.role).includes("module.settings"))
    return deny("You do not have permission to set guardian passwords");
  const id = norm(studentId);
  if (password.length < GUARDIAN_MIN_PASSWORD)
    return deny(`Password must be at least ${GUARDIAN_MIN_PASSWORD} characters`);
  if (password.length > GUARDIAN_MAX_PASSWORD) return deny("Password is too long");
  if (/^(\d)\1+$/.test(password)) return deny("Choose a less obvious password");
  const { db } = getDb();
  const [student] = await db
    .select({ studentId: students.studentId })
    .from(students)
    .where(eq(students.studentId, id));
  if (!student) return deny("Student ID not found");
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    // A reset clears the phone check and any lockout. The open or closed state is kept.
    await tx
      .insert(guardianLogins)
      .values({ studentId: id, passwordHash, phoneVerified: false })
      .onConflictDoUpdate({
        target: guardianLogins.studentId,
        set: {
          passwordHash,
          phoneVerified: false,
          failedAttempts: 0,
          lockedUntil: null,
          updatedAt: new Date(),
        },
      });
    // The old password's sessions end with it: the guardian signs in again with the new one.
    await tx
      .delete(authSessions)
      .where(and(eq(authSessions.kind, "guardian"), eq(authSessions.subjectId, id)));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "guardian.password_set",
      entity: "guardian_logins",
      entityId: id,
      details: {},
    });
  });
  return { ok: true, studentId: id };
}

/** Opens or closes a guardian login. Needs module.settings. A login must exist first. */
export async function setGuardianActive(
  studentId: string,
  active: boolean,
  actor: StaffIdentity,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!serverPermsOf(actor.role).includes("module.settings"))
    return deny("You do not have permission to change guardian logins");
  const id = norm(studentId);
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [login] = await tx
      .select({ studentId: guardianLogins.studentId })
      .from(guardianLogins)
      .where(eq(guardianLogins.studentId, id))
      .for("update");
    if (!login) return deny("Set a password for this student first");
    await tx
      .update(guardianLogins)
      .set({ active, updatedAt: new Date() })
      .where(eq(guardianLogins.studentId, id));
    if (!active) {
      // A closed login ends its portal sessions, so they cannot return when the login is reopened.
      await tx
        .delete(authSessions)
        .where(and(eq(authSessions.kind, "guardian"), eq(authSessions.subjectId, id)));
    }
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: active ? "guardian.opened" : "guardian.closed",
      entity: "guardian_logins",
      entityId: id,
      details: {},
    });
    return { ok: true as const };
  });
}

export type GuardianLoginRow = {
  studentId: string;
  active: boolean;
  phoneVerified: boolean;
  updatedAt: string;
};

/** The office's list of guardian logins. Needs module.settings. No password data. */
export async function listGuardianLogins(actor: StaffIdentity): Promise<GuardianLoginRow[] | null> {
  if (!serverPermsOf(actor.role).includes("module.settings")) return null;
  const { db } = getDb();
  const rows = await db
    .select({
      studentId: guardianLogins.studentId,
      active: guardianLogins.active,
      phoneVerified: guardianLogins.phoneVerified,
      updatedAt: guardianLogins.updatedAt,
    })
    .from(guardianLogins);
  return rows.map((r) => ({
    studentId: r.studentId,
    active: r.active,
    phoneVerified: r.phoneVerified,
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export type GuardianSignInResult =
  { ok: true; studentId: string; phoneVerified: boolean } | { ok: false; message: string };

/**
 * Guardian sign-in. Public by design (it is the authentication), so it returns only a yes or a generic no.
 * Five wrong tries lock the login for five minutes; a correct password clears the count.
 */
export async function guardianSignIn(
  rawId: string,
  password: string,
): Promise<GuardianSignInResult> {
  const id = norm(rawId);
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [login] = await tx
      .select()
      .from(guardianLogins)
      .where(eq(guardianLogins.studentId, id))
      .for("update");
    const now = Date.now();
    if (login?.lockedUntil && login.lockedUntil.getTime() > now)
      return deny("Too many wrong tries. Please wait 5 minutes.");
    const [student] = await tx
      .select({ status: students.status })
      .from(students)
      .where(eq(students.studentId, id));
    const matches = !!login && !!student && (await verifyPassword(password, login.passwordHash));
    if (!login || !student || !matches) {
      if (login) {
        const fails = login.failedAttempts + 1;
        const lock = fails >= GUARDIAN_MAX_FAILS;
        await tx
          .update(guardianLogins)
          .set({
            failedAttempts: lock ? 0 : fails,
            lockedUntil: lock ? new Date(now + GUARDIAN_LOCK_MS) : null,
            updatedAt: new Date(),
          })
          .where(eq(guardianLogins.studentId, id));
      }
      return deny("Student ID or password is incorrect.");
    }
    if (!login.active) return deny("This app account is closed. Please contact the school office.");
    if (student.status !== "Active")
      return deny("This student is no longer active. Please contact the school office.");
    if (login.failedAttempts !== 0 || login.lockedUntil) {
      await tx
        .update(guardianLogins)
        .set({ failedAttempts: 0, lockedUntil: null })
        .where(eq(guardianLogins.studentId, id));
    }
    return { ok: true as const, studentId: id, phoneVerified: login.phoneVerified };
  });
}
