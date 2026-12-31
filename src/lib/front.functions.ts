// Server functions for Front Office (Batch 5). Each passes requireStaff("module.front-office"). File
// fields carry metadata only (name, type, size); the file body is never accepted or stored. SMS is
// never sent: a notice's sms flag only records "Waiting for SMS service".
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";
import {
  COMPLAINT_STATUS,
  COMPLAINT_TYPES,
  EVENT_TYPES,
  FILE_TYPES,
  MAX_FILE,
  NOTICE_FOR,
  POST_KINDS,
} from "./front-rules";

const ID = z.string().min(1).max(80);
const KEY = z.string().min(8).max(120);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const TIME = z.string().regex(/^\d{2}:\d{2}$/);
const FILE = z
  .object({
    name: z.string().min(1).max(200),
    type: z.enum(FILE_TYPES),
    size: z.number().int().min(1).max(MAX_FILE),
  })
  .optional();

export const saveComplaintFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.front-office")])
  .inputValidator((d: unknown) =>
    z
      .object({
        date: DAY,
        type: z.enum(COMPLAINT_TYPES),
        by: z.string().max(80),
        mobile: z.string().max(30),
        details: z.string().max(2000),
        status: z.enum(COMPLAINT_STATUS),
        resolution: z.string().max(2000),
        file: FILE,
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveComplaint } = await import("./front.server");
    return saveComplaint(data, context.staff);
  });

export const setComplaintStatusFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.front-office")])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID,
        status: z.enum(COMPLAINT_STATUS),
        resolution: z.string().max(2000),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { setComplaintStatus } = await import("./front.server");
    return setComplaintStatus(data, context.staff);
  });

export const savePostFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.front-office")])
  .inputValidator((d: unknown) =>
    z
      .object({
        kind: z.enum(POST_KINDS),
        date: DAY,
        from: z.string().max(120),
        to: z.string().max(120),
        ref: z.string().max(80),
        address: z.string().max(300),
        note: z.string().max(500),
        file: FILE,
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { savePost } = await import("./front.server");
    return savePost(data, context.staff);
  });

export const saveVisitorFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.front-office")])
  .inputValidator((d: unknown) =>
    z
      .object({
        date: DAY,
        name: z.string().max(80),
        purpose: z.string().max(160),
        mobile: z.string().max(30),
        meet: z.string().max(80),
        inTime: TIME,
        outTime: z.union([TIME, z.literal("")]),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveVisitor } = await import("./front.server");
    return saveVisitor(data, context.staff);
  });

export const checkOutVisitorFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.front-office")])
  .inputValidator((d: unknown) => z.object({ id: ID, outTime: TIME, idempotencyKey: KEY }).parse(d))
  .handler(async ({ data, context }) => {
    const { checkOutVisitor } = await import("./front.server");
    return checkOutVisitor(data, context.staff);
  });

export const saveNoticeFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.front-office")])
  .inputValidator((d: unknown) =>
    z
      .object({
        audience: z.enum(NOTICE_FOR),
        name: z.string().max(120),
        description: z.string().max(2000),
        from: DAY,
        to: DAY,
        sms: z.boolean(),
        file: FILE,
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveNotice } = await import("./front.server");
    return saveNotice(data, context.staff);
  });

export const saveEventFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.front-office")])
  .inputValidator((d: unknown) =>
    z
      .object({
        name: z.string().max(120),
        type: z.enum(EVENT_TYPES),
        date: DAY,
        start: TIME,
        end: TIME,
        venue: z.string().max(100),
        organizer: z.string().max(100),
        audience: z.string().max(100),
        description: z.string().max(2000),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveEvent } = await import("./front.server");
    return saveEvent(data, context.staff);
  });
