// Server functions for school settings (Batch 4). Each passes requireStaff("module.settings"); the
// rules, the database permission and the audit line are checked again in settings.server.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const ID = z.string().min(1).max(80);
const KEY = z.string().min(8).max(120);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const TIME = z.string().regex(/^\d{2}:\d{2}$/);

export const saveSchoolFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.settings")])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID.optional(),
        name: z.string().min(1).max(120),
        type: z.string().max(60),
        phone: z.string().max(30),
        email: z.string().max(120),
        address: z.string().max(300),
        active: z.boolean(),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveSchool } = await import("./settings.server");
    return saveSchool(data, context.staff);
  });

export const saveSessionFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.settings")])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID.optional(),
        startsOn: DAY,
        endsOn: DAY,
        active: z.boolean(),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveSession } = await import("./settings.server");
    return saveSession(data, context.staff);
  });

export const savePrefixFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.settings")])
  .inputValidator((d: unknown) =>
    z
      .object({
        type: z.enum(["Employee", "Student"]),
        prefix: z.string().min(2).max(15),
        sessionName: z.string().min(4).max(20),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { savePrefix } = await import("./settings.server");
    return savePrefix(data, context.staff);
  });

export const savePeriodFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.settings")])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID.optional(),
        name: z.string().min(1).max(60),
        startTime: TIME,
        endTime: TIME,
        sessionName: z.string().min(4).max(20),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { savePeriod } = await import("./settings.server");
    return savePeriod(data, context.staff);
  });

export const saveStaffLoginFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.settings")])
  .inputValidator((d: unknown) =>
    z
      .object({
        employeeId: ID,
        username: z.string().min(1).max(40),
        role: z.string().min(1).max(40),
        loginActive: z.boolean(),
        password: z.string().max(64),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveStaffLogin } = await import("./settings.server");
    return saveStaffLogin(data, context.staff);
  });
