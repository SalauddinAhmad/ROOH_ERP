// Server functions for the Academic Calendar. Staff functions need module.academics; the guardian
// read takes no input and uses the student of the verified portal session.
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { z } from "zod";
import { CAL_KINDS } from "./calendar-rules";
import { requireStaff } from "./require-staff";
import { guardianSafe } from "./guardian-fault";

const ID = z.string().min(1).max(80);
const KEY = z.string().min(8).max(120);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const server = () => import("./calendar.server");

export const calendarDataFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.academics")])
  .handler(async ({ context }) => (await server()).calendarData(context.staff));

export const saveCalendarEntryFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.academics")])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID.optional(),
        kind: z.enum(CAL_KINDS),
        title: z.string().max(200),
        from: DAY,
        to: DAY,
        audience: z.string().max(200),
        note: z.string().max(1000),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => (await server()).saveEntry(data, context.staff));

export const archiveCalendarEntryFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.academics")])
  .inputValidator((d: unknown) => z.object({ id: ID, idempotencyKey: KEY }).parse(d))
  .handler(async ({ data, context }) => (await server()).archiveEntry(data, context.staff));

/** Guardian portal. Null when not signed in, and while overdue fees keep the portal locked. */
export const guardianCalendarFn = createServerFn({ method: "GET" }).handler(async () =>
  guardianSafe("calendar read", async () => {
    const { dbConfigured } = await import("./db/client.server");
    if (!dbConfigured()) return null;
    const { GUARDIAN_COOKIE } = await import("./guardian-session.server");
    const { unlockedGuardian } = await import("./portal.server");
    const guardian = await unlockedGuardian(getCookie(GUARDIAN_COOKIE));
    if (!guardian) return null;
    return (await server()).guardianCalendar(guardian.studentId);
  }),
);
