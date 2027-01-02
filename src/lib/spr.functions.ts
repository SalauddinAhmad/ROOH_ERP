// Server functions for Hifz/Arabic SPR, ECA clubs and the Library. Staff calls pass requireStaff();
// permissions and rules live in spr.server.ts. The guardian read takes the student from the verified
// portal cookie only; it never takes a Student ID from the browser.
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireStaff } from "./require-staff";
import { PROGRAMS } from "./spr-rules";
import { guardianSafe } from "./guardian-fault";

const ID = z.string().min(1).max(80);
const IDS = z.array(ID).max(500);
const KEY = z.string().min(8).max(120);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const CELL = z.string().max(400);
const ACADEMICS = [requireStaff("module.academics")] as const;

export const sprDataFn = createServerFn({ method: "GET" })
  .middleware(ACADEMICS)
  .handler(async ({ context }) => {
    const { sprData } = await import("./spr.server");
    return sprData(context.staff);
  });

/** The student record is also open to module.students; spr.server.ts checks which. */
export const studentSprFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ studentId: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { studentSpr } = await import("./spr.server");
    return studentSpr(context.staff, data.studentId);
  });

/** Null when not signed in, and while overdue fees keep the portal locked. */
export const guardianSprFn = createServerFn({ method: "GET" }).handler(async () =>
  guardianSafe("SPR read", async () => {
    const { GUARDIAN_COOKIE } = await import("./guardian-session.server");
    const { unlockedGuardian } = await import("./portal.server");
    const guardian = await unlockedGuardian(getCookie(GUARDIAN_COOKIE));
    if (!guardian) return null;
    const { guardianSpr } = await import("./spr.server");
    return guardianSpr(guardian.studentId);
  }),
);

export const addHalaqaFn = createServerFn({ method: "POST" })
  .middleware(ACADEMICS)
  .inputValidator((d: unknown) =>
    z
      .object({
        program: z.enum(PROGRAMS),
        number: z.string().max(40),
        room: z.string().max(40),
        startDate: DAY,
        ostadId: ID,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { addHalaqa } = await import("./spr.server");
    return addHalaqa(context.staff, data);
  });

export const removeHalaqaFn = createServerFn({ method: "POST" })
  .middleware(ACADEMICS)
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { removeHalaqa } = await import("./spr.server");
    return removeHalaqa(context.staff, data.id);
  });

export const setHalaqaStudentsFn = createServerFn({ method: "POST" })
  .middleware(ACADEMICS)
  .inputValidator((d: unknown) => z.object({ halaqaId: ID, studentIds: IDS }).parse(d))
  .handler(async ({ data, context }) => {
    const { setHalaqaStudents } = await import("./spr.server");
    return setHalaqaStudents(context.staff, data.halaqaId, data.studentIds);
  });

export const saveTargetsFn = createServerFn({ method: "POST" })
  .middleware(ACADEMICS)
  .inputValidator((d: unknown) =>
    z.object({ halaqaId: ID, period: z.string().max(40), targets: z.record(ID, CELL) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveTargets } = await import("./spr.server");
    return saveTargets(context.staff, data.halaqaId, data.period, data.targets);
  });

export const saveDailyFn = createServerFn({ method: "POST" })
  .middleware(ACADEMICS)
  .inputValidator((d: unknown) =>
    z
      .object({
        halaqaId: ID,
        date: DAY,
        term: z.string().max(40),
        rows: z.record(
          ID,
          z.object({ daily: CELL, previous: CELL, old: CELL, shobina: CELL, note: CELL }),
        ),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveDaily } = await import("./spr.server");
    return saveDaily(context.staff, data);
  });

export const addClubFn = createServerFn({ method: "POST" })
  .middleware(ACADEMICS)
  .inputValidator((d: unknown) => z.object({ name: z.string().max(100) }).parse(d))
  .handler(async ({ data, context }) => {
    const { addClub } = await import("./spr.server");
    return addClub(context.staff, data.name);
  });

export const enrollMembersFn = createServerFn({ method: "POST" })
  .middleware(ACADEMICS)
  .inputValidator((d: unknown) =>
    z.object({ clubId: ID, studentIds: IDS, session: z.string().max(20) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { enrollMembers } = await import("./spr.server");
    return enrollMembers(context.staff, data.clubId, data.studentIds, data.session);
  });

export const setMemberActiveFn = createServerFn({ method: "POST" })
  .middleware(ACADEMICS)
  .inputValidator((d: unknown) =>
    z
      .object({ clubId: ID, studentId: ID, session: z.string().max(20), active: z.boolean() })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setMemberActive } = await import("./spr.server");
    return setMemberActive(context.staff, data);
  });

export const approveReceiptFn = createServerFn({ method: "POST" })
  .middleware(ACADEMICS)
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { approveReceipt } = await import("./spr.server");
    return approveReceipt(context.staff, data.id);
  });

export const addItemFn = createServerFn({ method: "POST" })
  .middleware(ACADEMICS)
  .inputValidator((d: unknown) =>
    z
      .object({
        title: z.string().max(200),
        category: z.string().max(100),
        price: z.number(),
        qty: z.number(),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { addItem } = await import("./spr.server");
    return addItem(context.staff, data);
  });

export const setFinePerDayFn = createServerFn({ method: "POST" })
  .middleware(ACADEMICS)
  .inputValidator((d: unknown) => z.object({ rate: z.number().int().min(0).max(1000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { setFinePerDay } = await import("./spr.server");
    return setFinePerDay(context.staff, data.rate);
  });

export const editItemFn = createServerFn({ method: "POST" })
  .middleware(ACADEMICS)
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID,
        title: z.string().max(200),
        category: z.string().max(100),
        price: z.number(),
        qty: z.number(),
        seenQty: z.number(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { editItem } = await import("./spr.server");
    const { id, ...item } = data;
    return editItem(context.staff, id, item);
  });

export const removeItemFn = createServerFn({ method: "POST" })
  .middleware(ACADEMICS)
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { removeItem } = await import("./spr.server");
    return removeItem(context.staff, data.id);
  });

export const sellItemFn = createServerFn({ method: "POST" })
  .middleware(ACADEMICS)
  .inputValidator((d: unknown) =>
    z.object({ itemId: ID, buyerId: ID, qty: z.number(), idempotencyKey: KEY }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { sellItem } = await import("./spr.server");
    return sellItem(context.staff, data);
  });

export const issueItemFn = createServerFn({ method: "POST" })
  .middleware(ACADEMICS)
  .inputValidator((d: unknown) =>
    z
      .object({
        kind: z.enum(["Student", "Teacher"]),
        personId: ID,
        itemId: ID,
        qty: z.number(),
        issueDate: DAY,
        dueDate: DAY,
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { issueItem } = await import("./spr.server");
    return issueItem(context.staff, data);
  });

export const returnIssueFn = createServerFn({ method: "POST" })
  .middleware(ACADEMICS)
  .inputValidator((d: unknown) => z.object({ id: ID, returnedOn: DAY, fine: z.number() }).parse(d))
  .handler(async ({ data, context }) => {
    const { returnIssue } = await import("./spr.server");
    return returnIssue(context.staff, data);
  });
