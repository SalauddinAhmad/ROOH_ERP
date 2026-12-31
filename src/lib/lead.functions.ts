// Server functions for admission leads (Batch 5). Each passes requireStaff("module.front-office");
// lead.server.ts checks the login, the permission, dedupe, stage rules and the import limits again.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";
import { ACTIVITY, LEAD_SOURCES, STAGES } from "./lead-rules";

const ID = z.string().min(1).max(80);
const KEY = z.string().min(8).max(120);
const DAY = z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal("")]);
const LEAD = z.object({
  source: z.enum(LEAD_SOURCES),
  campaign: z.string().max(120),
  guardian: z.string().max(80),
  phone: z.string().max(30),
  email: z.string().max(120),
  child: z.string().max(120),
  classWanted: z.string().max(120),
  area: z.string().max(120),
  nextFollowUp: DAY,
});

export const createLeadFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.front-office")])
  .inputValidator((d: unknown) => LEAD.extend({ idempotencyKey: KEY }).parse(d))
  .handler(async ({ data, context }) => {
    const { createLead } = await import("./lead.server");
    return createLead(data, context.staff);
  });

export const logActivityFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.front-office")])
  .inputValidator((d: unknown) =>
    z
      .object({
        leadId: ID,
        kind: z.enum(ACTIVITY),
        outcome: z.string().max(60),
        note: z.string().max(2000),
        nextFollowUp: DAY,
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { logActivity } = await import("./lead.server");
    return logActivity(data, context.staff);
  });

export const moveLeadFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.front-office")])
  .inputValidator((d: unknown) =>
    z
      .object({
        leadId: ID,
        target: z.enum(STAGES),
        lostReason: z.string().max(300),
        applicantId: z.string().max(40),
        studentId: z.string().max(80),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { moveLead } = await import("./lead.server");
    return moveLead(data, context.staff);
  });

export const importLeadsFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.front-office")])
  .inputValidator((d: unknown) =>
    z.object({ rows: z.array(LEAD).max(2000), idempotencyKey: KEY }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { importLeads } = await import("./lead.server");
    return importLeads(data, context.staff);
  });
