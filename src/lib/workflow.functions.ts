// Server functions for the workflow (Batch 4). Each passes requireStaff(); the active login, the
// workflow assignments, maker ≠ checker, evidence rules and visibility are checked in
// workflow.server.ts against the database.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireStaff } from "./require-staff";
import { REQUEST_TYPES, SEVERITIES } from "./workflow-rules";

const ID = z.string().min(1).max(80);
const KEY = z.string().min(8).max(120);
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const TEXT = z.string().max(2000);
const ROLE = z.string().min(1).max(40);

export const createRequestFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        type: z.enum(REQUEST_TYPES),
        payload: z.record(z.string().max(200), z.string().max(2000)),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { createRequest } = await import("./workflow.server");
    return createRequest(data, context.staff);
  });

export const decideRequestFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID,
        decision: z.enum(["approved", "rejected", "returned_for_change"]),
        comment: TEXT,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { decideRequest } = await import("./workflow.server");
    return decideRequest(data, context.staff);
  });

export const acknowledgeRequestFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID, comment: TEXT }).parse(d))
  .handler(async ({ data, context }) => {
    const { acknowledgeRequest } = await import("./workflow.server");
    return acknowledgeRequest(data, context.staff);
  });

export const readRequestFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { readRequest } = await import("./workflow.server");
    return readRequest(data.id, context.staff);
  });

export const listRequestsFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { listRequests } = await import("./workflow-reads.server");
    return listRequests(context.staff);
  });

export const workflowDataFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { loadWorkflow } = await import("./workflow-reads.server");
    return loadWorkflow(context.staff);
  });

export const workflowAuditFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { listAudit } = await import("./workflow-reads.server");
    return { me: context.staff.employeeId, rows: await listAudit(context.staff) };
  });

// POST: reading a case writes "opened" to the audit trail.
export const safetyCasesFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { listSafetyCases } = await import("./workflow-reads.server");
    return { me: context.staff.employeeId, cases: await listSafetyCases(context.staff) };
  });

export const urgentAlertsFn = createServerFn({ method: "GET" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { urgentAlerts } = await import("./workflow-reads.server");
    return urgentAlerts(context.staff);
  });

export const markAlertsHeardFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ ids: z.array(ID).min(1).max(100) }).parse(d))
  .handler(async ({ data, context }) => {
    const { markAlertsHeard } = await import("./workflow-reads.server");
    return markAlertsHeard(data.ids, context.staff);
  });

export const syncDailyTasksFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .handler(async ({ context }) => {
    const { syncDailyTasks } = await import("./workflow-daily.server");
    return syncDailyTasks(context.staff);
  });

export const markSeenFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { markSeen } = await import("./workflow.server");
    return markSeen(data.id, context.staff);
  });

export const updateSafetyCaseFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: ID,
        action: TEXT,
        severity: z.enum(SEVERITIES).optional(),
        followUp: DAY.optional(),
        close: z.boolean(),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { updateSafetyCase } = await import("./workflow.server");
    return updateSafetyCase(data, context.staff);
  });

export const startTaskFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { startTask } = await import("./workflow.server");
    return startTask(data.id, context.staff);
  });

export const blockTaskFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID, reason: TEXT, told: TEXT }).parse(d))
  .handler(async ({ data, context }) => {
    const { blockTask } = await import("./workflow.server");
    return blockTask(data, context.staff);
  });

export const submitTaskFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ id: ID, value: TEXT, note: TEXT, idempotencyKey: KEY }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { submitTask } = await import("./workflow.server");
    return submitTask(data, context.staff);
  });

export const reviewTaskFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z.object({ id: ID, result: z.enum(["accepted", "returned"]), comment: TEXT }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { reviewTask } = await import("./workflow.server");
    return reviewTask(data, context.staff);
  });

export const acknowledgeTaskFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { acknowledgeTask } = await import("./workflow.server");
    return acknowledgeTask(data.id, context.staff);
  });

export const addTemplateFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        role: ROLE,
        name: z.string().min(1).max(120),
        expected: z.string().min(1).max(300),
        frequency: z.enum(["daily", "weekly"]),
        evidenceType: z.string().min(1).max(40),
        evidenceRequired: z.boolean(),
        reviewerRole: ROLE.nullable().optional(),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { addTemplate } = await import("./workflow.server");
    return addTemplate(data, context.staff);
  });

export const retireTemplateFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID }).parse(d))
  .handler(async ({ data, context }) => {
    const { retireTemplate } = await import("./workflow.server");
    return retireTemplate(data.id, context.staff);
  });

export const createTaskFromTemplateFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ templateId: ID, assigneeId: ID, dueOn: DAY }).parse(d))
  .handler(async ({ data, context }) => {
    const { createTaskFromTemplate } = await import("./workflow.server");
    return createTaskFromTemplate(data, context.staff);
  });

export const assignRoleFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) =>
    z
      .object({
        empId: ID,
        role: ROLE,
        startsOn: DAY,
        endsOn: DAY.nullable().optional(),
        acting: z.boolean().optional(),
        dsl: z.boolean().optional(),
        scope: z.string().max(80).optional(),
        idempotencyKey: KEY,
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { assignRole } = await import("./workflow.server");
    return assignRole(data, context.staff);
  });

export const endAssignmentFn = createServerFn({ method: "POST" })
  .middleware([requireStaff()])
  .inputValidator((d: unknown) => z.object({ id: ID, endsOn: DAY.optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { endAssignment } = await import("./workflow.server");
    return endAssignment(data, context.staff);
  });
