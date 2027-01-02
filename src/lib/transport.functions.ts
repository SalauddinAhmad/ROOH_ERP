// Server functions for school transport. Writes need Store & Operations access; the rules are checked
// again in transport.server.ts against the database.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";

const ID = z.string().min(1).max(80);
const KEY = z.string().min(8).max(120);
const TEXT = z.string().max(120);
const TIME = z.string().max(5);

export const transportDataFn = createServerFn({ method: "GET" })
  .middleware([requireStaff("module.operations")])
  .handler(async ({ context }) => {
    const { transportData } = await import("./transport.server");
    return transportData(context.staff);
  });

/** Any signed-in staff may ask; the server answers only those who may see student records. */
export const studentTransportFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ studentId: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { studentTransport } = await import("./transport.server");
    return studentTransport(data.studentId, context.staff);
  });

export const saveRouteFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID.optional(),
        name: TEXT,
        description: TEXT,
        start: TEXT,
        end: TEXT,
        pickup: TIME,
        drop: TIME,
        supervisorId: z.string().max(80),
        checkpoints: z.array(z.string().max(50)).max(30),
        capacity: z.number().int().min(1).max(999),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { saveRoute } = await import("./transport.server");
    return saveRoute(data, context.staff);
  });

export const archiveRouteFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
  .inputValidator((d: unknown) => z.object({ id: ID, idempotencyKey: KEY }).parse(d))
  .handler(async ({ data, context }) => {
    const { archiveRoute } = await import("./transport.server");
    return archiveRoute(data, context.staff);
  });

export const assignRiderFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
  .inputValidator((d: unknown) =>
    z
      .object({
        routeId: ID,
        kind: z.enum(["Student", "Employee"]),
        personId: ID,
        checkpoint: z.string().max(50),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { assignRider } = await import("./transport.server");
    return assignRider(data, context.staff);
  });

export const endRideFn = createServerFn({ method: "POST" })
  .middleware([requireStaff("module.operations")])
  .inputValidator((d: unknown) => z.object({ riderId: ID, idempotencyKey: KEY }).parse(d))
  .handler(async ({ data, context }) => {
    const { endRide } = await import("./transport.server");
    return endRide(data, context.staff);
  });
