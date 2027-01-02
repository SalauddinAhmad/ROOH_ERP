// Server-only: student promotion after the final term. Needs module.exams to record the decision,
// and module.students to move a Passed or Conditional student to a new class and section.
// A Failed student keeps the class and section but moves to the new session.
// The current class, section and session come from the students table, never from the browser. The
// student record (profile) is updated with the columns, because that is what the screens read back.
// Each Student ID has at most one promotion per destination session (unique index), and a student
// cannot be promoted to a session that is not later than their last promotion.
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { auditLog, examPromotions, students } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";

export type PromotionResult =
  { ok: true; moved: number; skipped: number } | { ok: false; message: string };
const deny = (message: string) => ({ ok: false as const, message });

export const PROMOTION_TYPES = ["Passed", "Failed", "Conditional"] as const;
export type PromotionType = (typeof PROMOTION_TYPES)[number];

const SESSION = /^\d{4}-\d{4}$/;

export interface PromoteInput {
  studentIds: string[];
  toSession: string;
  toClass: string;
  toSection: string;
  promotionType: PromotionType;
}

/** Promotes the selected Student IDs. Students already promoted to this session are skipped, not repeated. */
export async function promoteStudents(
  actor: StaffIdentity,
  input: PromoteInput,
): Promise<PromotionResult> {
  const perms = serverPermsOf(actor.role);
  if (!perms.includes("module.exams")) return deny("You do not have access to promotion.");
  if (!input.studentIds.length) return deny("Select at least one student.");
  if (!SESSION.test(input.toSession)) return deny("Session must look like 2027-2028.");
  if (!(PROMOTION_TYPES as readonly string[]).includes(input.promotionType))
    return deny("Pick a valid promotion type.");
  const changesClass = input.promotionType !== "Failed";
  if (changesClass && !perms.includes("module.students"))
    return deny("You do not have access to change student classes.");
  if (changesClass && (!input.toClass.trim() || !input.toSection.trim()))
    return deny("Choose the class and section to promote to.");

  const { db } = getDb();
  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(students)
      .where(inArray(students.studentId, input.studentIds))
      .for("update");
    const byId = new Map(rows.map((r) => [r.studentId, r]));
    let moved = 0;
    let skipped = 0;
    for (const id of input.studentIds) {
      const st = byId.get(id);
      if (!st || st.status !== "Active") {
        skipped++;
        continue;
      }
      const prior = await tx
        .select({
          toSession: examPromotions.toSession,
          toClass: examPromotions.toClass,
          toSection: examPromotions.toSection,
        })
        .from(examPromotions)
        .where(eq(examPromotions.studentId, id))
        .orderBy(desc(examPromotions.toSession))
        .limit(1);
      const last = prior[0];
      const profile = (st.profile ?? {}) as Record<string, unknown>;
      const session = typeof profile["session"] === "string" ? profile["session"] : "";
      // Only a later session than both the student record and the last promotion (exams.promote rule).
      if ((session && input.toSession <= session) || (last && input.toSession <= last.toSession)) {
        skipped++;
        continue;
      }
      const fromClass = st.className ?? "";
      const fromSection = st.section ?? "";
      const toClass = changesClass ? input.toClass : fromClass;
      const toSection = changesClass ? input.toSection : fromSection;
      const already = await tx
        .select({ id: examPromotions.id })
        .from(examPromotions)
        .where(and(eq(examPromotions.studentId, id), eq(examPromotions.toSession, input.toSession)))
        .limit(1);
      if (already.length) {
        skipped++;
        continue;
      }
      const promotionId = `PR-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
      await tx.insert(examPromotions).values({
        id: promotionId,
        studentId: id,
        promotionType: input.promotionType,
        fromSession: session || (last?.toSession ?? ""),
        fromClass,
        fromSection,
        toSession: input.toSession,
        toClass,
        toSection,
        decidedBy: actor.employeeId,
      });
      const placement = changesClass ? { className: toClass, section: toSection } : {};
      await tx
        .update(students)
        .set({
          ...placement,
          profile: { ...profile, ...placement, session: input.toSession },
          updatedAt: new Date(),
        })
        .where(eq(students.studentId, id));
      await tx.insert(auditLog).values({
        actorId: actor.employeeId,
        action: "promotion.recorded",
        entity: "students",
        entityId: id,
        details: {
          promotionId,
          type: input.promotionType,
          toSession: input.toSession,
          from: `${fromClass}|${fromSection}`,
          to: `${toClass}|${toSection}`,
        },
      });
      moved++;
    }
    return { ok: true as const, moved, skipped };
  });
}

export type PromotionRow = {
  id: string;
  studentId: string;
  promotionType: string;
  toSession: string;
  fromClass: string;
  toClass: string;
  toSection: string;
  createdAt: string;
};

/** Promotion records for the given Student IDs. Needs module.exams. */
export async function listPromotions(
  actor: StaffIdentity,
  studentIds: string[],
): Promise<PromotionRow[] | null> {
  if (!serverPermsOf(actor.role).includes("module.exams")) return null;
  if (!studentIds.length) return [];
  const { db } = getDb();
  const rows = await db
    .select()
    .from(examPromotions)
    .where(inArray(examPromotions.studentId, studentIds))
    .orderBy(desc(examPromotions.createdAt));
  return rows.map((r) => ({
    id: r.id,
    studentId: r.studentId,
    promotionType: r.promotionType,
    toSession: r.toSession,
    fromClass: r.fromClass,
    toClass: r.toClass,
    toSection: r.toSection,
    createdAt: r.createdAt.toISOString(),
  }));
}
