// Server functions for the academic setup. Staff calls pass requireStaff(); permissions and rules live
// in academic-setup.server.ts. The guardian read takes the student from the verified portal cookie
// only; it never takes a Student ID from the browser.
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireStaff } from "./require-staff";
import { DAYS, TERMS, WEEKS } from "./academic-rules";
import { CLASSES, SECTIONS_LIST, SESSIONS } from "./student-store";
import { guardianSafe } from "./guardian-fault";

const ID = z.string().min(1).max(60);
const ISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const CLASS = z.enum(CLASSES);
const SECTION = z.enum(SECTIONS_LIST);
const TERM = z.enum(TERMS);
const EMPLOYEE = z.string().max(40);

const SECTION_NEW = z.object({
  session: z.enum(SESSIONS),
  campus: z.string().trim().min(1).max(60),
  className: CLASS,
  section: z
    .string()
    .trim()
    .min(1)
    .max(10)
    .regex(/^[A-Za-z0-9 -]+$/),
  order: z.number().int().min(1).max(30),
});
const SUBJECT = z.object({
  className: CLASS,
  name: z.string().trim().min(1).max(60),
  examEligible: z.boolean(),
});
const SLOT = z.object({
  className: CLASS,
  section: SECTION,
  day: z.enum(DAYS),
  period: z.number().int().min(1).max(30),
  subject: z.string().max(60).optional(),
  teacherId: EMPLOYEE.optional(),
});
const LINE = z.string().max(160);
const WEEKLY = z.object({
  term: TERM,
  month: z.string().regex(/^\d{4}-\d{2}$/),
  week: z.enum(WEEKS),
  className: CLASS,
  section: SECTION,
  rows: z
    .array(
      z.object({
        day: z.enum(DAYS),
        subject: z.string().max(60),
        books: LINE,
        notebooks: LINE,
        classwork: LINE,
        homework: LINE,
      }),
    )
    .max(DAYS.length),
});
const SUBSTITUTE = z.object({
  id: ID.optional(),
  date: ISO,
  term: TERM,
  className: CLASS,
  section: SECTION,
  period: z.number().int().min(1).max(30),
  substituteId: EMPLOYEE.min(1),
});
const EXTRA = z.object({
  className: CLASS,
  section: SECTION,
  subject: z.string().trim().min(1).max(60),
  date: ISO,
  time: z.string().max(5),
  note: z.string().max(500),
  students: z.array(z.string().min(1).max(40)).max(200),
});
const MEETING = z.object({
  id: ID.optional(),
  department: z.string().max(60),
  title: z.string().trim().min(1).max(120),
  date: ISO,
  items: z
    .array(
      z.object({
        agenda: z.string().max(200),
        outcome: z.string().max(300),
        assignee: z.string().max(80),
      }),
    )
    .max(15),
});

export type SectionNewInput = z.input<typeof SECTION_NEW>;
export type SubjectNewInput = z.input<typeof SUBJECT> & { session: (typeof SESSIONS)[number] };
export type SubjectInput = z.input<typeof SUBJECT>;
export type SlotInput = z.input<typeof SLOT>;
export type WeeklyInput = z.input<typeof WEEKLY>;
export type SubstituteFormInput = z.input<typeof SUBSTITUTE>;
export type ExtraInput = z.input<typeof EXTRA>;
export type ClassStaffInput = {
  className: (typeof CLASSES)[number];
  section: string;
  field: "teacherId" | "coordinatorId";
  employeeId: string;
};

const server = () => import("./academic-setup.server");
const byId = (d: unknown) => z.object({ id: ID }).parse(d);

export const academicDataFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => (await server()).academicData(context.staff));

/** Guardian portal: the signed-in student's class. Null when not signed in. */
export const guardianAcademicsFn = createServerFn({ method: "GET" }).handler(async () =>
  guardianSafe("academics read", async () => {
    const { dbConfigured } = await import("./db/client.server");
    if (!dbConfigured()) return null;
    const { GUARDIAN_COOKIE } = await import("./guardian-session.server");
    const { unlockedGuardian } = await import("./portal.server");
    const g = await unlockedGuardian(getCookie(GUARDIAN_COOKIE));
    if (!g) return null;
    return (await server()).guardianAcademics(g.studentId);
  }),
);

export const addSectionFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => SECTION_NEW.parse(d))
  .handler(async ({ data, context }) => (await server()).addSection(context.staff, data));

export const approveSectionFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator(byId)
  .handler(async ({ data, context }) => (await server()).approveSection(context.staff, data.id));

export const setSectionOrderFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID, order: z.number() }).parse(d))
  .handler(async ({ data, context }) =>
    (await server()).setSectionOrder(context.staff, data.id, data.order),
  );

export const removeSectionFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator(byId)
  .handler(async ({ data, context }) => (await server()).removeSection(context.staff, data.id));

export const setClassStaffFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        className: CLASS,
        section: z.string().min(1).max(10),
        field: z.enum(["teacherId", "coordinatorId"]),
        employeeId: EMPLOYEE,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => (await server()).setClassStaff(context.staff, data));

export const addSubjectFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => SUBJECT.extend({ session: z.enum(SESSIONS) }).parse(d))
  .handler(async ({ data, context }) => (await server()).addSubject(context.staff, data));

export const editSubjectFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => SUBJECT.extend({ id: ID }).parse(d))
  .handler(async ({ data, context }) => (await server()).editSubject(context.staff, data.id, data));

export const setSubjectEligibleFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID, examEligible: z.boolean() }).parse(d))
  .handler(async ({ data, context }) =>
    (await server()).setSubjectEligible(context.staff, data.id, data.examEligible),
  );

export const approveSubjectFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator(byId)
  .handler(async ({ data, context }) => (await server()).approveSubject(context.staff, data.id));

export const removeSubjectFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator(byId)
  .handler(async ({ data, context }) => (await server()).removeSubject(context.staff, data.id));

export const addPeriodFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => (await server()).addPeriod(context.staff));

export const updatePeriodFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        no: z.number().int().min(1),
        start: z.string().max(5).optional(),
        end: z.string().max(5).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) =>
    (await server()).updatePeriod(context.staff, data.no, data),
  );

export const saveRoutineSlotFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => SLOT.parse(d))
  .handler(async ({ data, context }) => (await server()).saveRoutineSlot(context.staff, data));

export const saveWeeklyPlanFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => WEEKLY.parse(d))
  .handler(async ({ data, context }) => (await server()).saveWeeklyPlan(context.staff, data));

export const saveSubstituteFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => SUBSTITUTE.parse(d))
  .handler(async ({ data, context }) => (await server()).saveSubstitute(context.staff, data));

export const markSubstituteDoneFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator(byId)
  .handler(async ({ data, context }) =>
    (await server()).markSubstituteDone(context.staff, data.id),
  );

export const saveExtraClassFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => EXTRA.parse(d))
  .handler(async ({ data, context }) => (await server()).saveExtraClass(context.staff, data));

export const saveMeetingFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => MEETING.parse(d))
  .handler(async ({ data, context }) => (await server()).saveMeeting(context.staff, data));

export const archiveAcademicFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ id: ID, kind: z.enum(["weekly", "substitute", "extra", "meeting"]) }).parse(d),
  )
  .handler(async ({ data, context }) =>
    (await server()).archiveAcademic(context.staff, data.kind, data.id),
  );
