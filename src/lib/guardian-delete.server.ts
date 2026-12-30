// Guardian requests to close the app login, server side. The guardian's own session decides whose
// request it is; the office (module.settings) decides the request. A decision never deletes school records.
import { desc, eq, and } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, authSessions, guardianDeleteRequests, guardianLogins } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";

export type DeleteDecision = "Approved" | "Rejected";
export type DeleteRequestRow = {
  id: string;
  studentId: string;
  reason: string;
  status: string;
  requestedAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
};

const deny = (message: string) => ({ ok: false as const, message });
const DUPLICATE = "A request is already waiting for the office";

/** Postgres unique-violation (SQLSTATE 23505), also when the driver wraps it. */
function isDuplicate(e: unknown): boolean {
  const code = (e as { code?: string })?.code ?? (e as { cause?: { code?: string } })?.cause?.code;
  return code === "23505";
}

/** Files one request for the student whose guardian session is calling. Returns an error message or the new id. */
export async function requestGuardianDelete(
  studentId: string,
  rawReason: string,
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const reason = rawReason.trim().slice(0, 500);
  if (reason.length < 5) return deny("Please write a short reason");
  const { db } = getDb();
  const id = "DR-" + crypto.randomUUID().slice(0, 8).toUpperCase();
  try {
    await db.insert(guardianDeleteRequests).values({ id, studentId, reason, status: "Pending" });
  } catch (e) {
    if (isDuplicate(e)) return deny(DUPLICATE);
    throw e;
  }
  return { ok: true, id };
}

/** The guardian's most recent request, for the portal screen. */
export async function latestGuardianDelete(
  studentId: string,
): Promise<{ status: string; requestedAt: string } | null> {
  const { db } = getDb();
  const [row] = await db
    .select({
      status: guardianDeleteRequests.status,
      requestedAt: guardianDeleteRequests.requestedAt,
    })
    .from(guardianDeleteRequests)
    .where(eq(guardianDeleteRequests.studentId, studentId))
    .orderBy(desc(guardianDeleteRequests.requestedAt))
    .limit(1);
  return row ? { status: row.status, requestedAt: row.requestedAt.toISOString() } : null;
}

/** Office list, newest first. Needs module.settings (the guardian-logins screen). */
export async function listGuardianDeleteRequests(
  actor: StaffIdentity,
): Promise<DeleteRequestRow[] | null> {
  if (!serverPermsOf(actor.role).includes("module.settings")) return null;
  const { db } = getDb();
  const rows = await db
    .select()
    .from(guardianDeleteRequests)
    .orderBy(desc(guardianDeleteRequests.requestedAt))
    .limit(300);
  return rows.map((r) => ({
    id: r.id,
    studentId: r.studentId,
    reason: r.reason,
    status: r.status,
    requestedAt: r.requestedAt.toISOString(),
    decidedBy: r.decidedBy,
    decidedAt: r.decidedAt ? r.decidedAt.toISOString() : null,
  }));
}

/**
 * The office decides a pending request. Approving closes the app login and ends its portal sessions,
 * exactly like switching the login off. School records are never removed.
 */
export async function decideGuardianDelete(
  id: string,
  decision: DeleteDecision,
  actor: StaffIdentity,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!serverPermsOf(actor.role).includes("module.settings"))
    return deny("You do not have permission to decide these requests");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [req] = await tx
      .select()
      .from(guardianDeleteRequests)
      .where(eq(guardianDeleteRequests.id, id))
      .for("update");
    if (!req) return deny("Request not found");
    if (req.status !== "Pending") return deny("This request was already decided");
    const now = new Date();
    await tx
      .update(guardianDeleteRequests)
      .set({ status: decision, decidedBy: actor.employeeId, decidedAt: now })
      .where(eq(guardianDeleteRequests.id, id));
    if (decision === "Approved") {
      await tx
        .update(guardianLogins)
        .set({ active: false, updatedAt: now })
        .where(eq(guardianLogins.studentId, req.studentId));
      await tx
        .delete(authSessions)
        .where(and(eq(authSessions.kind, "guardian"), eq(authSessions.subjectId, req.studentId)));
    }
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: decision === "Approved" ? "guardian.delete_approved" : "guardian.delete_declined",
      entity: "guardian_delete_requests",
      entityId: id,
      details: { studentId: req.studentId },
    });
    return { ok: true as const };
  });
}
