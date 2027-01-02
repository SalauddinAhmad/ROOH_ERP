// Server-only: the payroll records as the database holds them, in the shape payroll-store.ts works on,
// so the server runs the same salary maths and rules as the screens. Callers check permissions first.
import { asc, desc, isNull } from "drizzle-orm";
import { getDb } from "./db/client.server";
import {
  employees,
  exitInterviews,
  hrListItems,
  leaveRequests,
  payProfiles,
  payRuns,
  payrollMonthInputs,
  payrollSettings,
  resignations,
  salaryChanges,
  staffCheckins,
  staffLetters,
} from "./db/schema";
import { isRole, type CheckIn, type LeaveRequest } from "./hr-store";
import { mergeServerStaff, type ServerStaffRecord } from "./staff-directory-rules";
import {
  emptyPayroll,
  pKey,
  type Approval,
  type Arrears,
  type Department,
  type PayProfile,
  type PayRow,
  type PayrollState,
  type People,
  type Resign,
  type SheetReturn,
} from "./payroll-store";
import type { Employee, LeaveType } from "./staff-data";
import type { Tx } from "./staff-write.server";

const LOGIN_KEYS = ["password", "passwordHash", "loginActive", "authVersion"];

/** Everybody on the staff list, without anything about their passwords. */
async function loadEmployees(conn: Tx): Promise<Employee[]> {
  const rows = await conn
    .select({
      id: employees.employeeId,
      name: employees.name,
      role: employees.role,
      phone: employees.phone,
      email: employees.email,
      loginActive: employees.loginActive,
      profile: employees.profile,
    })
    .from(employees)
    .orderBy(asc(employees.employeeId));
  return rows.map((row) => {
    const stored: Record<string, unknown> = { ...((row.profile as object | null) ?? {}) };
    for (const key of LOGIN_KEYS) delete stored[key];
    const record = {
      ...stored,
      id: row.id,
      name: row.name,
      role: isRole(row.role) ? row.role : "staff",
      ...(row.phone !== null ? { phone: row.phone } : {}),
      ...(row.email !== null ? { email: row.email } : {}),
    } as ServerStaffRecord;
    return mergeServerStaff(undefined, record, row.loginActive);
  });
}

/** Staff, leave requests (newest first) and attendance. */
export async function loadPeople(conn: Tx): Promise<People & Pick<PayrollState, "manual">> {
  const staff = await loadEmployees(conn);
  const names = new Map(staff.map((e) => [e.id, e.name]));
  const leaveRows = await conn
    .select()
    .from(leaveRequests)
    .orderBy(desc(leaveRequests.createdAt), asc(leaveRequests.id));
  const leaves: LeaveRequest[] = leaveRows.map((l) => ({
    id: l.id,
    empId: l.employeeId,
    type: l.type as LeaveType,
    from: l.fromDay,
    to: l.toDay,
    days: l.days,
    reason: l.reason,
    contact: l.contact,
    status: l.status as LeaveRequest["status"],
    appliedOn: l.appliedOn,
    ...(l.decidedBy ? { decidedBy: names.get(l.decidedBy) ?? l.decidedBy } : {}),
  }));
  const checkins: Record<string, CheckIn[]> = {};
  const manual: PayrollState["manual"] = {};
  const days = await conn
    .select()
    .from(staffCheckins)
    .orderBy(asc(staffCheckins.employeeId), asc(staffCheckins.day));
  for (const d of days) {
    if (d.inTime)
      (checkins[d.employeeId] ??= []).push({
        date: d.day,
        inTime: d.inTime,
        ...(d.outTime ? { outTime: d.outTime } : {}),
      });
    if (d.manualIn !== null)
      (manual[d.employeeId] ??= {})[d.day] = { inTime: d.manualIn, outTime: d.manualOut ?? "" };
  }
  return { employees: staff, leaves, checkins, manual };
}

/** The HR lists that are in use now, in the order they were added. */
export async function loadHrLists(conn: Tx) {
  const rows = await conn
    .select()
    .from(hrListItems)
    .where(isNull(hrListItems.removedAt))
    .orderBy(asc(hrListItems.createdAt), asc(hrListItems.id));
  const namesOf = (kind: string) => rows.filter((r) => r.kind === kind).map((r) => r.name);
  return {
    titles: namesOf("titles"),
    designations: namesOf("designations"),
    departments: rows
      .filter((r) => r.kind === "departments")
      .map((r) => ({ name: r.name, type: r.type as Department["type"] })),
  };
}

/** Everything the salary maths reads. */
export async function loadPayrollState(conn: Tx | ReturnType<typeof getDb>["db"]) {
  const tx = conn as Tx;
  const state: PayrollState = emptyPayroll();
  const { manual, ...people } = await loadPeople(tx);
  Object.assign(state, await loadHrLists(tx), { people, manual });

  for (const p of await tx.select().from(payProfiles)) {
    state.profiles[p.employeeId] = {
      gross: Number(p.gross),
      basicPct: p.basicPct,
      allowance: Number(p.allowance),
      lunch: Number(p.lunch),
      loan: Number(p.loan),
      otherDeduction: Number(p.otherDeduction),
      payType: p.payType as PayProfile["payType"],
      bankName: p.bankName,
      accountName: p.accountName,
      accountNo: p.accountNo,
      branch: p.branch,
      gender: p.gender as PayProfile["gender"],
      fileNo: p.fileNo,
      title: p.title,
    };
  }

  const [rules] = await tx.select().from(payrollSettings);
  if (rules) {
    state.ait = {
      exemptPct: Number(rules.exemptPct),
      maleThreshold: Number(rules.maleThreshold),
      femaleThreshold: Number(rules.femaleThreshold),
      ratePct: Number(rules.ratePct),
    };
    state.otRate = Number(rules.otRate);
    state.lateRule = rules.lateRule;
  }

  for (const m of await tx.select().from(payrollMonthInputs)) {
    const key = pKey(m.employeeId, m.month);
    state.overtime[key] = Number(m.overtimeHours);
    state.festival[key] = Number(m.festival);
    const add = Number(m.adjustmentAdd);
    const deduct = Number(m.adjustmentDeduct);
    if (add || deduct || m.adjustmentNote)
      state.adjustments[key] = { add, deduct, note: m.adjustmentNote };
  }

  const changes = await tx
    .select()
    .from(salaryChanges)
    .orderBy(desc(salaryChanges.createdAt), asc(salaryChanges.id));
  state.increments = changes.map((c) => ({
    id: c.id,
    empId: c.employeeId,
    previous: Number(c.previous),
    increment: Number(c.increment),
    next: Number(c.next),
    month: c.month,
    status: c.status as Approval,
    createdBy: c.createdBy,
    ...(c.decidedBy ? { decidedBy: c.decidedBy } : {}),
    ...(c.decidedOn ? { decidedOn: c.decidedOn } : {}),
    ...(c.status === "Approved" ? { arrears: c.arrears as Arrears[] } : {}),
    ...(c.arrearsPaidIn ? { arrearsPaidIn: c.arrearsPaidIn } : {}),
    ...(c.arrearsSettled ? { arrearsSettled: true } : {}),
  }));

  for (const run of await tx.select().from(payRuns).orderBy(asc(payRuns.month))) {
    state.runs[run.month] = {
      month: run.month,
      generatedOn: run.submittedOn ?? "",
      submitted: run.status === "Approved",
      waiting: run.status === "Waiting",
      rows: run.rows as PayRow[],
      returns: run.returns as SheetReturn[],
      ...(run.submittedBy ? { submittedBy: run.submittedBy } : {}),
      ...(run.approvedBy ? { approvedBy: run.approvedBy } : {}),
      ...(run.approvedOn ? { approvedOn: run.approvedOn } : {}),
    };
  }

  const resigns = await tx
    .select()
    .from(resignations)
    .orderBy(desc(resignations.createdAt), asc(resignations.id));
  state.resigns = resigns.map((r) => ({
    id: r.id,
    empId: r.employeeId,
    lastDay: r.lastDay,
    createdOn: r.createdOn,
    reason: r.reason,
    approverId: r.approverId,
    status: r.status as Approval,
    clearance: r.clearance as Resign["clearance"],
    ...(r.createdBy ? { createdBy: r.createdBy } : {}),
    ...(r.decidedBy ? { decidedBy: r.decidedBy } : {}),
    ...(r.settlement ? { settlement: r.settlement as NonNullable<Resign["settlement"]> } : {}),
  }));

  const letters = await tx
    .select()
    .from(staffLetters)
    .where(isNull(staffLetters.removedAt))
    .orderBy(desc(staffLetters.createdAt), asc(staffLetters.id));
  state.letters = letters.map((l) => ({
    id: l.id,
    empId: l.employeeId,
    kind: l.kind,
    date: l.day,
    body: l.body,
    ...(l.startDay ? { startDate: l.startDay } : {}),
  }));

  const interviews = await tx
    .select()
    .from(exitInterviews)
    .orderBy(desc(exitInterviews.createdAt), asc(exitInterviews.id));
  state.interviews = interviews.map((i) => ({
    id: i.id,
    empId: i.employeeId,
    date: i.day,
    reasons: i.reasons as string[],
    strongest: i.strongest,
    improve: i.improve,
    supervisor: i.supervisor,
    rating: i.rating,
  }));
  return state;
}
