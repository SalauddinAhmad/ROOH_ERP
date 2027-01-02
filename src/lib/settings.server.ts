// School settings on the server (Batch 4): schools, sessions, ID prefixes, attendance periods,
// branches and buildings, and staff logins. Nothing is deleted: a removed row is archived. Every write is one transaction: the caller must hold module.settings in the database,
// the idempotency key is checked, the rule is checked before any write, and an audit_log line is
// added. A refusal throws Refuse, which rolls the whole transaction back.
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  auditLog,
  branchBuildings,
  branches,
  employees,
  stAttPeriods,
  stIdPrefixes,
  stSchools,
  stSessions,
  stWriteKeys,
  students,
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
  emailProblem,
  type BranchRow,
  type SettingsData,
  type SettingsList,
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

/** One lock per list, taken before the rows are read, so a check cannot pass on stale rows. */
const lockList = (tx: Tx, list: SettingsList | "branch") =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"st_list:" + list}))`);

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

// ---------- Reads ----------

/** What the four settings screens show: everything not archived. */
export async function loadSettings(identity: StaffIdentity): Promise<SettingsData | null> {
  if (!serverPermsOf(identity.role).includes("module.settings")) return null;
  const { db } = getDb();
  const [schools, sessions, prefixes, periods] = await Promise.all([
    db
      .select()
      .from(stSchools)
      .where(isNull(stSchools.archivedAt))
      .orderBy(asc(stSchools.createdAt)),
    db
      .select()
      .from(stSessions)
      .where(isNull(stSessions.archivedAt))
      .orderBy(asc(stSessions.startsOn)),
    db
      .select()
      .from(stIdPrefixes)
      .where(isNull(stIdPrefixes.archivedAt))
      .orderBy(asc(stIdPrefixes.createdAt)),
    db
      .select()
      .from(stAttPeriods)
      .where(isNull(stAttPeriods.archivedAt))
      .orderBy(asc(stAttPeriods.createdAt)),
  ]);
  return {
    schools: schools.map(({ id, name, type, phone, email, address, active }) => ({
      id,
      name,
      type,
      phone,
      email,
      address,
      active,
    })),
    sessions: sessions.map((r) => ({
      id: r.id,
      name: r.name,
      start: r.startsOn,
      end: r.endsOn,
      active: r.active,
    })),
    prefixes: prefixes.map((r) => ({
      id: r.id,
      type: r.type as "Employee" | "Student",
      prefix: r.prefix,
      session: r.sessionName,
    })),
    periods: periods.map((r) => ({
      id: r.id,
      name: r.name,
      start: r.startTime,
      end: r.endTime,
      session: r.sessionName,
    })),
  };
}

/**
 * Branches and buildings, archived ones included and marked, so an old record can still be named.
 * Any signed-in staff member may read them: they are the campus list of the forms.
 */
export async function loadBranches(): Promise<BranchRow[]> {
  const { db } = getDb();
  const [rows, buildings] = await Promise.all([
    db.select().from(branches).orderBy(asc(branches.createdAt), asc(branches.id)),
    db
      .select()
      .from(branchBuildings)
      .orderBy(asc(branchBuildings.createdAt), asc(branchBuildings.id)),
  ]);
  return rows.map((b) => ({
    id: b.id,
    name: b.name,
    address: b.address ?? "",
    archived: !b.active,
    buildings: buildings
      .filter((x) => x.branchId === b.id)
      .map((x) => ({ id: x.id, name: x.name, archived: x.archivedAt !== null })),
  }));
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
    await lockList(tx, "school");
    if (!name) refuse("Enter the school name");
    const badEmail = emailProblem(input.email);
    if (badEmail) refuse(badEmail);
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
        .where(and(eq(stSchools.id, input.id), isNull(stSchools.archivedAt)));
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
    // The lock comes first: two requests must not both pass the overlap check on the same rows.
    await lockList(tx, "session");
    const all = await tx
      .select({
        id: stSessions.id,
        name: stSessions.name,
        start: stSessions.startsOn,
        end: stSessions.endsOn,
        active: stSessions.active,
        archivedAt: stSessions.archivedAt,
      })
      .from(stSessions);
    const live = all.filter((s) => !s.archivedAt);
    const current = input.id ? live.find((s) => s.id === input.id) : undefined;
    if (input.id && !current) refuse("Session not found");
    const problem = sessionProblem(input.startsOn, input.endsOn, live, input.id);
    if (problem) refuse(problem);
    const name = sessionNameOf(input.startsOn, input.endsOn);
    if (live.some((s) => s.name === name && s.id !== input.id))
      refuse(`Session ${name} already exists`);
    // A removed session keeps its name (prefixes and periods point at it): adding it again restores it.
    const removed = all.find((s) => s.archivedAt && s.name === name);
    if (input.id && removed)
      refuse(`Session ${name} was removed earlier. Add it again to restore it`);
    if (current?.active && !input.active) refuse("Make another session active first");
    const id = input.id ?? removed?.id ?? newId("SES");
    const values = {
      name,
      startsOn: input.startsOn,
      endsOn: input.endsOn,
      active: false,
      archivedAt: null,
      archivedBy: null,
      updatedAt: new Date(),
    };
    if (input.id || removed) await tx.update(stSessions).set(values).where(eq(stSessions.id, id));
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

/** A prefix or a period belongs to a session that has not been removed. */
async function needSession(tx: Tx, name: string) {
  await lockList(tx, "session");
  const [session] = await tx
    .select({ name: stSessions.name })
    .from(stSessions)
    .where(and(eq(stSessions.name, name), isNull(stSessions.archivedAt)));
  if (!session) refuse("Session not found");
}

// ---------- ID prefixes ----------

export interface PrefixInput {
  /** The row being edited. Without it the prefix of that type and session is set or changed. */
  id?: string | undefined;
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
    await needSession(tx, input.sessionName);
    await lockList(tx, "prefix");
    const live = await tx
      .select({
        id: stIdPrefixes.id,
        type: stIdPrefixes.type,
        sessionName: stIdPrefixes.sessionName,
      })
      .from(stIdPrefixes)
      .where(isNull(stIdPrefixes.archivedAt));
    const existing = live.find((p) => p.type === input.type && p.sessionName === input.sessionName);
    const values = { type: input.type, prefix, sessionName: input.sessionName };
    if (input.id) {
      if (!live.some((p) => p.id === input.id)) refuse("Prefix not found");
      if (existing && existing.id !== input.id)
        refuse(`${input.type} prefix already set for ${input.sessionName}`);
    }
    const target = input.id ?? existing?.id;
    if (target) {
      await tx
        .update(stIdPrefixes)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(stIdPrefixes.id, target));
      return { id: target, action: "settings.prefix.update", details: values };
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
    await needSession(tx, input.sessionName);
    await lockList(tx, "period");
    const live = await tx
      .select({
        id: stAttPeriods.id,
        name: stAttPeriods.name,
        sessionName: stAttPeriods.sessionName,
      })
      .from(stAttPeriods)
      .where(isNull(stAttPeriods.archivedAt));
    if (input.id && !live.some((p) => p.id === input.id)) refuse("Period not found");
    if (
      live.some(
        (p) =>
          p.sessionName === input.sessionName &&
          p.name.toLowerCase() === name.toLowerCase() &&
          p.id !== input.id,
      )
    )
      refuse("A period with this name already exists in the session");
    const values = {
      name,
      startTime: input.startTime,
      endTime: input.endTime,
      sessionName: input.sessionName,
    };
    if (input.id) {
      await tx
        .update(stAttPeriods)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(stAttPeriods.id, input.id));
      return { id: input.id, action: "settings.period.update", details: values };
    }
    const id = newId("PER");
    await tx.insert(stAttPeriods).values({ id, ...values });
    return { id, action: "settings.period.create", details: values };
  });
}

// ---------- Archive (never delete) ----------

export interface ArchiveSettingInput {
  list: SettingsList;
  id: string;
  idempotencyKey: string;
}

const LIST_TABLES = {
  school: stSchools,
  session: stSessions,
  prefix: stIdPrefixes,
  period: stAttPeriods,
} as const;

export function archiveSetting(
  input: ArchiveSettingInput,
  identity: StaffIdentity,
): Promise<SettingsResult> {
  const { list, id } = input;
  return write(identity, input.idempotencyKey, "archive", { list, id }, async (tx, actorId) => {
    await lockList(tx, list);
    const table = LIST_TABLES[list];
    const live = await tx.select({ id: table.id }).from(table).where(isNull(table.archivedAt));
    if (!live.some((r) => r.id === id)) refuse("This record was not found");
    if (list === "school" && live.length <= 1) refuse("At least one school is required");
    if (list === "session") {
      const [row] = await tx
        .select({ active: stSessions.active })
        .from(stSessions)
        .where(eq(stSessions.id, id));
      if (row?.active) refuse("The active session cannot be removed");
    }
    await tx
      .update(table)
      .set({ archivedAt: new Date(), archivedBy: actorId, updatedAt: new Date() })
      .where(eq(table.id, id));
    return { id, action: `settings.${list}.archive`, details: {} };
  });
}

// ---------- Branches & buildings ----------

export interface BranchInput {
  id?: string | undefined;
  name: string;
  address: string;
  idempotencyKey: string;
}

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

export function saveBranch(input: BranchInput, identity: StaffIdentity): Promise<SettingsResult> {
  const name = squash(input.name);
  const address = squash(input.address);
  return write(identity, input.idempotencyKey, "branch", input, async (tx) => {
    await lockList(tx, "branch");
    if (!name) refuse("Enter a branch name");
    const live = await tx
      .select({ id: branches.id, name: branches.name })
      .from(branches)
      .where(eq(branches.active, true));
    if (input.id && !live.some((b) => b.id === input.id)) refuse("Branch not found");
    if (live.some((b) => b.id !== input.id && b.name.toLowerCase() === name.toLowerCase()))
      refuse("A branch with this name already exists");
    const details = { name, address };
    if (input.id) {
      await tx.update(branches).set(details).where(eq(branches.id, input.id));
      return { id: input.id, action: "settings.branch.update", details };
    }
    const id = newId("BR");
    await tx.insert(branches).values({ id, ...details });
    return { id, action: "settings.branch.create", details };
  });
}

export function archiveBranch(
  input: { id: string; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<SettingsResult> {
  return write(identity, input.idempotencyKey, "branch.archive", { id: input.id }, async (tx) => {
    await lockList(tx, "branch");
    const live = await tx
      .select({ id: branches.id })
      .from(branches)
      .where(eq(branches.active, true));
    if (!live.some((b) => b.id === input.id)) refuse("Branch not found");
    if (live.length <= 1) refuse("The school needs at least one branch");
    // Students name their branch in the saved record; the column is there for later imports.
    const [count] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(students)
      .where(
        sql`${students.branchId} = ${input.id} or ${students.profile}->>'branchId' = ${input.id}`,
      );
    if (Number(count?.n) > 0)
      refuse(`${count?.n} student(s) belong to this branch. Move them to another branch first`);
    await tx.update(branches).set({ active: false }).where(eq(branches.id, input.id));
    return { id: input.id, action: "settings.branch.archive", details: {} };
  });
}

export function addBuilding(
  input: { branchId: string; name: string; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<SettingsResult> {
  const name = squash(input.name);
  return write(identity, input.idempotencyKey, "building", input, async (tx) => {
    await lockList(tx, "branch");
    if (!name) refuse("Enter a building name");
    const [branch] = await tx
      .select({ id: branches.id })
      .from(branches)
      .where(and(eq(branches.id, input.branchId), eq(branches.active, true)));
    if (!branch) refuse("Branch not found");
    const live = await tx
      .select({ name: branchBuildings.name })
      .from(branchBuildings)
      .where(and(eq(branchBuildings.branchId, branch.id), isNull(branchBuildings.archivedAt)));
    if (live.some((b) => b.name.toLowerCase() === name.toLowerCase()))
      refuse("This branch already has a building with this name");
    const id = newId("BL");
    await tx.insert(branchBuildings).values({ id, branchId: branch.id, name });
    return { id, action: "settings.building.create", details: { branchId: branch.id, name } };
  });
}

export function archiveBuilding(
  input: { id: string; idempotencyKey: string },
  identity: StaffIdentity,
): Promise<SettingsResult> {
  return write(
    identity,
    input.idempotencyKey,
    "building.archive",
    { id: input.id },
    async (tx, actorId) => {
      await lockList(tx, "branch");
      const [row] = await tx
        .select({ branchId: branchBuildings.branchId })
        .from(branchBuildings)
        .where(and(eq(branchBuildings.id, input.id), isNull(branchBuildings.archivedAt)));
      if (!row) refuse("Building not found");
      await tx
        .update(branchBuildings)
        .set({ archivedAt: new Date(), archivedBy: actorId, updatedAt: new Date() })
        .where(eq(branchBuildings.id, input.id));
      return { id: input.id, action: "settings.building.archive", details: { ...row } };
    },
  );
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
      // Login writes go one at a time, so two people cannot disable each other at the same moment.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('st_list:login'))`);
      const [me] = await tx
        .select({ loginActive: employees.loginActive })
        .from(employees)
        .where(eq(employees.employeeId, actorId));
      if (!me?.loginActive) refuse("Your login is not active");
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
