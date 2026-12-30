// Server functions for the student desk (exits, TCs, incidents, houses, sold forms, certificate wording).
// Each call passes requireStaff(), so a missing session is refused on the server. The permission and
// maker-checker rules live in student-desk.server.ts, never trusted from the browser.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const ID = z.string().min(1).max(80);
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const DECISION = z.enum(["Approved", "Rejected"]);

export const loadStudentDeskFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { loadStudentDesk } = await import("./student-desk.server");
    return loadStudentDesk(context.staff);
  });

export const requestExitFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        studentId: ID,
        exitDate: DATE,
        reason: z.string().trim().min(3).max(300),
        feedback: z.string().max(1000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { requestExit } = await import("./student-desk.server");
    return requestExit(data, context.staff);
  });

export const decideExitFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID, decision: DECISION }).parse(d))
  .handler(async ({ data, context }) => {
    const { decideExit } = await import("./student-desk.server");
    return decideExit(data.id, data.decision, context.staff);
  });

export const requestTcFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ studentId: ID, reason: z.string().trim().min(3).max(300) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { requestTc } = await import("./student-desk.server");
    return requestTc(data, context.staff);
  });

export const decideTcFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID, decision: DECISION }).parse(d))
  .handler(async ({ data, context }) => {
    const { decideTc } = await import("./student-desk.server");
    return decideTc(data.id, data.decision, context.staff);
  });

const FILE = z
  .object({ name: z.string().max(200), size: z.number().int().min(0), type: z.string().max(120) })
  .nullable();

export const addIncidentFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        studentId: ID,
        incidentDate: DATE,
        title: z.string().trim().min(3).max(200),
        description: z.string().max(2000),
        action: z.string().max(2000),
        file: FILE,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { addIncident } = await import("./student-desk.server");
    return addIncident(data, context.staff);
  });

export const addHouseFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ name: z.string().trim().min(2).max(60) }).parse(d))
  .handler(async ({ data, context }) => {
    const { addHouse } = await import("./student-desk.server");
    return addHouse(data.name, context.staff);
  });

export const approveHouseFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { approveHouse } = await import("./student-desk.server");
    return approveHouse(data.id, context.staff);
  });

export const removeHouseFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { removeHouse } = await import("./student-desk.server");
    return removeHouse(data.id, context.staff);
  });

export const addSoldFormFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        formNo: z.string().trim().min(1).max(40),
        branchId: ID,
        soldDate: DATE,
        price: z.number().min(0).max(10_000_000),
        paymentMode: z.enum(["Cash", "Bank", "Other"]),
        record: z.record(z.string(), z.unknown()),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { addSoldForm } = await import("./student-desk.server");
    return addSoldForm(data, context.staff);
  });

export const saveCertSettingsFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        title: z.string().trim().min(2).max(200),
        body: z.string().trim().min(5).max(2000),
        sign1: z.string().max(120),
        sign2: z.string().max(120),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveCertSettings } = await import("./student-desk.server");
    return saveCertSettings(data, context.staff);
  });
