// Server-only: the day's routine tasks. Tasks come from the templates for whoever holds the post
// today, once per template and date. A task whose record already exists in its module (attendance,
// class diary) submits itself; a reviewed one still goes to its reviewer. Nothing is auto-approved.
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  academicDiary,
  attendance,
  wfAssignments,
  wfEvidence,
  wfTasks,
  wfTemplates,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { today } from "./dates";
import { AUTO_LABEL, runsOn, SEED_TEMPLATES, type AutoCheck } from "./workflow-rules";
import { activeOn, actorOf, auditLine, fieldLog, lockKey, newId, type Tx } from "./workflow.server";

export type DailyResult =
  { ok: true; created: number; completed: number } | { ok: false; message: string };

async function generate(tx: Tx, actor: string, day: string): Promise<number> {
  await tx
    .insert(wfTemplates)
    .values(SEED_TEMPLATES.map((t) => ({ ...t, frequency: "daily", createdBy: actor })))
    .onConflictDoNothing();
  const holders = await tx
    .select({ role: wfAssignments.role, empId: wfAssignments.employeeId })
    .from(wfAssignments)
    .where(activeOn(day))
    .orderBy(asc(wfAssignments.acting), asc(wfAssignments.createdAt), asc(wfAssignments.id));
  const templates = await tx.select().from(wfTemplates).where(eq(wfTemplates.retired, false));
  let created = 0;
  for (const tpl of templates) {
    const who = holders.find((h) => h.role === tpl.role)?.empId;
    if (!who || !runsOn(tpl.frequency, day)) continue;
    // The unique index on (template, date) keeps a second run from adding the task again.
    const [row] = await tx
      .insert(wfTasks)
      .values({
        id: newId("TK"),
        templateId: tpl.id,
        title: tpl.name,
        expected: tpl.expected,
        role: tpl.role,
        assigneeId: who,
        dueOn: day,
        evidenceType: tpl.evidenceType,
        evidenceRequired: tpl.evidenceRequired,
        reviewerRole: tpl.reviewerRole,
        source: "template",
        createdBy: actor,
      })
      .onConflictDoNothing()
      .returning({ id: wfTasks.id });
    if (!row) continue;
    created++;
    await fieldLog(tx, actor, row.id, "Task", [{ field: "created", newValue: tpl.name }]);
  }
  return created;
}

/** A returned task is left alone: the reviewer asked for something the record does not show. */
async function autoComplete(tx: Tx): Promise<number> {
  const auto = await tx.select().from(wfTemplates);
  const checkOf = new Map(
    auto.flatMap((t) => (t.autoCheck ? [[t.id, t.autoCheck as AutoCheck] as const] : [])),
  );
  if (!checkOf.size) return 0;
  const open = await tx
    .select()
    .from(wfTasks)
    .where(
      and(
        inArray(wfTasks.templateId, [...checkOf.keys()]),
        inArray(wfTasks.taskStatus, ["open", "in_progress"]),
      ),
    )
    .for("update");
  const found = new Map<string, boolean>();
  const recordExists = async (check: AutoCheck, day: string) => {
    const key = `${check}:${day}`;
    const known = found.get(key);
    if (known !== undefined) return known;
    const rows =
      check === "student_attendance"
        ? await tx
            .select({ day: attendance.day })
            .from(attendance)
            .where(eq(attendance.day, day))
            .limit(1)
        : await tx
            .select({ id: academicDiary.id })
            .from(academicDiary)
            .where(and(eq(academicDiary.entryDate, day), isNull(academicDiary.archivedAt)))
            .limit(1);
    found.set(key, rows.length > 0);
    return rows.length > 0;
  };
  let completed = 0;
  for (const t of open) {
    const check = checkOf.get(t.templateId ?? "");
    if (!check || !(await recordExists(check, t.dueOn))) continue;
    await tx
      .update(wfTasks)
      .set({
        taskStatus: "submitted",
        approvalStatus: t.reviewerRole ? "pending" : "none",
        source: "auto",
        note: `Completed from the ${AUTO_LABEL[check]} module`,
      })
      .where(eq(wfTasks.id, t.id));
    await tx.insert(wfEvidence).values({
      id: newId("EV"),
      taskId: t.id,
      type: "linked_record",
      value: `${AUTO_LABEL[check]} ${t.dueOn}`,
      byId: null,
      fingerprint: "auto",
      idempotencyKey: newId("auto"),
    });
    await fieldLog(tx, null, t.id, "Task", [
      {
        field: "task_status",
        oldValue: t.taskStatus,
        newValue: "submitted",
        reason: "Record found in module",
      },
    ]);
    completed++;
  }
  return completed;
}

/** Brings today's tasks up to date. Safe to run from any number of screens at once. */
export async function syncDailyTasks(identity: StaffIdentity): Promise<DailyResult> {
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const actor = await actorOf(tx, identity);
    if (!actor) return { ok: false, message: "You cannot do this" } as const;
    await lockKey(tx, "tasks", "daily");
    const day = today();
    const created = await generate(tx, actor, day);
    const completed = await autoComplete(tx);
    if (created || completed)
      await auditLine(tx, actor, "workflow.tasks_synced", day, { created, completed });
    return { ok: true, created, completed } as const;
  });
}
