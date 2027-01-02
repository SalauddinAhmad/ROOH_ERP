// Server functions for school settings (Batch 4). Each passes requireStaff("module.settings"); the
// rules, the database permission and the audit line are checked again in settings.server.ts.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";
import { SETTINGS_LISTS } from "./settings-rules";

const ID = z.string().min(1).max(80);
const KEY = z.string().min(8).max(120);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const TIME = z.string().regex(/^\d{2}:\d{2}$/);

export const loadSettingsFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.settings")])
  .handler(async ({ context }) => {
    const { loadSettings } = await import("./settings.server");
    return loadSettings(context.staff);
  });

/** The campus list of the forms, so any signed-in staff member may read it. */
export const loadBranchesFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async () => {
    const { loadBranches } = await import("./settings.server");
    return loadBranches();
  });

export const archiveSettingFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.settings")])
  .inputValidator((d: unknown) =>
    z.object({ list: z.enum(SETTINGS_LISTS), id: ID, idempotencyKey: KEY }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { archiveSetting } = await import("./settings.server");
    return archiveSetting(data, context.staff);
  });

export const saveBranchFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.settings")])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID.optional(),
        name: z.string().trim().min(1).max(80),
        address: z.string().max(160),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveBranch } = await import("./settings.server");
    return saveBranch(data, context.staff);
  });

export const archiveBranchFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.settings")])
  .inputValidator((d: unknown) => z.object({ id: ID, idempotencyKey: KEY }).parse(d))
  .handler(async ({ data, context }) => {
    const { archiveBranch } = await import("./settings.server");
    return archiveBranch(data, context.staff);
  });

export const addBuildingFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.settings")])
  .inputValidator((d: unknown) =>
    z
      .object({ branchId: ID, name: z.string().trim().min(1).max(80), idempotencyKey: KEY })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { addBuilding } = await import("./settings.server");
    return addBuilding(data, context.staff);
  });

export const archiveBuildingFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.settings")])
  .inputValidator((d: unknown) => z.object({ id: ID, idempotencyKey: KEY }).parse(d))
  .handler(async ({ data, context }) => {
    const { archiveBuilding } = await import("./settings.server");
    return archiveBuilding(data, context.staff);
  });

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
        id: ID.optional(),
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
