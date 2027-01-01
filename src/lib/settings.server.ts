// School settings on the server (Batch 4): schools, sessions, ID prefixes, attendance periods and
// staff logins. Every write is one transaction: the caller must hold module.settings in the database,
// the idempotency key is checked, the rule is checked before any write, and an audit_log line is
// added. A refusal throws Refuse, which rolls the whole transaction back.
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  auditLog,
  employees,
  stAttPeriods,
  stIdPrefixes,
  stSchools,
  stSessions,
  stWriteKeys,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { hashPassword } from "./auth.server";
import { fingerprintOf } from "./ops.server";
import { isRole, serverPermsOf } from "./hr-store";
import { grantRoleProblem, holderRoleProblem } from "./role-grant-rules";
import {
  mdLoginProblem,
  periodProblem,
  prefixProblem,
  sessionNameOf,
  sessionProblem,
  usernameProblem,
  passwordProblem,
} from "./settings-rules";

export type SettingsResult =
  { ok: true; id?: string; replayed?: boolean } | { ok: false; message: string };

type Db = ReturnType<typeof getDb>["db"];
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

class Refuse extends Error {}

/** Drizzle wraps driver errors; the Postgres SQLSTATE sits on the error or on its cause. */
function pgCode(e: unknown): string | undefined {
  const direct = (e as { code?: unknown })?.code;
  if (typeof direct === "string") return direct;
  const cause = (e as { cause?: { code?: unknown } })?.cause;
  return typeof cause?.code === "string" ? cause.code : undefined;
}
function refuse(message: string): never {
  throw new Refuse(message);
}
const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
const clean = (s: string) => s.trim();

/** Runs one settings write. Refusals roll back; a database unique violation becomes a plain message. */
async function write(
  identity: StaffIdentity,
  key: string,
  scope: string,
  fingerprintInput: unknown,
  body: (
    tx: Tx,
    actorId: string,
  ) => Promise<{ id: string; action: string; details: Record<string, unknown> }>,
): Promise<SettingsResult> {
  const fingerprint = fingerprintOf({ scope, ...(fingerprintInput as object) });
  const { db } = getDb();
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
      const [prev] = await tx
        .select({ fingerprint: stWriteKeys.fingerprint, resultId: stWriteKeys.resultId })
        .from(stWriteKeys)
        .where(eq(stWriteKeys.key, key));
      if (prev) {
        if (prev.fingerprint !== fingerprint)
          refuse("This key was already used for a different change");
        return { ok: true as const, id: prev.resultId, replayed: true };
      }
      // The actor must be an active login holding module.settings, checked against the database role.
      const [actor] = await tx
        .select({
          employeeId: employees.employeeId,
          role: employees.role,
          loginActive: employees.loginActive,
        })
        .from(employees)
        .where(eq(employees.employeeId, identity.employeeId));
      if (!actor || !actor.loginActive) refuse("Your login is not active");
      if (!serverPermsOf(actor.role).includes("module.settings"))
        refuse("You do not have access to school settings");
      const done = await body(tx, actor.employeeId);
      await tx.insert(stWriteKeys).values({ key, scope, fingerprint, resultId: done.id });
      await tx.insert(auditLog).values({
        actorId: actor.employeeId,
        action: done.action,
        entity: "settings",
        entityId: done.id,
        details: done.details,
      });
      return { ok: true as const, id: done.id };
    });
  } catch (e) {
    if (e instanceof Refuse) return { ok: false, message: e.message };
    if (pgCode(e) === "23505") return { ok: false, message: "That name or ID is already in use" };
    throw e;
  }
}

// ---------- Schools ----------

export interface SchoolInput {
  id?: string | undefined;
  name: string;
  type: string;
  phone: string;
  email: string;
  address: string;
  active: boolean;
  idempotencyKey: string;
}

export function saveSchool(input: SchoolInput, identity: StaffIdentity): Promise<SettingsResult> {
  const name = clean(input.name);
  return write(identity, input.idempotencyKey, "school", input, async (tx) => {
    if (!name) refuse("Enter the school name");
    const values = {
      name,
      type: clean(input.type),
      phone: clean(input.phone),
      email: clean(input.email),
      address: clean(input.address),
      active: input.active,
    };
    if (input.id) {
      const [row] = await tx
        .select({ id: stSchools.id })
        .from(stSchools)
        .where(eq(stSchools.id, input.id));
      if (!row) refuse("School not found");
      await tx.update(stSchools).set(values).where(eq(stSchools.id, input.id));
      return { id: input.id, action: "settings.school.update", details: values };
    }
    const id = newId("SCH");
    await tx.insert(stSchools).values({ id, ...values });
    return { id, action: "settings.school.create", details: values };
  });
}

// ---------- Sessions ----------

export interface SessionInput {
  id?: string | undefined;
  startsOn: string;
  endsOn: string;
  /** true makes this the single active session; false is refused for the active session. */
  active: boolean;
  idempotencyKey: string;
}

export function saveSession(input: SessionInput, identity: StaffIdentity): Promise<SettingsResult> {
  return write(identity, input.idempotencyKey, "session", input, async (tx) => {
    const all = await tx
      .select({
        id: stSessions.id,
        name: stSessions.name,
        start: stSessions.startsOn,
        end: stSessions.endsOn,
        active: stSessions.active,
      })
      .from(stSessions);
    // Serialise session changes so two requests cannot both pass the overlap check.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('st_sessions'))`);
    const problem = sessionProblem(
      input.startsOn,
      input.endsOn,
      all.map((s) => ({ id: s.id, start: s.start, end: s.end })),
      input.id,
    );
    if (problem) refuse(problem);
    const name = sessionNameOf(input.startsOn, input.endsOn);
    if (all.some((s) => s.name === name && s.id !== input.id))
      refuse(`Session ${name} already exists`);
    const current = input.id ? all.find((s) => s.id === input.id) : undefined;
    if (input.id && !current) refuse("Session not found");
    if (current?.active && !input.active) refuse("Make another session active first");
    const id = input.id ?? newId("SES");
    const values = { name, startsOn: input.startsOn, endsOn: input.endsOn, active: false };
    if (input.id) await tx.update(stSessions).set(values).where(eq(stSessions.id, id));
    else await tx.insert(stSessions).values({ id, ...values });
    if (input.active) {
      // Clear the old active session first so the one-active index is never violated.
      await tx.update(stSessions).set({ active: false }).where(eq(stSessions.active, true));
      await tx.update(stSessions).set({ active: true }).where(eq(stSessions.id, id));
    }
    return {
      id,
      action: input.id ? "settings.session.update" : "settings.session.create",
      details: { name, startsOn: input.startsOn, endsOn: input.endsOn, active: input.active },
    };
  });
}

// ---------- ID prefixes ----------

export interface PrefixInput {
  type: "Employee" | "Student";
  prefix: string;
  sessionName: string;
  idempotencyKey: string;
}

export function savePrefix(input: PrefixInput, identity: StaffIdentity): Promise<SettingsResult> {
  const prefix = clean(input.prefix).toUpperCase();
  return write(identity, input.idempotencyKey, "prefix", { ...input, prefix }, async (tx) => {
    const problem = prefixProblem(prefix);
    if (problem) refuse(problem);
    const [session] = await tx
      .select({ name: stSessions.name })
      .from(stSessions)
      .where(eq(stSessions.name, input.sessionName));
    if (!session) refuse("Session not found");
    const [existing] = await tx
      .select({ id: stIdPrefixes.id })
      .from(stIdPrefixes)
      .where(
        and(eq(stIdPrefixes.type, input.type), eq(stIdPrefixes.sessionName, input.sessionName)),
      );
    const values = { type: input.type, prefix, sessionName: input.sessionName };
    if (existing) {
      await tx.update(stIdPrefixes).set({ prefix }).where(eq(stIdPrefixes.id, existing.id));
      return { id: existing.id, action: "settings.prefix.update", details: values };
    }
    const id = newId("PFX");
    await tx.insert(stIdPrefixes).values({ id, ...values });
    return { id, action: "settings.prefix.create", details: values };
  });
}

// ---------- Attendance periods ----------

export interface PeriodInput {
  id?: string | undefined;
  name: string;
  startTime: string;
  endTime: string;
  sessionName: string;
  idempotencyKey: string;
}

export function savePeriod(input: PeriodInput, identity: StaffIdentity): Promise<SettingsResult> {
  const name = clean(input.name);
  return write(identity, input.idempotencyKey, "period", { ...input, name }, async (tx) => {
    const problem = periodProblem(name, input.startTime, input.endTime);
    if (problem) refuse(problem);
    const [session] = await tx
      .select({ name: stSessions.name })
      .from(stSessions)
      .where(eq(stSessions.name, input.sessionName));
    if (!session) refuse("Session not found");
    const clash = await tx
      .select({ id: stAttPeriods.id, name: stAttPeriods.name })
      .from(stAttPeriods)
      .where(eq(stAttPeriods.sessionName, input.sessionName));
    if (clash.some((p) => p.name.toLowerCase() === name.toLowerCase() && p.id !== input.id))
      refuse("A period with this name already exists in the session");
    const values = {
      name,
      startTime: input.startTime,
      endTime: input.endTime,
      sessionName: input.sessionName,
    };
    if (input.id) {
      await tx.update(stAttPeriods).set(values).where(eq(stAttPeriods.id, input.id));
      return { id: input.id, action: "settings.period.update", details: values };
    }
    const id = newId("PER");
    await tx.insert(stAttPeriods).values({ id, ...values });
    return { id, action: "settings.period.create", details: values };
  });
}

// ---------- Staff logins ----------

export interface LoginInput {
  employeeId: string;
  username: string;
  role: string;
  loginActive: boolean;
  /** Empty leaves the password unchanged. Required for an employee with no password yet. */
  password: string;
  idempotencyKey: string;
}

/**
 * Writes the login on employees and bumps auth_version, so every older session stops at once.
 * The password is hashed here and never written to audit_log.
 */
export function saveStaffLogin(
  input: LoginInput,
  identity: StaffIdentity,
): Promise<SettingsResult> {
  const employeeId = clean(input.employeeId);
  const username = clean(input.username).toLowerCase();
  return write(
    identity,
    input.idempotencyKey,
    "login",
    {
      employeeId,
      username,
      role: input.role,
      loginActive: input.loginActive,
      passwordGiven: input.password !== "",
    },
    async (tx, actorId) => {
      const [target] = await tx
        .select({
          employeeId: employees.employeeId,
          role: employees.role,
          passwordHash: employees.passwordHash,
          authVersion: employees.authVersion,
        })
        .from(employees)
        .where(eq(employees.employeeId, employeeId))
        .for("update");
      if (!target) refuse("Staff ID not found");
      if (!isRole(input.role)) refuse("Choose a valid role");
      const problem =
        usernameProblem(username) ??
        passwordProblem(input.password, !target.passwordHash) ??
        mdLoginProblem(employeeId, input.role, input.loginActive);
      if (problem) refuse(problem);
      if (!target.passwordHash && !input.password) refuse("Set a password for this login");
      if (employeeId === actorId && !input.loginActive) refuse("You cannot disable your own login");
      // Only a Super Admin may create or change a Super Admin login.
      const [actor] = await tx
        .select({ role: employees.role })
        .from(employees)
        .where(eq(employees.employeeId, actorId));
      if (
        (input.role === "super_admin" || target.role === "super_admin") &&
        actor?.role !== "super_admin"
      )
        refuse("Only a Super Admin can change a Super Admin login");
      // A17: HR may not give or change a Super Admin-only role (Head Accountant, finance approval).
      const roleProblem =
        grantRoleProblem(actor?.role ?? "", input.role) ??
        holderRoleProblem(actor?.role ?? "", target.role);
      if (roleProblem) refuse(roleProblem);
      const values: Partial<typeof employees.$inferInsert> = {
        username,
        role: input.role,
        loginActive: input.loginActive,
        authVersion: target.authVersion + 1,
      };
      if (input.password) values.passwordHash = await hashPassword(input.password);
      await tx.update(employees).set(values).where(eq(employees.employeeId, employeeId));
      return {
        id: employeeId,
        action: "settings.login.save",
        details: {
          username,
          role: input.role,
          loginActive: input.loginActive,
          passwordChanged: input.password !== "",
        },
      };
    },
  );
}
