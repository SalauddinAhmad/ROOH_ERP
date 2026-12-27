// Server-only staff authentication against the central PostgreSQL database.
// Passwords: salted PBKDF2-SHA256 (210k). Sessions: random token in an HttpOnly
// cookie; only its SHA-256 hash is stored in auth_sessions.
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { authSessions, employees, loginAttempts } from "./db/schema";
import { serverPermsOf, type Permission } from "./hr-store";

export const SESSION_COOKIE = "rooh_sid";
export const SESSION_DAYS = 7;
const MAX_FAILS = 5;
const WINDOW_MIN = 15;

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (s: string): Uint8Array<ArrayBuffer> =>
  new Uint8Array(s.match(/../g)!.map((h) => parseInt(h, 16)));

async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: "PBKDF2", hash: "SHA-256", salt, iterations: 210000 },
        key,
        256,
      ),
    ),
  );
}
export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2:${hex(salt)}:${await derive(password, salt)}`;
}
export async function verifyPassword(password: string, stored: string | null) {
  const [scheme, saltHex, expected] = (stored ?? "").split(":");
  if (scheme !== "pbkdf2" || !saltHex || !expected || !/^[a-f0-9]{32}$/.test(saltHex)) return false;
  const got = await derive(password, unhex(saltHex));
  let diff = got.length ^ expected.length;
  for (let i = 0; i < got.length; i++) diff |= got.charCodeAt(i) ^ (expected.charCodeAt(i) || 0);
  return diff === 0;
}
async function sha256(s: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))));
}

export type StaffIdentity = { employeeId: string; name: string; role: string };
export type LoginResult =
  | { status: "ok"; token: string; employee: StaffIdentity }
  | { status: "no-account" }
  | { status: "error"; message: string };

const WRONG = "ID or password is incorrect.";

/**
 * Writes the attempt down as failed BEFORE the password is checked, one at a time per person,
 * so many requests sent together cannot all slip under the limit.
 * Returns the attempt's id, or null when the last MAX_FAILS attempts in the window all failed.
 */
async function reserveAttempt(identifier: string, ip: string | null): Promise<number | null> {
  const since = new Date(Date.now() - WINDOW_MIN * 60_000);
  return getDb().db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${identifier}, 0))`);
    const last = await tx
      .select({ ok: loginAttempts.ok })
      .from(loginAttempts)
      .where(and(eq(loginAttempts.identifier, identifier), gt(loginAttempts.at, since)))
      .orderBy(desc(loginAttempts.id))
      .limit(MAX_FAILS);
    if (last.length === MAX_FAILS && last.every((a) => !a.ok)) return null;
    const [row] = await tx
      .insert(loginAttempts)
      .values({ identifier, ip, ok: false })
      .returning({ id: loginAttempts.id });
    return row!.id;
  });
}

export async function staffLogin(
  idOrUser: string,
  password: string,
  ip: string | null,
  ua: string | null,
): Promise<LoginResult> {
  const { db } = getDb();
  const ident = idOrUser.trim().toLowerCase();
  if (!ident || !password) return { status: "error", message: WRONG };

  const [emp] = await db
    .select()
    .from(employees)
    .where(
      sql`lower(${employees.employeeId}) = ${ident} or lower(${employees.username}) = ${ident}`,
    )
    .limit(1);
  // "no-account" sends the caller to the demo login; it goes away together with that login.
  // It is not counted, or a person who used the demo login could not use a new password at once.
  if (!emp?.passwordHash) return { status: "no-account" };
  // Counted per person: the Employee ID and the username share one set of tries.
  const attempt = await reserveAttempt(emp.employeeId.toLowerCase(), ip);
  if (attempt === null)
    return { status: "error", message: `Too many attempts. Try again in ${WINDOW_MIN} minutes.` };

  // The password is always checked, so a turned-off login does not answer faster.
  const passwordOk = await verifyPassword(password, emp.passwordHash);
  if (!passwordOk || !emp.loginActive || emp.status !== "active")
    return { status: "error", message: WRONG };

  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await sha256(token);
  await db.transaction(async (tx) => {
    await tx.update(loginAttempts).set({ ok: true }).where(eq(loginAttempts.id, attempt));
    await tx.insert(authSessions).values({
      tokenHash,
      kind: "staff",
      subjectId: emp.employeeId,
      authVersion: emp.authVersion,
      expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000),
      ip,
      userAgent: ua?.slice(0, 300) ?? null,
    });
  });
  return {
    status: "ok",
    token,
    employee: { employeeId: emp.employeeId, name: emp.name, role: emp.role },
  };
}

/** Valid only while the session is unexpired and the account's authVersion/active state is unchanged. */
export async function staffFromToken(token: string | undefined): Promise<StaffIdentity | null> {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const { db } = getDb();
  const [row] = await db
    .select({
      employeeId: employees.employeeId,
      name: employees.name,
      role: employees.role,
      v: employees.authVersion,
      sv: authSessions.authVersion,
      active: employees.loginActive,
      status: employees.status,
    })
    .from(authSessions)
    .innerJoin(employees, eq(employees.employeeId, authSessions.subjectId))
    .where(
      and(
        eq(authSessions.tokenHash, await sha256(token)),
        eq(authSessions.kind, "staff"),
        gt(authSessions.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!row || row.v !== row.sv || !row.active || row.status !== "active") return null;
  return { employeeId: row.employeeId, name: row.name, role: row.role };
}

export type StaffAccess =
  { ok: true; staff: StaffIdentity } | { ok: false; status: 401 | 403; message: string };
/** The rule behind requireStaff(): a valid session first, then the permission of the role stored in the database. */
export async function checkStaff(
  token: string | undefined,
  perm?: Permission,
): Promise<StaffAccess> {
  const staff = await staffFromToken(token);
  if (!staff) return { ok: false, status: 401, message: "Please sign in again." };
  if (perm && !serverPermsOf(staff.role).includes(perm))
    return { ok: false, status: 403, message: "You do not have permission for this." };
  return { ok: true, staff };
}

export async function endSession(token: string | undefined) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
  await getDb()
    .db.delete(authSessions)
    .where(eq(authSessions.tokenHash, await sha256(token)));
}
