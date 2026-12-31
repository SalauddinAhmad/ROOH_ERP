// Server-only: is a class-section or subject already used in class work that lives on the server?
// The browser store (academic-store.ts) can only see its own lists, so before a class-section or a
// subject is deleted or renamed, the client asks here. Lesson plans, the diary and project groups are
// read from PostgreSQL; archived rows do not count. Reading needs module.academics or module.students.
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "./db/client.server";
import { academicDiary, academicGroups, academicLessonPlans } from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";

export type AcademicUseResult = { ok: true; use: string | null } | { ok: false; message: string };

const canRead = (a: StaffIdentity) => {
  const perms = serverPermsOf(a.role);
  return perms.includes("module.academics") || perms.includes("module.students");
};

export interface AcademicUseQuery {
  className: string;
  /** Set when a class-section is being removed. */
  section?: string | undefined;
  /** Set when a subject is being renamed, moved or removed. */
  subject?: string | undefined;
}

/**
 * The first kind of server-side class work that uses the class-section or subject, or null.
 * Class-section: diary notes and project groups of that section.
 * Subject: lesson plans, diary notes and project groups of that class and subject.
 */
export async function academicUse(
  actor: StaffIdentity,
  q: AcademicUseQuery,
): Promise<AcademicUseResult> {
  if (!canRead(actor)) return { ok: false, message: "No permission to check class work" };
  const { db } = getDb();
  if (q.section !== undefined) {
    const [diary] = await db
      .select({ id: academicDiary.id })
      .from(academicDiary)
      .where(
        and(
          eq(academicDiary.className, q.className),
          eq(academicDiary.section, q.section),
          isNull(academicDiary.archivedAt),
        ),
      )
      .limit(1);
    if (diary) return { ok: true, use: "the diary" };
    const [group] = await db
      .select({ id: academicGroups.id })
      .from(academicGroups)
      .where(
        and(
          eq(academicGroups.className, q.className),
          eq(academicGroups.section, q.section),
          isNull(academicGroups.archivedAt),
        ),
      )
      .limit(1);
    if (group) return { ok: true, use: "project groups" };
    return { ok: true, use: null };
  }
  if (q.subject !== undefined) {
    const [plan] = await db
      .select({ id: academicLessonPlans.id })
      .from(academicLessonPlans)
      .where(
        and(
          eq(academicLessonPlans.className, q.className),
          eq(academicLessonPlans.subject, q.subject),
          isNull(academicLessonPlans.archivedAt),
        ),
      )
      .limit(1);
    if (plan) return { ok: true, use: "lesson plans" };
    const [diary] = await db
      .select({ id: academicDiary.id })
      .from(academicDiary)
      .where(
        and(
          eq(academicDiary.className, q.className),
          eq(academicDiary.subject, q.subject),
          isNull(academicDiary.archivedAt),
        ),
      )
      .limit(1);
    if (diary) return { ok: true, use: "the diary" };
    const [group] = await db
      .select({ id: academicGroups.id })
      .from(academicGroups)
      .where(
        and(
          eq(academicGroups.className, q.className),
          eq(academicGroups.subject, q.subject),
          isNull(academicGroups.archivedAt),
        ),
      )
      .limit(1);
    if (group) return { ok: true, use: "project groups" };
    return { ok: true, use: null };
  }
  return { ok: false, message: "Nothing to check" };
}
