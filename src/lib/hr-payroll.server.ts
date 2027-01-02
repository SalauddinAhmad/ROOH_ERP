// Server-only: HR and payroll records. Every write runs through guardedWrite (permission from the
// database, idempotency key, one audit row, one transaction). Writes that change what somebody is
// paid also take the payroll lock before they check, so a salary sheet can never be approved while
// another of them is half done. The rules and maths are the ones in payroll-store.ts and hr-store.ts.
import { and, eq, isNull, sql } from "drizzle-orm";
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
import type { StaffIdentity } from "./auth.server";
import { roundTaka } from "./amount";
import { dateTimeOf, monthLabel, today } from "./dates";
import { leaveDecisionProblem, leaveRequestProblem, serverPermsOf } from "./hr-store";
import { loadHrLists, loadPayrollState, loadPeople } from "./hr-state.server";
import {
  leaveDaysOf,
  nextSalaryProblem,
  ratingProblem,
  accountProblem,
  monthInputsProblem,
  settingsProblem,
  settlementProblem,
  LETTER_KINDS,
} from "./hr-payroll-rules";
import {
  arrearsOf,
  CLEARANCE_DEPTS,
  defaultProfile,
  grossOf,
  isLeftToSettle,
  profileOf,
  resignDecisionProblem,
  resignProblem,
  salaryChangeProblem,
  salaryDecisionProblem,
  settleProblem,
  type AitSettings,
  type Department,
  type ProfileEdit,
} from "./payroll-store";
import type { LeaveType } from "./staff-data";
import { guardedWrite, newId, refuse, type Tx, type WriteResult } from "./staff-write.server";

const money = (n: number) => n.toFixed(2);
type Keyed<T> = T & { idempotencyKey: string };

/** Held to the end of the transaction, and taken before anything is read that it protects. */
export const lockPayroll = (tx: Tx) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"hr:payroll"}))`);

async function staffRow(tx: Tx, employeeId: string) {
  const [row] = await tx
    .select({ role: employees.role, loginActive: employees.loginActive })
    .from(employees)
    .where(eq(employees.employeeId, employeeId));
  if (!row) refuse("The employee is not in the staff list");
  return row;
}

async function runStatus(tx: Tx, month: string) {
  const [run] = await tx
    .select({ status: payRuns.status })
    .from(payRuns)
    .where(eq(payRuns.month, month));
  return run?.status;
}
const waitingMessage = (month: string) =>
  `The salary of ${monthLabel(month)} is waiting for the Managing Director, so nothing can be changed`;

// ---------- Pay details, rules and month amounts ----------

/** Pay details except the salary, which changes only through an approved salary change. */
export function saveProfile(
  input: Keyed<{ employeeId: string; edit: ProfileEdit }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    "module.hr",
    input.idempotencyKey,
    "hr.profile",
    input,
    async (tx) => {
      await lockPayroll(tx);
      const state = await loadPayrollState(tx);
      const e = state.people!.employees.find((x) => x.id === input.employeeId);
      if (!e) refuse("The employee is not in the staff list");
      const next = { ...defaultProfile(e), ...profileOf(e, state), ...input.edit };
      const problem = accountProblem(input.edit, next.payType);
      if (problem) refuse(problem);
      const values = {
        basicPct: next.basicPct,
        allowance: money(next.allowance),
        lunch: money(next.lunch),
        loan: money(next.loan),
        otherDeduction: money(next.otherDeduction),
        payType: next.payType,
        bankName: next.bankName,
        accountName: next.accountName,
        accountNo: next.accountNo,
        branch: next.branch,
        gender: next.gender,
        fileNo: next.fileNo,
        title: next.title,
        updatedBy: identity.employeeId,
        updatedAt: new Date(),
      };
      await tx
        .insert(payProfiles)
        .values({ employeeId: e.id, ...values })
        .onConflictDoUpdate({ target: payProfiles.employeeId, set: values });
      return {
        id: e.id,
        action: "payroll.profile",
        entity: "pay_profile",
        details: { fields: Object.keys(input.edit) },
      };
    },
  );
}

/** Income tax, overtime rate and the late rule, used for every payslip. */
export function saveSettings(
  input: Keyed<{ ait: AitSettings; otRate: number; lateRule: number }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    "module.hr",
    input.idempotencyKey,
    "hr.settings",
    input,
    async (tx) => {
      const problem = settingsProblem(input.ait, input.otRate, input.lateRule);
      if (problem) refuse(problem);
      await lockPayroll(tx);
      const values = {
        exemptPct: money(input.ait.exemptPct),
        maleThreshold: money(input.ait.maleThreshold),
        femaleThreshold: money(input.ait.femaleThreshold),
        ratePct: money(input.ait.ratePct),
        otRate: money(input.otRate),
        lateRule: input.lateRule,
        updatedBy: identity.employeeId,
        updatedAt: new Date(),
      };
      await tx
        .insert(payrollSettings)
        .values({ id: "current", ...values })
        .onConflictDoUpdate({ target: payrollSettings.id, set: values });
      return {
        id: "current",
        action: "payroll.settings",
        entity: "payroll_settings",
        details: { ...input.ait, otRate: input.otRate, lateRule: input.lateRule },
      };
    },
  );
}

/** Overtime, festival bonus and adjustment for one employee and month. Only what is given changes. */
export function setMonthInputs(
  input: Keyed<{
    employeeId: string;
    month: string;
    overtimeHours?: number | undefined;
    festival?: number | undefined;
    adjustment?: { add: number; deduct: number; note: string } | undefined;
  }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    "module.hr",
    input.idempotencyKey,
    "hr.inputs",
    input,
    async (tx) => {
      const problem = monthInputsProblem(input);
      if (problem) refuse(problem);
      await lockPayroll(tx);
      await staffRow(tx, input.employeeId);
      const status = await runStatus(tx, input.month);
      if (status === "Approved")
        refuse(`The salary of ${monthLabel(input.month)} is already approved`);
      if (status === "Waiting") refuse(waitingMessage(input.month));
      const values = {
        ...(input.overtimeHours === undefined
          ? {}
          : { overtimeHours: input.overtimeHours.toFixed(2) }),
        ...(input.festival === undefined ? {} : { festival: money(input.festival) }),
        ...(input.adjustment
          ? {
              adjustmentAdd: money(input.adjustment.add),
              adjustmentDeduct: money(input.adjustment.deduct),
              adjustmentNote: input.adjustment.note,
            }
          : {}),
        updatedBy: identity.employeeId,
        updatedAt: new Date(),
      };
      await tx
        .insert(payrollMonthInputs)
        .values({ employeeId: input.employeeId, month: input.month, ...values })
        .onConflictDoUpdate({
          target: [payrollMonthInputs.employeeId, payrollMonthInputs.month],
          set: values,
        });
      return {
        id: `${input.employeeId}|${input.month}`,
        action: "payroll.inputs",
        entity: "payroll_month_input",
        details: { ...values, updatedAt: undefined },
      };
    },
  );
}

// ---------- Salary changes ----------

/** A first salary, raise or cut. Nothing changes until another person approves it. */
export function proposeSalaryChange(
  input: Keyed<{ employeeId: string; increment: number; month: string }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    "module.hr",
    input.idempotencyKey,
    "hr.salary",
    input,
    async (tx, by) => {
      await lockPayroll(tx);
      const state = await loadPayrollState(tx);
      const increment = roundTaka(input.increment);
      const problem = salaryChangeProblem(input.employeeId, increment, input.month, state);
      if (problem) refuse(problem);
      if (state.increments.some((i) => i.empId === input.employeeId && i.status === "Pending"))
        refuse("A salary change is already waiting for approval");
      const e = state.people!.employees.find((x) => x.id === input.employeeId)!;
      const previous = grossOf(e, input.month, state);
      const size = nextSalaryProblem(previous, increment);
      if (size) refuse(size);
      const next = roundTaka(previous + increment);
      const id = newId("IC");
      await tx.insert(salaryChanges).values({
        id,
        employeeId: input.employeeId,
        previous: money(previous),
        increment: money(increment),
        next: money(next),
        month: input.month,
        status: "Pending",
        createdBy: by,
      });
      return {
        id,
        action: "salary.propose",
        entity: "salary_change",
        details: { employeeId: input.employeeId, previous, next, month: input.month },
      };
    },
  );
}

/**
 * Approve or reject. Neither the maker nor the employee may decide. An approved change counts from its
 * start month; months already submitted are stored as arrears for the next salary.
 */
export function decideSalaryChange(
  input: Keyed<{ id: string; decision: "Approve" | "Reject" }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    "module.hr",
    input.idempotencyKey,
    "hr.salary.decide",
    input,
    async (tx, by) => {
      await lockPayroll(tx);
      const state = await loadPayrollState(tx);
      const change = state.increments.find((i) => i.id === input.id);
      if (!change || change.status !== "Pending") refuse("This salary change is already decided");
      const status = input.decision === "Approve" ? "Approved" : "Rejected";
      const problem = salaryDecisionProblem(change, status, by, state);
      if (problem) refuse(problem);
      const arrears = status === "Approved" ? arrearsOf(change, state) : [];
      await tx
        .update(salaryChanges)
        .set({ status, decidedBy: by, decidedOn: today(), arrears, updatedAt: new Date() })
        .where(and(eq(salaryChanges.id, input.id), eq(salaryChanges.status, "Pending")));
      return {
        id: input.id,
        action: `salary.${status.toLowerCase()}`,
        entity: "salary_change",
        details: { employeeId: change.empId, arrears },
      };
    },
  );
}

// ---------- Leave ----------

/** An employee applies for leave for themselves. */
export function requestLeave(
  input: Keyed<{ type: string; from: string; to: string; reason: string; contact: string }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(identity, null, input.idempotencyKey, "hr.leave", input, async (tx, by) => {
    const span = leaveDaysOf(input.from, input.to);
    if ("problem" in span) refuse(span.problem);
    if (!input.reason.trim()) refuse("Write the reason for the leave");
    await lockPayroll(tx);
    const people = await loadPeople(tx);
    const applicant = people.employees.find((e) => e.id === by)!;
    const type = input.type as LeaveType;
    const problem = leaveRequestProblem(
      applicant,
      { type, from: input.from, to: input.to, days: span.days },
      people.leaves,
    );
    if (problem) refuse(problem);
    const id = newId("LV");
    await tx.insert(leaveRequests).values({
      id,
      employeeId: by,
      type,
      fromDay: input.from,
      toDay: input.to,
      days: span.days,
      reason: input.reason.trim(),
      contact: input.contact,
      status: "Pending",
      appliedOn: today(),
    });
    return {
      id,
      action: "leave.request",
      entity: "leave_request",
      details: { type, days: span.days },
    };
  });
}

/** The applicant withdraws their own request while nobody has decided it. The request is kept. */
export function cancelLeave(
  input: Keyed<{ id: string }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    null,
    input.idempotencyKey,
    "hr.leave.cancel",
    input,
    async (tx, by) => {
      await lockPayroll(tx);
      const [row] = await tx
        .select()
        .from(leaveRequests)
        .where(eq(leaveRequests.id, input.id))
        .for("update");
      if (!row || row.employeeId !== by) refuse("Leave request not found");
      if (row.status !== "Pending") refuse("This request is already decided");
      await tx
        .update(leaveRequests)
        .set({ status: "Cancelled", updatedAt: new Date() })
        .where(eq(leaveRequests.id, input.id));
      return { id: input.id, action: "leave.cancel", entity: "leave_request", details: {} };
    },
  );
}

/** Approve or reject within the yearly quota. The applicant cannot decide their own. */
export function decideLeave(
  input: Keyed<{ id: string; decision: "Approve" | "Reject" }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    "leave.approve",
    input.idempotencyKey,
    "hr.leave.decide",
    input,
    async (tx, by) => {
      await lockPayroll(tx);
      const people = await loadPeople(tx);
      const leave = people.leaves.find((l) => l.id === input.id);
      if (!leave) refuse("Leave request not found");
      const status = input.decision === "Approve" ? "Approved" : "Rejected";
      const problem = leaveDecisionProblem(
        leave,
        status,
        by,
        people.employees.find((e) => e.id === leave.empId),
        people.leaves,
      );
      if (problem) refuse(problem);
      await tx
        .update(leaveRequests)
        .set({ status, decidedBy: by, decidedOn: today(), updatedAt: new Date() })
        .where(and(eq(leaveRequests.id, input.id), eq(leaveRequests.status, "Pending")));
      return {
        id: input.id,
        action: `leave.${status.toLowerCase()}`,
        entity: "leave_request",
        details: { employeeId: leave.empId },
      };
    },
  );
}

// ---------- Attendance ----------

/** Check in or out for yourself, today, at the server's Dhaka time. */
export function recordCheckin(
  input: Keyed<{ action: "in" | "out" }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(identity, null, input.idempotencyKey, "hr.checkin", input, async (tx, by) => {
    const day = today();
    const time = dateTimeOf(new Date().toISOString()).slice(11);
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"hr:day:" + by}))`);
    const [row] = await tx
      .select()
      .from(staffCheckins)
      .where(and(eq(staffCheckins.employeeId, by), eq(staffCheckins.day, day)));
    if (input.action === "in" && row?.inTime) refuse("You have already checked in today");
    if (input.action === "out") {
      if (!row?.inTime) refuse("Check in first");
      if (row.outTime) refuse("You have already checked out today");
    }
    const values = input.action === "in" ? { inTime: time } : { outTime: time };
    await tx
      .insert(staffCheckins)
      .values({ employeeId: by, day, ...values })
      .onConflictDoUpdate({
        target: [staffCheckins.employeeId, staffCheckins.day],
        set: { ...values, updatedAt: new Date() },
      });
    return {
      id: `${by}|${day}`,
      action: `checkin.${input.action}`,
      entity: "staff_checkin",
      details: values,
    };
  });
}

/** HR adds or corrects one day. The check-in times stay; the correction is what pay counts. */
export function correctAttendance(
  input: Keyed<{ employeeId: string; day: string; inTime: string; outTime: string }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    "module.hr",
    input.idempotencyKey,
    "hr.attendance",
    input,
    async (tx, by) => {
      if (input.day > today()) refuse("Attendance cannot be added for a future date");
      if (input.outTime && input.outTime <= input.inTime) refuse("Out time must be after in time");
      await lockPayroll(tx);
      await staffRow(tx, input.employeeId);
      const month = input.day.slice(0, 7);
      if ((await runStatus(tx, month)) === "Waiting") refuse(waitingMessage(month));
      const values = {
        manualIn: input.inTime,
        manualOut: input.outTime,
        correctedBy: by,
        updatedAt: new Date(),
      };
      await tx
        .insert(staffCheckins)
        .values({ employeeId: input.employeeId, day: input.day, ...values })
        .onConflictDoUpdate({
          target: [staffCheckins.employeeId, staffCheckins.day],
          set: values,
        });
      return {
        id: `${input.employeeId}|${input.day}`,
        action: "checkin.correct",
        entity: "staff_checkin",
        details: { inTime: input.inTime, outTime: input.outTime },
      };
    },
  );
}

// ---------- Resignation ----------

/** Filed by the employee, or by HR for them. One that is not rejected is enough for a job. */
export function requestResign(
  input: Keyed<{ employeeId: string; lastDay: string; reason: string; approverId: string }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    null,
    input.idempotencyKey,
    "hr.resign",
    input,
    async (tx, by, role) => {
      if (input.employeeId !== by && !serverPermsOf(role).includes("module.hr"))
        refuse("Only HR can file a resignation for another person");
      if (input.approverId === input.employeeId) refuse("The approver must be someone else");
      const approver = await staffRow(tx, input.approverId);
      if (!approver.loginActive || !["hr_admin", "super_admin"].includes(approver.role))
        refuse("Choose an HR or management approver");
      await lockPayroll(tx);
      await staffRow(tx, input.employeeId);
      const state = await loadPayrollState(tx);
      const problem = resignProblem(input.employeeId, input.lastDay, state);
      if (problem) refuse(problem);
      const id = newId("RS");
      await tx.insert(resignations).values({
        id,
        employeeId: input.employeeId,
        lastDay: input.lastDay,
        createdOn: today(),
        reason: input.reason,
        approverId: input.approverId,
        status: "Pending",
        createdBy: by,
      });
      return {
        id,
        action: "resign.request",
        entity: "resignation",
        details: { employeeId: input.employeeId, lastDay: input.lastDay },
      };
    },
  );
}

/** A resignation as the rules read it, locked for the rest of the transaction. */
async function lockResign(tx: Tx, id: string) {
  await lockPayroll(tx);
  const state = await loadPayrollState(tx);
  return { state, r: state.resigns.find((x) => x.id === id) };
}

export function decideResign(
  input: Keyed<{ id: string; decision: "Approve" | "Reject" }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    "module.hr",
    input.idempotencyKey,
    "hr.resign.decide",
    input,
    async (tx, by) => {
      const { r } = await lockResign(tx, input.id);
      const problem = resignDecisionProblem(r, by);
      if (problem || !r) refuse(problem ?? "Already decided");
      const status = input.decision === "Approve" ? "Approved" : "Rejected";
      await tx
        .update(resignations)
        .set({ status, decidedBy: by, updatedAt: new Date() })
        .where(and(eq(resignations.id, input.id), eq(resignations.status, "Pending")));
      return {
        id: input.id,
        action: `resign.${status.toLowerCase()}`,
        entity: "resignation",
        details: { employeeId: r.empId },
      };
    },
  );
}

export function setClearance(
  input: Keyed<{ id: string; dept: string; ok: boolean }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    "module.hr",
    input.idempotencyKey,
    "hr.clearance",
    input,
    async (tx, by) => {
      if (!(CLEARANCE_DEPTS as readonly string[]).includes(input.dept))
        refuse("Unknown department");
      const { r } = await lockResign(tx, input.id);
      if (!r || r.status !== "Approved") refuse("The resignation must be approved first");
      if (r.settlement) refuse("The final settlement is already saved");
      if (r.empId === by) refuse("You cannot give your own clearance");
      await tx
        .update(resignations)
        .set({ clearance: { ...r.clearance, [input.dept]: input.ok }, updatedAt: new Date() })
        .where(eq(resignations.id, input.id));
      return {
        id: input.id,
        action: "resign.clearance",
        entity: "resignation",
        details: { dept: input.dept, ok: input.ok },
      };
    },
  );
}

/** Saved once, after every clearance. Arrears no salary sheet will pay are taken over by it. */
export function saveSettlement(
  input: Keyed<{ id: string; payable: number; deduction: number; note: string }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    "module.hr",
    input.idempotencyKey,
    "hr.settle",
    input,
    async (tx, by) => {
      const amounts = settlementProblem(input.payable, input.deduction);
      if (amounts) refuse(amounts);
      const { state, r } = await lockResign(tx, input.id);
      const problem = settleProblem(r);
      if (problem || !r) refuse(problem ?? "The resignation must be approved first");
      if (r.empId === by) refuse("You cannot save your own settlement");
      const settlement = {
        payable: roundTaka(input.payable),
        deduction: roundTaka(input.deduction),
        note: input.note,
        settledOn: today(),
        settledBy: by,
      };
      const taken = state.increments.filter((i) => i.empId === r.empId && isLeftToSettle(i, state));
      for (const change of taken)
        await tx
          .update(salaryChanges)
          .set({ arrearsSettled: true, updatedAt: new Date() })
          .where(eq(salaryChanges.id, change.id));
      await tx
        .update(resignations)
        .set({ settlement, updatedAt: new Date() })
        .where(eq(resignations.id, input.id));
      return {
        id: input.id,
        action: "resign.settle",
        entity: "resignation",
        details: { employeeId: r.empId, ...settlement, arrearsTaken: taken.map((c) => c.id) },
      };
    },
  );
}

// ---------- Letters, exit interviews and lists ----------

export function issueLetter(
  input: Keyed<{
    employeeId: string;
    kind: string;
    day: string;
    startDay: string | null;
    body: string;
  }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    "module.hr",
    input.idempotencyKey,
    "hr.letter",
    input,
    async (tx, by) => {
      if (!LETTER_KINDS.includes(input.kind)) refuse("Choose the letter type");
      if (!input.body.trim()) refuse("Letter text is empty");
      await staffRow(tx, input.employeeId);
      const id = newId("LT");
      await tx.insert(staffLetters).values({
        id,
        employeeId: input.employeeId,
        kind: input.kind,
        day: input.day,
        startDay: input.startDay,
        body: input.body,
        createdBy: by,
      });
      return {
        id,
        action: "letter.issue",
        entity: "staff_letter",
        details: { employeeId: input.employeeId, kind: input.kind },
      };
    },
  );
}

/** A letter is withdrawn, never deleted. */
export function withdrawLetter(
  input: Keyed<{ id: string }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    "module.hr",
    input.idempotencyKey,
    "hr.letter.withdraw",
    input,
    async (tx, by) => {
      const rows = await tx
        .update(staffLetters)
        .set({ removedAt: new Date(), removedBy: by })
        .where(and(eq(staffLetters.id, input.id), isNull(staffLetters.removedAt)))
        .returning({ id: staffLetters.id });
      if (!rows.length) refuse("Letter not found");
      return { id: input.id, action: "letter.withdraw", entity: "staff_letter", details: {} };
    },
  );
}

export function recordExitInterview(
  input: Keyed<{
    employeeId: string;
    day: string;
    reasons: string[];
    strongest: string;
    improve: string;
    supervisor: string;
    rating: number;
  }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    "module.hr",
    input.idempotencyKey,
    "hr.exit",
    input,
    async (tx, by) => {
      if (!input.reasons.length || !input.supervisor)
        refuse("Choose at least one reason and the supervisor feedback");
      const problem = ratingProblem(input.rating);
      if (problem) refuse(problem);
      await staffRow(tx, input.employeeId);
      const id = newId("EI");
      const { idempotencyKey: _key, employeeId, day, ...answers } = input;
      await tx.insert(exitInterviews).values({ id, employeeId, day, ...answers, recordedBy: by });
      return {
        id,
        action: "exit.record",
        entity: "exit_interview",
        details: { employeeId, rating: input.rating },
      };
    },
  );
}

type ListKind = "titles" | "designations" | "departments";

export function addListItem(
  input: Keyed<{ kind: ListKind; name: string; type?: Department["type"] | undefined }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(identity, "module.hr", input.idempotencyKey, "hr.list", input, async (tx) => {
    const name = input.name.replace(/\s+/g, " ").trim();
    if (!name) refuse("A name is required");
    if (input.kind === "departments" && !input.type) refuse("Choose the department type");
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"hr:list:" + input.kind}))`);
    const lists = await loadHrLists(tx);
    const names =
      input.kind === "departments" ? lists.departments.map((d) => d.name) : lists[input.kind];
    if (names.some((n) => n.toLowerCase() === name.toLowerCase()))
      refuse(
        input.kind === "departments" ? "This department already exists" : "Already in the list",
      );
    const id = newId("HL");
    await tx.insert(hrListItems).values({
      id,
      kind: input.kind,
      name,
      type: input.kind === "departments" ? input.type! : null,
    });
    return {
      id,
      action: "hr.list_add",
      entity: "hr_list_item",
      details: { kind: input.kind, name },
    };
  });
}

/** Takes a name off the list. Staff records that use it keep it. */
export function removeListItem(
  input: Keyed<{ kind: ListKind; name: string }>,
  identity: StaffIdentity,
): Promise<WriteResult> {
  return guardedWrite(
    identity,
    "module.hr",
    input.idempotencyKey,
    "hr.list.remove",
    input,
    async (tx, by) => {
      const rows = await tx
        .update(hrListItems)
        .set({ removedAt: new Date(), removedBy: by })
        .where(
          and(
            eq(hrListItems.kind, input.kind),
            eq(hrListItems.name, input.name),
            isNull(hrListItems.removedAt),
          ),
        )
        .returning({ id: hrListItems.id });
      const [first] = rows;
      if (!first) refuse("Not found in the list");
      return {
        id: first.id,
        action: "hr.list_remove",
        entity: "hr_list_item",
        details: { kind: input.kind, name: input.name },
      };
    },
  );
}
