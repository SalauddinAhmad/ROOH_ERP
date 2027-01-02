// Server functions for lesson plans, the diary and project groups. Staff calls pass requireStaff();
// the permission, maker/checker and roster rules live in academic-class-work.server.ts. The guardian
// reads take the student from the verified guardian cookie, never from the request.
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireStaff } from "./require-staff";
import { guardianSafe } from "./guardian-fault";

const TERM = z.enum(["Mid Term", "Final Term"]);
const ID = z.string().min(1).max(40);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const TEXT = (max: number) => z.string().trim().min(1).max(max);
const CLASS = TEXT(80);
const SECTION = TEXT(40);

const LESSON = z.object({
  id: ID.optional(),
  term: TERM,
  className: CLASS,
  subject: TEXT(60),
  week: z.string().min(1).max(20),
  chapter: TEXT(120),
  topic: TEXT(120),
  lesson: z.string().trim().min(1).max(1500),
  duration: TEXT(30),
});

const DIARY = z.object({
  date: DAY,
  term: TERM,
  className: CLASS,
  section: SECTION,
  studentId: z.string().max(30),
  subject: TEXT(60),
  homeworkId: z.string().max(40),
  classworkId: z.string().max(40),
  note: z.string().trim().min(1).max(800),
});

const GROUP = z.object({
  id: ID.optional(),
  className: CLASS,
  section: SECTION,
  name: TEXT(60),
  subject: TEXT(60),
  topic: TEXT(160),
  members: z.array(z.string().min(1).max(30)).max(60),
});

export const saveLessonPlanFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => LESSON.parse(d))
  .handler(async ({ data, context }) => {
    const { saveLessonPlan } = await import("./academic-class-work.server");
    return saveLessonPlan(context.staff, data);
  });

export const decideLessonPlanFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ id: ID, decision: z.enum(["Approved", "Returned"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { decideLessonPlan } = await import("./academic-class-work.server");
    return decideLessonPlan(context.staff, data.id, data.decision);
  });

export const archiveLessonPlanFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { archiveLessonPlan } = await import("./academic-class-work.server");
    return archiveLessonPlan(context.staff, data.id);
  });

export const listLessonPlansFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { listLessonPlans } = await import("./academic-class-work.server");
    return listLessonPlans(context.staff);
  });

export const saveDiaryEntryFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => DIARY.parse(d))
  .handler(async ({ data, context }) => {
    const { saveDiaryEntry } = await import("./academic-class-work.server");
    return saveDiaryEntry(context.staff, data);
  });

export const archiveDiaryEntryFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { archiveDiaryEntry } = await import("./academic-class-work.server");
    return archiveDiaryEntry(context.staff, data.id);
  });

export const listDiaryFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ className: CLASS, section: SECTION }).parse(d))
  .handler(async ({ data, context }) => {
    const { listDiaryForClass } = await import("./academic-class-work.server");
    return listDiaryForClass(context.staff, data.className, data.section);
  });

export const listStudentDiaryFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ studentId: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { listDiaryForStudent, listGroupsForStudent } =
      await import("./academic-class-work.server");
    const diary = await listDiaryForStudent(context.staff, data.studentId);
    const groups = await listGroupsForStudent(context.staff, data.studentId);
    if (!diary || !groups) return null;
    return { diary, groups };
  });

export const diaryWrittenFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ date: DAY }).parse(d))
  .handler(async ({ data, context }) => {
    const { diaryWrittenOn } = await import("./academic-class-work.server");
    return diaryWrittenOn(context.staff, data.date);
  });

export const saveGroupFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => GROUP.parse(d))
  .handler(async ({ data, context }) => {
    const { saveGroup } = await import("./academic-class-work.server");
    return saveGroup(context.staff, data);
  });

export const archiveGroupFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { archiveGroup } = await import("./academic-class-work.server");
    return archiveGroup(context.staff, data.id);
  });

export const listGroupsFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ className: CLASS, section: SECTION }).parse(d))
  .handler(async ({ data, context }) => {
    const { listGroups } = await import("./academic-class-work.server");
    return listGroups(context.staff, data.className, data.section);
  });

/** Guardian portal: the signed-in student's own diary notes. Null when not signed in. */
export const guardianDiaryFn = createServerFn({ method: "GET" }).handler(async () =>
  guardianSafe("diary read", async () => {
    const { dbConfigured } = await import("./db/client.server");
    if (!dbConfigured()) return null;
    const { GUARDIAN_COOKIE } = await import("./guardian-session.server");
    const { unlockedGuardian } = await import("./portal.server");
    const g = await unlockedGuardian(getCookie(GUARDIAN_COOKIE));
    if (!g) return null;
    const { listDiaryForGuardian } = await import("./academic-class-work.server");
    return listDiaryForGuardian(g.studentId);
  }),
);

/** Guardian portal: approved lesson plans of the signed-in student's class. Null when not signed in. */
export const guardianLessonsFn = createServerFn({ method: "GET" }).handler(async () =>
  guardianSafe("lessons read", async () => {
    const { dbConfigured } = await import("./db/client.server");
    if (!dbConfigured()) return null;
    const { GUARDIAN_COOKIE } = await import("./guardian-session.server");
    const { unlockedGuardian } = await import("./portal.server");
    const g = await unlockedGuardian(getCookie(GUARDIAN_COOKIE));
    if (!g) return null;
    const { listApprovedLessonsForStudent } = await import("./academic-class-work.server");
    return listApprovedLessonsForStudent(g.studentId);
  }),
);
