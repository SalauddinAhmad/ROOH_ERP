// Server-only: the student desk. Exit requests, transfer certificates (TC), incident notes, school houses,
// sold admission forms and certificate wording. Keyed by Student ID. Every call checks the signed-in actor
// (module.students). Every write is audited. Nothing is hard-deleted; a removed house is archived.
// A student only leaves (Alumni) through an approved exit, and the approver must not be the requester.
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  auditLog,
  branches,
  certSettings,
  schoolHouses,
  soldForms,
  studentExits,
  studentIncidents,
  students,
  tcRequests,
} from "./db/schema";
import type { StaffIdentity } from "./auth.server";
import { serverPermsOf } from "./hr-store";

export type DeskDecision = "Approved" | "Rejected";
export type DeskResult = { ok: true; id?: string } | { ok: false; message: string };

const deny = (message: string) => ({ ok: false as const, message });
const needsStudents = (actor: StaffIdentity) =>
  serverPermsOf(actor.role).includes("module.students");

/** Postgres unique-violation (SQLSTATE 23505), also when the driver wraps it. */
function isDuplicate(e: unknown): boolean {
  const code = (e as { code?: string })?.code ?? (e as { cause?: { code?: string } })?.cause?.code;
  return code === "23505";
}
const newId = (p: string) => `${p}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
const today = () => new Date().toISOString().slice(0, 10);

export type DeskRow = Record<string, string | number | boolean | null>;
export type DeskSnapshot = {
  exits: DeskRow[];
  tcRequests: DeskRow[];
  incidents: DeskRow[];
  houses: DeskRow[];
  soldForms: DeskRow[];
  cert: DeskRow | null;
};

const iso = (d: Date | null) => (d ? d.toISOString() : null);

/** Everything the desk screens show. Needs module.students; otherwise null. Dates go out as text. */
export async function loadStudentDesk(actor: StaffIdentity): Promise<DeskSnapshot | null> {
  if (!needsStudents(actor)) return null;
  const { db } = getDb();
  const [exits, tc, incidents, houses, sold, cert] = await Promise.all([
    db.select().from(studentExits).orderBy(desc(studentExits.createdAt)).limit(500),
    db.select().from(tcRequests).orderBy(desc(tcRequests.createdAt)).limit(500),
    db.select().from(studentIncidents).orderBy(desc(studentIncidents.incidentDate)).limit(500),
    db.select().from(schoolHouses).where(eq(schoolHouses.archived, false)),
    db.select().from(soldForms).orderBy(desc(soldForms.soldDate)).limit(2000),
    db.select().from(certSettings).where(eq(certSettings.id, "main")),
  ]);
  const c = cert[0];
  return {
    exits: exits.map((r) => ({
      id: r.id,
      studentId: r.studentId,
      exitDate: r.exitDate,
      reason: r.reason,
      feedback: r.feedback,
      status: r.status,
      requestedBy: r.requestedBy,
      decidedBy: r.decidedBy,
    })),
    tcRequests: tc.map((r) => ({
      id: r.id,
      studentId: r.studentId,
      reason: r.reason,
      status: r.status,
      requestedOn: r.requestedOn,
      certNo: r.certNo,
      issuedOn: r.issuedOn,
      decidedBy: r.decidedBy,
    })),
    incidents: incidents.map((r) => ({
      id: r.id,
      studentId: r.studentId,
      incidentDate: r.incidentDate,
      title: r.title,
      description: r.description,
      action: r.action,
      file: r.file ? JSON.stringify(r.file) : null,
    })),
    houses: houses.map((r) => ({ id: r.id, name: r.name, approved: r.approved })),
    soldForms: sold.map((r) => ({
      formNo: r.formNo,
      branchId: r.branchId,
      soldDate: r.soldDate,
      price: Number(r.price),
      paymentMode: r.paymentMode,
      record: JSON.stringify(r.record),
    })),
    cert: c
      ? {
          title: c.title,
          body: c.body,
          sign1: c.sign1,
          sign2: c.sign2,
          updatedAt: iso(c.updatedAt),
        }
      : null,
  };
}

async function requireStudent(
  tx: Pick<ReturnType<typeof getDb>["db"], "select">,
  studentId: string,
): Promise<boolean> {
  const [row] = await tx
    .select({ studentId: students.studentId })
    .from(students)
    .where(eq(students.studentId, studentId));
  return !!row;
}

// ---------- Exit requests ----------

export async function requestExit(
  input: { studentId: string; exitDate: string; reason: string; feedback: string },
  actor: StaffIdentity,
): Promise<DeskResult> {
  if (!needsStudents(actor)) return deny("You do not have permission to request an exit");
  const { db } = getDb();
  if (!(await requireStudent(db, input.studentId))) return deny("Student not found");
  const id = newId("EX");
  try {
    await db.transaction(async (tx) => {
      await tx.insert(studentExits).values({
        id,
        studentId: input.studentId,
        exitDate: input.exitDate,
        reason: input.reason,
        feedback: input.feedback,
        status: "Pending",
        requestedBy: actor.employeeId,
      });
      await tx.insert(auditLog).values({
        actorId: actor.employeeId,
        action: "exit.requested",
        entity: "student_exits",
        entityId: id,
        details: { studentId: input.studentId, exitDate: input.exitDate },
      });
    });
  } catch (e) {
    if (isDuplicate(e)) return deny("An exit request is already pending for this student");
    throw e;
  }
  return { ok: true, id };
}

/** Approving moves the student to Alumni in the same transaction. The requester cannot approve their own request. */
export async function decideExit(
  id: string,
  decision: DeskDecision,
  actor: StaffIdentity,
): Promise<DeskResult> {
  if (!needsStudents(actor)) return deny("You do not have permission to decide an exit");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [ex] = await tx.select().from(studentExits).where(eq(studentExits.id, id)).for("update");
    if (!ex) return deny("Exit request not found");
    if (ex.status !== "Pending") return deny("This request is already decided");
    if (ex.requestedBy === actor.employeeId)
      return deny("The person who asked for this exit cannot approve it");
    await tx
      .update(studentExits)
      .set({
        status: decision,
        decidedBy: actor.employeeId,
        decidedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(studentExits.id, id));
    if (decision === "Approved") {
      const [st] = await tx
        .select({ profile: students.profile })
        .from(students)
        .where(eq(students.studentId, ex.studentId))
        .for("update");
      if (st) {
        await tx
          .update(students)
          .set({
            status: "Alumni",
            profile: { ...(st.profile as Record<string, unknown>), status: "Alumni" },
            updatedAt: new Date(),
          })
          .where(eq(students.studentId, ex.studentId));
      }
    }
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: `exit.${decision.toLowerCase()}`,
      entity: "student_exits",
      entityId: id,
      details: { studentId: ex.studentId },
    });
    return { ok: true, id };
  });
}

// ---------- Transfer certificates ----------

export async function requestTc(
  input: { studentId: string; reason: string },
  actor: StaffIdentity,
): Promise<DeskResult> {
  if (!needsStudents(actor)) return deny("You do not have permission to request a TC");
  const { db } = getDb();
  if (!(await requireStudent(db, input.studentId))) return deny("Student not found");
  const id = newId("TC");
  try {
    await db.transaction(async (tx) => {
      await tx.insert(tcRequests).values({
        id,
        studentId: input.studentId,
        reason: input.reason,
        status: "Pending",
        requestedOn: today(),
        requestedBy: actor.employeeId,
      });
      await tx.insert(auditLog).values({
        actorId: actor.employeeId,
        action: "tc.requested",
        entity: "tc_requests",
        entityId: id,
        details: { studentId: input.studentId },
      });
    });
  } catch (e) {
    if (isDuplicate(e)) return deny("A TC request is already pending for this student");
    throw e;
  }
  return { ok: true, id };
}

/** Approval issues the next certificate number for the year. A lock keeps two approvals from taking the same number. */
export async function decideTc(
  id: string,
  decision: DeskDecision,
  actor: StaffIdentity,
): Promise<DeskResult> {
  if (!needsStudents(actor)) return deny("You do not have permission to decide a TC");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [req] = await tx.select().from(tcRequests).where(eq(tcRequests.id, id)).for("update");
    if (!req) return deny("TC request not found");
    if (req.status !== "Pending") return deny("This request is already decided");
    if (req.requestedBy === actor.employeeId)
      return deny("The person who asked for this TC cannot approve it");
    const issued = decision === "Approved" ? await nextCertNo(tx, today().slice(0, 4)) : null;
    await tx
      .update(tcRequests)
      .set({
        status: decision,
        decidedBy: actor.employeeId,
        decidedAt: new Date(),
        updatedAt: new Date(),
        ...(issued ? { certNo: issued, issuedOn: today() } : {}),
      })
      .where(eq(tcRequests.id, id));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: `tc.${decision.toLowerCase()}`,
      entity: "tc_requests",
      entityId: id,
      details: { studentId: req.studentId, certNo: issued },
    });
    return { ok: true, id };
  });
}

async function nextCertNo(
  tx: Parameters<Parameters<ReturnType<typeof getDb>["db"]["transaction"]>[0]>[0],
  year: string,
): Promise<string> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('tc_cert_no'))`);
  const [row] = await tx
    .select({ n: sql<number>`count(${tcRequests.certNo})::int` })
    .from(tcRequests)
    .where(sql`${tcRequests.certNo} like ${`TC-${year}-%`}`);
  const next = (row?.n ?? 0) + 1;
  return `TC-${year}-${String(next).padStart(3, "0")}`;
}

// ---------- Incidents ----------

export async function addIncident(
  input: {
    studentId: string;
    incidentDate: string;
    title: string;
    description: string;
    action: string;
    file: { name: string; size: number; type: string } | null;
  },
  actor: StaffIdentity,
): Promise<DeskResult> {
  if (!needsStudents(actor)) return deny("You do not have permission to record an incident");
  const { db } = getDb();
  if (!(await requireStudent(db, input.studentId))) return deny("Student not found");
  const id = newId("IN");
  await db.transaction(async (tx) => {
    await tx.insert(studentIncidents).values({
      id,
      studentId: input.studentId,
      incidentDate: input.incidentDate,
      title: input.title,
      description: input.description,
      action: input.action,
      file: input.file,
      recordedBy: actor.employeeId,
    });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "incident.recorded",
      entity: "student_incidents",
      entityId: id,
      details: { studentId: input.studentId },
    });
  });
  return { ok: true, id };
}

// ---------- Houses ----------

export async function addHouse(name: string, actor: StaffIdentity): Promise<DeskResult> {
  if (!needsStudents(actor)) return deny("You do not have permission to add a house");
  const { db } = getDb();
  const id = newId("HS");
  try {
    await db.transaction(async (tx) => {
      await tx.insert(schoolHouses).values({ id, name, approved: false });
      await tx.insert(auditLog).values({
        actorId: actor.employeeId,
        action: "house.added",
        entity: "school_houses",
        entityId: id,
        details: { name },
      });
    });
  } catch (e) {
    if (isDuplicate(e)) return deny("This house already exists");
    throw e;
  }
  return { ok: true, id };
}

/** Marks a house approved. Approving an approved house is a no-op. */
export async function approveHouse(id: string, actor: StaffIdentity): Promise<DeskResult> {
  if (!needsStudents(actor)) return deny("You do not have permission to approve a house");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [h] = await tx.select().from(schoolHouses).where(eq(schoolHouses.id, id)).for("update");
    if (!h || h.archived) return deny("House not found");
    if (h.approved) return { ok: true, id };
    await tx
      .update(schoolHouses)
      .set({ approved: true, updatedAt: new Date() })
      .where(eq(schoolHouses.id, id));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "house.approved",
      entity: "school_houses",
      entityId: id,
      details: { name: h.name },
    });
    return { ok: true, id };
  });
}

/** Removing archives the house. It is refused while any student is still in it. */
export async function removeHouse(id: string, actor: StaffIdentity): Promise<DeskResult> {
  if (!needsStudents(actor)) return deny("You do not have permission to remove a house");
  const { db } = getDb();
  return db.transaction(async (tx) => {
    const [h] = await tx.select().from(schoolHouses).where(eq(schoolHouses.id, id)).for("update");
    if (!h || h.archived) return deny("House not found");
    const [inUse] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(students)
      .where(and(eq(students.status, "Active"), sql`${students.profile}->>'house' = ${h.name}`));
    if ((inUse?.n ?? 0) > 0) return deny("Students are in this house");
    await tx
      .update(schoolHouses)
      .set({ archived: true, updatedAt: new Date() })
      .where(eq(schoolHouses.id, id));
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "house.removed",
      entity: "school_houses",
      entityId: id,
      details: { name: h.name },
    });
    return { ok: true, id };
  });
}

// ---------- Sold forms ----------

export async function addSoldForm(
  input: {
    formNo: string;
    branchId: string;
    soldDate: string;
    price: number;
    paymentMode: string;
    record: Record<string, unknown>;
  },
  actor: StaffIdentity,
): Promise<DeskResult> {
  if (!needsStudents(actor)) return deny("You do not have permission to sell a form");
  const { db } = getDb();
  try {
    const saved = await db.transaction(async (tx) => {
      // The shared lock keeps the branch from being removed while the form is written.
      const [branch] = await tx
        .select({ id: branches.id })
        .from(branches)
        .where(and(eq(branches.id, input.branchId), eq(branches.active, true)))
        .for("share");
      if (!branch) return false;
      await tx.insert(soldForms).values({
        formNo: input.formNo,
        branchId: input.branchId,
        soldDate: input.soldDate,
        price: input.price.toFixed(2),
        paymentMode: input.paymentMode,
        record: input.record,
        soldBy: actor.employeeId,
      });
      await tx.insert(auditLog).values({
        actorId: actor.employeeId,
        action: "sold_form.recorded",
        entity: "sold_forms",
        entityId: input.formNo,
        details: { price: input.price, branchId: input.branchId },
      });
      return true;
    });
    if (!saved) return deny("This branch is not on the school server. Choose the branch again");
  } catch (e) {
    if (isDuplicate(e)) return deny("This form number is already used");
    throw e;
  }
  return { ok: true, id: input.formNo };
}

// ---------- Certificate wording ----------

export async function saveCertSettings(
  input: { title: string; body: string; sign1: string; sign2: string },
  actor: StaffIdentity,
): Promise<DeskResult> {
  if (!needsStudents(actor))
    return deny("You do not have permission to change certificate wording");
  const { db } = getDb();
  await db.transaction(async (tx) => {
    await tx
      .insert(certSettings)
      .values({ id: "main", ...input, updatedBy: actor.employeeId })
      .onConflictDoUpdate({
        target: certSettings.id,
        set: { ...input, updatedBy: actor.employeeId, updatedAt: new Date() },
      });
    await tx.insert(auditLog).values({
      actorId: actor.employeeId,
      action: "cert_settings.saved",
      entity: "cert_settings",
      entityId: "main",
      details: {},
    });
  });
  return { ok: true, id: "main" };
}
