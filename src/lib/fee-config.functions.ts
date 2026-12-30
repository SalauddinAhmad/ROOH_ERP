// Server functions for the fee price list (fee types and fee amounts). Each call passes requireStaff(),
// so a missing session is refused on the server. The permission and approval rules are checked in
// fee-config.server.ts, never trusted from the browser.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";
import type { FeeSettingsRow as FeeSettingsPatch } from "./fee-config.server";

const ID = z.string().min(1).max(80);

// Drops keys that were not sent, so an optional field never overwrites a saved value with undefined.
function stripUndefined<T>(o: object): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export const loadFeeConfigFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { loadFeeConfig } = await import("./fee-config.server");
    return loadFeeConfig(context.staff);
  });

export const addFeeTypeFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ name: z.string().min(2).max(120) }).parse(d))
  .handler(async ({ data, context }) => {
    const { addFeeType } = await import("./fee-config.server");
    return addFeeType(data.name, context.staff);
  });

export const approveFeeTypeFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { approveFeeType } = await import("./fee-config.server");
    return approveFeeType(data.id, context.staff);
  });

export const removeFeeTypeFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { removeFeeType } = await import("./fee-config.server");
    return removeFeeType(data.id, context.staff);
  });

export const saveFeeAmountFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID.optional(),
        scope: z.enum(["Global", "Specific"]),
        branchId: z.string().max(40),
        typeName: z.string().min(1).max(120),
        className: z.string().max(60),
        description: z.string().max(300),
        amount: z.number(),
        recurring: z.boolean(),
        active: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveFeeAmount } = await import("./fee-config.server");
    return saveFeeAmount(data, context.staff);
  });

export const toggleFeeAmountFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { toggleFeeAmount } = await import("./fee-config.server");
    return toggleFeeAmount(data.id, context.staff);
  });

export const addDiscountTypeFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ name: z.string().min(2).max(120) }).parse(d))
  .handler(async ({ data, context }) => {
    const { addDiscountType } = await import("./fee-config.server");
    return addDiscountType(data.name, context.staff);
  });

export const removeDiscountTypeFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { removeDiscountType } = await import("./fee-config.server");
    return removeDiscountType(data.id, context.staff);
  });

export const saveFacilityFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID.optional(),
        name: z.string().min(2).max(120),
        amount: z.number(),
        recurring: z.boolean(),
        active: z.boolean(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveFacility } = await import("./fee-config.server");
    return saveFacility(data, context.staff);
  });

export const approveFacilityFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { approveFacility } = await import("./fee-config.server");
    return approveFacility(data.id, context.staff);
  });

export const joinFacilityFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ studentId: ID, facilityId: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { joinFacility } = await import("./fee-config.server");
    return joinFacility(data.studentId, data.facilityId, context.staff);
  });

export const leaveFacilityFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ studentId: ID, facilityId: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { leaveFacility } = await import("./fee-config.server");
    return leaveFacility(data.studentId, data.facilityId, context.staff);
  });

export const saveFeeSettingsFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        graceDays: z.number().int().min(0).max(90).optional(),
        smsProvider: z.string().max(80).optional(),
        smsSenderId: z.string().max(20).optional(),
        smsApiUrl: z.string().max(300).optional(),
        dueTemplate: z.string().min(1).max(600).optional(),
        smsProfiles: z
          .record(
            z.string(),
            z.object({
              senderId: z.string().max(20),
              apiUrl: z.string().max(300),
              username: z.string().max(120),
            }),
          )
          .optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveFeeSettings } = await import("./fee-config.server");
    return saveFeeSettings(stripUndefined<FeeSettingsPatch>(data), context.staff);
  });

export const removeConcessionFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { removeConcession } = await import("./finance-fees.server");
    return removeConcession(data.id, context.staff);
  });
