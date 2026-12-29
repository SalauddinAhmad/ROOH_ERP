// Guardian (parent) portal sessions, server side. A random token goes to the browser in an HttpOnly
// cookie; only its SHA-256 hash is stored, in auth_sessions with kind "guardian". Staff use kind "staff"
// and the rooh_sid cookie, so the two never accept each other's token.
import { and, eq, gt } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { authSessions, guardianLogins, students } from "./db/schema";
import { sha256 } from "./auth.server";

export const GUARDIAN_COOKIE = "rooh_gid";
export const GUARDIAN_SESSION_DAYS = 7;

export type GuardianIdentity = { studentId: string; phoneVerified: boolean };

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");

/** Creates a session after a correct password. Returns the token to put in the cookie. */
export async function issueGuardianSession(
  studentId: string,
  ip: string | null,
  ua: string | null,
): Promise<string> {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await getDb()
    .db.insert(authSessions)
    .values({
      tokenHash: await sha256(token),
      kind: "guardian",
      subjectId: studentId,
      authVersion: 0,
      expiresAt: new Date(Date.now() + GUARDIAN_SESSION_DAYS * 86_400_000),
      ip,
      userAgent: ua?.slice(0, 300) ?? null,
    });
  return token;
}

/**
 * Valid only while the session is unexpired, the login is open and the student is still Active.
 * Those checks run on every request, so closing a login or a student's status change takes effect at once.
 */
export async function guardianFromToken(
  token: string | undefined,
): Promise<GuardianIdentity | null> {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const { db } = getDb();
  const [row] = await db
    .select({
      studentId: authSessions.subjectId,
      phoneVerified: guardianLogins.phoneVerified,
      active: guardianLogins.active,
      status: students.status,
    })
    .from(authSessions)
    .innerJoin(guardianLogins, eq(guardianLogins.studentId, authSessions.subjectId))
    .innerJoin(students, eq(students.studentId, authSessions.subjectId))
    .where(
      and(
        eq(authSessions.tokenHash, await sha256(token)),
        eq(authSessions.kind, "guardian"),
        gt(authSessions.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!row || !row.active || row.status !== "Active") return null;
  return { studentId: row.studentId, phoneVerified: row.phoneVerified };
}

export async function endGuardianSession(token: string | undefined): Promise<void> {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return;
  await getDb()
    .db.delete(authSessions)
    .where(and(eq(authSessions.tokenHash, await sha256(token)), eq(authSessions.kind, "guardian")));
}
