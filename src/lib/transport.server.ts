// Server-only: transport routes and riders. Writes run through guardedWrite (module.operations,
// idempotency key, audit_log). The route row is locked before its riders are counted, so two people
// cannot take the last seat, and a person holds one route at a time. Nothing is deleted.
import { and, asc, eq, isNull, ne, sql } from "drizzle-orm";
import type { StaffIdentity } from "./auth.server";
import { today } from "./dates";
import { getDb } from "./db/client.server";
import { employees, students, transportRiders, transportRoutes } from "./db/schema";
import { mayRemove } from "./ops-catalog.server";
import { nextOpsId } from "./ops.server";
import {
  allowed,
  guardedWrite,
  newId,
  refuse,
  type Tx,
  type WriteResult,
} from "./staff-write.server";
import {
  capacityProblem,
  cleanCheckpoints,
  routeProblem,
  seatProblem,
  type RiderKind,
  type RouteFields,
  type StudentRide,
  type TransportData,
} from "./transport-rules";

const PERM = "module.operations" as const;

/** The live route, locked for the rest of the transaction. */
async function lockRoute(tx: Tx, id: string) {
  const [route] = await tx
    .select()
    .from(transportRoutes)
    .where(and(eq(transportRoutes.id, id), isNull(transportRoutes.archivedAt)))
    .for("update");
  if (!route) refuse("Route not found");
  return route;
}

async function riderCount(tx: Tx, routeId: string): Promise<number> {
  const rows = await tx
    .select({ id: transportRiders.id })
    .from(transportRiders)
    .where(and(eq(transportRiders.routeId, routeId), isNull(transportRiders.endedAt)));
  return rows.length;
}

export function saveRoute(
  input: RouteFields & { id?: string | undefined; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "transport.route",
    input,
    async (tx) => {
      const problem = routeProblem(input);
      if (problem) refuse(problem);
      // One route is saved at a time, so two cannot take the same name.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('transport:route-names'))`);
      if (input.id) {
        await lockRoute(tx, input.id);
        const fewer = capacityProblem(await riderCount(tx, input.id), input.capacity);
        if (fewer) refuse(fewer);
      }
      if (input.supervisorId) {
        const [person] = await tx
          .select({ id: employees.employeeId })
          .from(employees)
          .where(eq(employees.employeeId, input.supervisorId));
        if (!person) refuse("Supervisor not found");
      }
      const fields = {
        name: input.name.trim(),
        description: input.description.trim(),
        startAddress: input.start.trim(),
        endAddress: input.end.trim(),
        pickupTime: input.pickup,
        dropTime: input.drop,
        supervisorId: input.supervisorId || null,
        checkpoints: cleanCheckpoints(input.checkpoints),
        capacity: input.capacity,
      };
      const clash = await tx
        .select({ id: transportRoutes.id })
        .from(transportRoutes)
        .where(
          and(
            sql`lower(${transportRoutes.name}) = lower(${fields.name})`,
            isNull(transportRoutes.archivedAt),
            ne(transportRoutes.id, input.id ?? ""),
          ),
        );
      if (clash.length) refuse("A route with this name exists");
      if (input.id) {
        await tx
          .update(transportRoutes)
          .set({ ...fields, updatedAt: new Date() })
          .where(eq(transportRoutes.id, input.id));
        return {
          id: input.id,
          action: "ops.route_updated",
          entity: "ops",
          details: { name: fields.name, capacity: fields.capacity },
        };
      }
      const id = await nextOpsId(tx, "RT", "routes");
      await tx.insert(transportRoutes).values({ id, ...fields });
      return {
        id,
        action: "ops.route_added",
        entity: "ops",
        details: { name: fields.name, capacity: fields.capacity },
      };
    },
  );
}

/** A route with riders cannot be removed. Removal archives it. */
export function archiveRoute(
  input: { id: string; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "transport.route.archive",
    input,
    async (tx, by, role) => {
      mayRemove(role);
      const route = await lockRoute(tx, input.id);
      if (await riderCount(tx, route.id))
        refuse("People are assigned to this route — remove them first");
      await tx
        .update(transportRoutes)
        .set({ archivedAt: new Date(), archivedBy: by })
        .where(eq(transportRoutes.id, route.id));
      return {
        id: route.id,
        action: "ops.route_removed",
        entity: "ops",
        details: { name: route.name },
      };
    },
  );
}

/** The Student ID or Employee ID must be on the school's records and active. */
async function findPerson(tx: Tx, kind: RiderKind, id: string) {
  const [row] =
    kind === "Student"
      ? await tx
          .select({ id: students.studentId, status: students.status })
          .from(students)
          .where(eq(students.studentId, id))
      : await tx
          .select({ id: employees.employeeId, status: employees.status })
          .from(employees)
          .where(eq(employees.employeeId, id));
  if (!row) refuse(kind === "Student" ? "No student with this ID" : "Employee not found");
  if (row.status.toLowerCase() !== "active") refuse(`This ${kind.toLowerCase()} is not active`);
}

export function assignRider(
  input: {
    routeId: string;
    kind: RiderKind;
    personId: string;
    checkpoint: string;
    idempotencyKey: string;
  },
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "transport.assign",
    input,
    async (tx, by) => {
      // Person first, then route: the same person cannot be put on two routes at once.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${`transport:rider:${input.personId}`}))`,
      );
      const route = await lockRoute(tx, input.routeId);
      await findPerson(tx, input.kind, input.personId);
      const column =
        input.kind === "Student" ? transportRiders.studentId : transportRiders.employeeId;
      const riding = await tx
        .select({ id: transportRiders.id })
        .from(transportRiders)
        .where(and(eq(column, input.personId), isNull(transportRiders.endedAt)));
      if (riding.length) refuse("Already on a route — remove them first");
      const full = seatProblem(await riderCount(tx, route.id), route.capacity);
      if (full) refuse(full);
      if (input.checkpoint && !route.checkpoints.includes(input.checkpoint))
        refuse("Choose a checkpoint of this route");
      const id = newId("TR");
      await tx.insert(transportRiders).values({
        id,
        routeId: route.id,
        studentId: input.kind === "Student" ? input.personId : null,
        employeeId: input.kind === "Employee" ? input.personId : null,
        checkpoint: input.checkpoint,
        since: today(),
        byId: by,
      });
      return {
        id,
        action: "ops.rider_added",
        entity: "ops",
        details: { personId: input.personId, routeId: route.id },
      };
    },
  );
}

/** Takes a person off their route. The ride stays on record with the day it ended. */
export function endRide(
  input: { riderId: string; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    PERM,
    input.idempotencyKey,
    "transport.end",
    input,
    async (tx, by) => {
      const [ended] = await tx
        .update(transportRiders)
        .set({ endedAt: new Date(), endedBy: by, updatedAt: new Date() })
        .where(and(eq(transportRiders.id, input.riderId), isNull(transportRiders.endedAt)))
        .returning();
      if (!ended) refuse("This person is not on the route any more");
      return {
        id: ended.id,
        action: "ops.rider_removed",
        entity: "ops",
        details: { personId: ended.studentId ?? ended.employeeId, routeId: ended.routeId },
      };
    },
  );
}

// ---------- Reads ----------

/** Routes and who rides now. Null for anyone without Store & Operations access. */
export async function transportData(identity: StaffIdentity): Promise<TransportData | null> {
  if (!(await allowed(identity, PERM))) return null;
  const { db } = getDb();
  const routes = await db
    .select()
    .from(transportRoutes)
    .where(isNull(transportRoutes.archivedAt))
    .orderBy(asc(transportRoutes.name));
  const riders = await db
    .select({
      id: transportRiders.id,
      routeId: transportRiders.routeId,
      studentId: transportRiders.studentId,
      employeeId: transportRiders.employeeId,
      studentName: students.name,
      employeeName: employees.name,
      checkpoint: transportRiders.checkpoint,
      since: transportRiders.since,
    })
    .from(transportRiders)
    .leftJoin(students, eq(students.studentId, transportRiders.studentId))
    .leftJoin(employees, eq(employees.employeeId, transportRiders.employeeId))
    .where(isNull(transportRiders.endedAt))
    .orderBy(asc(transportRiders.createdAt));
  return {
    routes: routes.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      start: r.startAddress,
      end: r.endAddress,
      pickup: r.pickupTime,
      drop: r.dropTime,
      supervisorId: r.supervisorId ?? "",
      checkpoints: r.checkpoints,
      capacity: r.capacity,
    })),
    riders: riders.map((m) => ({
      id: m.id,
      routeId: m.routeId,
      kind: m.studentId ? "Student" : "Employee",
      personId: m.studentId ?? m.employeeId ?? "",
      name: m.studentName ?? m.employeeName ?? "",
      checkpoint: m.checkpoint,
      since: m.since,
    })),
  };
}

/** One student's current route, for the student record. Null without access to student records. */
export async function studentTransport(
  studentId: string,
  identity: StaffIdentity,
): Promise<{ ride: StudentRide | null } | null> {
  if (!(await allowed(identity, "students.view")) && !(await allowed(identity, PERM))) return null;
  const { db } = getDb();
  const [row] = await db
    .select({
      route: transportRoutes.name,
      pickup: transportRoutes.pickupTime,
      drop: transportRoutes.dropTime,
      checkpoint: transportRiders.checkpoint,
      since: transportRiders.since,
    })
    .from(transportRiders)
    .innerJoin(transportRoutes, eq(transportRoutes.id, transportRiders.routeId))
    .where(and(eq(transportRiders.studentId, studentId), isNull(transportRiders.endedAt)));
  return { ride: row ?? null };
}
