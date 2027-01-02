// HR & Payroll (lists, attendance corrections, resignation, letters, payroll), keyed by Employee ID.
// The records live on the school server: this file holds the salary maths and rules, which the server
// runs too (hr-state.server.ts builds the same State from the database), and a memory-only copy of the
// server's answer for the screens (hr-payroll-client.ts). Nothing is read from or written to
// localStorage. The `payroll` actions below change only this copy; screens never call them.
import { createBrowserStore } from "./browser-store";
import { can, attendanceLog, getHR, type CheckIn, type LeaveRequest } from "./hr-store";
import type { Employee } from "./staff-data";
import { roundTaka } from "./amount";
import { addDays, addMonths, DAY_MS, monthLabel, thisMonth, today } from "./dates";

export const EMP_TYPES = ["Academic", "Admin", "Support Staff"] as const;
export const PAY_TYPES = ["Bank Account", "Cash"] as const;
export const LETTER_TYPES = [
  "Show cause",
  "Appointment",
  "Confirmation",
  "Warning",
  "Terminate",
] as const;
export const NOC_TYPES = ["NOC General", "NOC Medical Purpose", "NOC Abroad"] as const;
export const CLEARANCE_DEPTS = ["Academic", "Accounts", "Library", "IT & Assets", "HR"] as const;
export const EXIT_REASONS = [
  "Personal or family issue",
  "Future study",
  "Better job opportunity elsewhere",
  "Internal conflict in job environment",
  "Unacceptable management attitude",
  "No growth opportunity",
  "Other",
] as const;
export type Approval = "Pending" | "Approved" | "Rejected";

export interface Department {
  name: string;
  type: (typeof EMP_TYPES)[number];
}
export interface PayProfile {
  /** Salary before any approved change. Read the salary of a month with `grossOf()`, not from here. */
  gross: number;
  basicPct: number;
  allowance: number;
  lunch: number;
  loan: number;
  otherDeduction: number;
  payType: (typeof PAY_TYPES)[number];
  bankName: string;
  accountName: string;
  accountNo: string;
  branch: string;
  gender: "Male" | "Female";
  fileNo: string;
  title: string;
}
/** What HR may edit directly. The salary itself changes only through an approved salary change. */
export type ProfileEdit = Partial<Omit<PayProfile, "gross">>;
export interface AitSettings {
  exemptPct: number;
  maleThreshold: number;
  femaleThreshold: number;
  ratePct: number;
}
/** Salary still to be paid for a month submitted before the change was approved, and the tax on it. */
export interface Arrears {
  month: string;
  pay: number;
  tax: number;
}
/**
 * A first salary (previous 0), a raise or a cut (negative). An amount of 0 approves an old salary as it is,
 * or pays an approved one for a submitted month that the person was not paid for.
 */
export interface Increment {
  id: string;
  empId: string;
  previous: number;
  increment: number;
  next: number;
  /** The first month ("YYYY-MM") paid with the new salary. */
  month: string;
  status: Approval;
  /** Employee IDs of who made and who decided it. Records from before Dec 2026 have no maker. */
  createdBy?: string;
  decidedBy?: string;
  /** Approvals without a date are from before start months counted: that salary is already in the pay profile. */
  decidedOn?: string;
  arrears?: Arrears[];
  /** The month whose salary paid the arrears. */
  arrearsPaidIn?: string;
  /** The final settlement took the arrears over, because no salary sheet follows them. */
  arrearsSettled?: boolean;
}
export interface Adjustment {
  add: number;
  deduct: number;
  note: string;
}
export interface Period {
  from: string;
  to: string;
}
/** The dates and the rule that decided the unpaid days of a month. */
export interface DayRecord {
  absent: string[];
  late: string[];
  halfDays: string[];
  leaves: Period[];
  lateRule: number;
}
export interface PayRow {
  empId: string;
  name: string;
  department: string;
  designation: string;
  joined: string;
  workingDays: number;
  absent: number;
  late: number;
  specialLeave: number;
  shortLeave: number;
  unauthorised: number;
  payableDays: number;
  basic: number;
  gross: number;
  perDay: number;
  allowance: number;
  overtime: number;
  festival: number;
  adjustmentAdd: number;
  /** Paid with this month for earlier months after a late approval, the tax on it, and those months. */
  arrears?: number;
  arrearsAit?: number;
  arrearsMonths?: string[];
  totalEarning: number;
  absentDeduction: number;
  lateDeduction: number;
  halfDay?: number;
  halfDayDeduction?: number;
  preJoinDays?: number;
  joinDeduction?: number;
  /** Days of the month after the last working day, and what they take off the salary. */
  postExitDays?: number;
  exitDeduction?: number;
  lunch: number;
  otherDeduction: number;
  loan: number;
  ait: number;
  totalDeduction: number;
  net: number;
  payType: string;
  remarks: string;
  /** Kept with the sheet, so a last working day approved later counts the same days again. */
  record?: DayRecord;
}
/** The Managing Director sent the sheet back to HR with a reason. */
export interface SheetReturn {
  by: string;
  on: string;
  reason: string;
}
/** A salary sheet that was sent to the Managing Director. Without one the month is a draft. */
export interface PayRun {
  month: string;
  generatedOn: string;
  /** Final: the salaries are paid from these rows. Since Dec 2026 only `approveRun` sets it. */
  submitted: boolean;
  /** Sent to the Managing Director, who has not decided yet. The rows are locked. */
  waiting?: boolean;
  submittedBy?: string;
  approvedBy?: string;
  approvedOn?: string;
  /** Oldest first. */
  returns?: SheetReturn[];
  rows: PayRow[];
}
export type SheetStatus = "Draft" | "Returned" | "Waiting for approval" | "Approved";
export interface ManualAttendance {
  inTime: string;
  outTime: string;
}
export interface Resign {
  id: string;
  empId: string;
  lastDay: string;
  createdOn: string;
  reason: string;
  approverId: string;
  status: Approval;
  /** Who filed it: the employee, or HR for them. The filer cannot decide it. */
  createdBy?: string | undefined;
  decidedBy?: string | undefined;
  clearance: Partial<Record<(typeof CLEARANCE_DEPTS)[number], boolean>>;
  settlement?: { payable: number; deduction: number; note: string; settledOn: string } | undefined;
}
export interface Letter {
  id: string;
  empId: string;
  kind: string;
  date: string;
  startDate?: string | undefined;
  body: string;
}
export interface ExitInterview {
  id: string;
  empId: string;
  date: string;
  reasons: string[];
  strongest: string;
  improve: string;
  supervisor: string;
  rating: number;
}

/** The staff list with the leave and check-in records the salary maths reads. */
export interface People {
  employees: Employee[];
  leaves: LeaveRequest[];
  checkins: Record<string, CheckIn[]>;
}

export interface PayrollState {
  /** The school server's staff list and records. Without it the browser HR store is read (tests only). */
  people?: People | undefined;
  titles: string[];
  designations: string[];
  departments: Department[];
  profiles: Record<string, PayProfile>;
  ait: AitSettings;
  otRate: number;
  lateRule: number;
  manual: Record<string, Record<string, ManualAttendance>>; // empId → date → times
  overtime: Record<string, number>; // empId|month → hours
  festival: Record<string, number>; // empId|month → bonus
  adjustments: Record<string, Adjustment>; // empId|month
  increments: Increment[];
  runs: Record<string, PayRun>;
  resigns: Resign[];
  letters: Letter[];
  interviews: ExitInterview[];
}

type State = PayrollState;

export const peopleOf = (s: State): People => s.people ?? getHR();
const employeeOf = (id: string, s: State) => peopleOf(s).employees.find((e) => e.id === id) ?? null;

const uid = (p: string) => p + Math.random().toString(36).slice(2, 8).toUpperCase();
export const pKey = (empId: string, month: string) => `${empId}|${month}`;

export const defaultProfile = (e: Employee): PayProfile => ({
  gross: 0,
  basicPct: 60,
  allowance: 0,
  lunch: 0,
  loan: 0,
  otherDeduction: 0,
  payType: "Bank Account",
  bankName: "",
  accountName: e.name,
  accountNo: "",
  branch: "",
  gender: "Male",
  fileNo: "",
  title: "",
});

export const emptyPayroll = (): State => ({
  titles: ["Principal", "Academic Supervisor", "Hifz-Teacher", "Arabic-Teacher", "General-Teacher"],
  designations: [
    "Class Teacher",
    "Teacher",
    "Lead Teacher",
    "Hifz Teacher",
    "Pre Hifz Teacher",
    "Co-Ordinator",
    "Accountant",
    "Officer",
    "Cleaner",
  ],
  departments: [
    { name: "School Administration", type: "Admin" },
    { name: "Academic Department", type: "Academic" },
    { name: "Hifz Department", type: "Academic" },
    { name: "Human Resources & Administration", type: "Admin" },
    { name: "Finance & Parent Relations", type: "Admin" },
    { name: "Support Services", type: "Support Staff" },
  ],
  profiles: {},
  ait: { exemptPct: 33, maleThreshold: 350000, femaleThreshold: 400000, ratePct: 5 },
  otRate: 150,
  lateRule: 3,
  manual: {},
  overtime: {},
  festival: {},
  adjustments: {},
  increments: [],
  runs: {},
  resigns: [],
  letters: [],
  interviews: [],
});

const store = createBrowserStore<State>({
  key: "rooh-payroll-store-v1",
  seed: emptyPayroll,
  memoryOnly: true,
});
/** Replaces the copy in memory with what the school server holds. */
export const hydratePayroll = (next: State) => void store.set(() => next);
/** Empties the copy: nothing is shown until the server answers, and nothing after a sign-out. */
export const clearPayroll = () =>
  hydratePayroll({
    ...emptyPayroll(),
    titles: [],
    designations: [],
    departments: [],
    people: { employees: [], leaves: [], checkins: {} },
  });
export const usePayroll = store.use;
export const getPayroll = store.get;
export const profileOf = (e: Employee, s: State = store.get()) =>
  s.profiles[e.id] ?? defaultProfile(e);
/** Approved salary changes that count from their start month, newest first. */
const approvedChanges = (empId: string, s: State) =>
  s.increments.filter((i) => i.empId === empId && i.status === "Approved" && i.decidedOn);
/** The gross salary of a month: an approved change counts from its start month, never earlier. */
export const grossOf = (e: Employee, month: string, s: State = store.get()) =>
  approvedChanges(e.id, s).find((i) => i.month <= month)?.next ?? profileOf(e, s).gross;
/** False for people without a salary, and for one typed in directly, as was possible before Dec 2026. */
export function hasApprovedSalary(e: Employee, s: State = store.get()) {
  const saved = profileOf(e, s).gross;
  return s.increments.some(
    (i) =>
      i.empId === e.id && i.status === "Approved" && (Boolean(i.decidedOn) || i.next === saved),
  );
}

// ---------- Employed days (joining date to last working day) ----------
/**
 * The approved resignation that ends this job. One from before the joining date ended an earlier job:
 * that person was employed again.
 */
const exitOf = (e: Employee, s: State) =>
  s.resigns.find(
    (r) =>
      r.empId === e.id && r.status === "Approved" && Boolean(r.lastDay) && r.lastDay >= e.joined,
  );
/** The days of a month on which the person is employed. `from` is after `to` when there are none. */
function employedDays(e: Employee, month: string, s: State): Period {
  const first = `${month}-01`;
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const lastDay = exitOf(e, s)?.lastDay ?? last;
  return {
    from: e.joined > first ? e.joined : first,
    to: lastDay < last ? lastDay : last,
  };
}
/** Whether the person is employed on at least one day of the month. Only then is there a salary. */
function worksIn(e: Employee, month: string, s: State = store.get()) {
  const { from, to } = employedDays(e, month, s);
  return from <= to;
}
/** Who works here in a month but has no approved salary, so HR can send it for approval. */
export const withoutApprovedSalary = (month: string, s: State = store.get()) =>
  peopleOf(s).employees.filter((e) => worksIn(e, month, s) && !hasApprovedSalary(e, s));

// ---------- Attendance (device/demo log + HR corrections) ----------
const toMin = (t: string) => {
  const [h = 0, m = 0] = t.split(":").map(Number);
  return h * 60 + m;
};
export interface DayRow {
  date: string;
  inTime: string;
  outTime: string;
  late: number;
  overtime: number;
  worked: number;
  status: "Present" | "Late" | "Absent" | "Leave";
}
/** One row per recorded day; HR's manual entry for a date replaces the machine/demo row. */
export function empAttendance(e: Employee, s: State = store.get()): DayRow[] {
  const [start = "08:00", end = "16:00"] = e.workingHours.split("-");
  const base = attendanceLog(e, peopleOf(s).checkins[e.id] ?? []);
  const byDate = new Map(
    base.map((r) => [
      r.date,
      r as { date: string; inTime: string; outTime: string; status: DayRow["status"] },
    ]),
  );
  for (const [date, m] of Object.entries(s.manual[e.id] ?? {}))
    byDate.set(date, { date, inTime: m.inTime, outTime: m.outTime, status: "Present" });
  return [...byDate.values()]
    .map((r) => {
      if (r.inTime === "—" || !r.inTime)
        return {
          ...r,
          inTime: "—",
          outTime: "—",
          late: 0,
          overtime: 0,
          worked: 0,
          status: (r.status === "Leave" ? "Leave" : "Absent") as DayRow["status"],
        };
      const late = Math.max(0, toMin(r.inTime) - toMin(start));
      const out = r.outTime && r.outTime !== "—" ? toMin(r.outTime) : 0;
      return {
        ...r,
        late,
        overtime: out ? Math.max(0, out - toMin(end)) : 0,
        worked: out ? Math.max(0, out - toMin(r.inTime)) : 0,
        status: (late > 0 ? "Late" : "Present") as DayRow["status"],
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}
export const hhmm = (min: number) =>
  min ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m` : "—";

/** School working days (Sun–Thu) in a period. */
function workingDays({ from, to }: Period) {
  let n = 0;
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const weekday = new Date(date).getUTCDay();
    if (weekday !== 5 && weekday !== 6) n++;
  }
  return n;
}
const approvedLeaves = (empId: string, s: State, type?: LeaveRequest["type"]) =>
  peopleOf(s).leaves.filter(
    (l) => l.empId === empId && l.status === "Approved" && (!type || l.type === type),
  );
/** Leave days that fall inside the period. A leave over two months counts in each for its own days. */
const leaveDaysIn = (leaves: Period[], period: Period) =>
  leaves.reduce((total, l) => {
    const from = l.from > period.from ? l.from : period.from;
    const to = l.to < period.to ? l.to : period.to;
    return from <= to
      ? total + Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1
      : total;
  }, 0);

/** Monthly income tax: yearly taxable (after exemption % and gender threshold) × rate, ÷ 12. */
export function aitOf(gross: number, gender: string, s: State = store.get()) {
  const yearly = gross * 12 * (1 - s.ait.exemptPct / 100);
  const taxable = Math.max(
    0,
    yearly - (gender === "Female" ? s.ait.femaleThreshold : s.ait.maleThreshold),
  );
  return Math.round((taxable * s.ait.ratePct) / 100 / 12);
}

interface UnpaidDays {
  unauthorised: number;
  lateDays: number;
  halfDay: number;
  preJoinDays: number;
  postExitDays: number;
}
/** What unpaid days cost: a day is gross ÷ 30, a half day half of that. */
function dayDeductions(gross: number, days: UnpaidDays) {
  const perDay = Math.round(gross / 30);
  return {
    perDay,
    absentDeduction: days.unauthorised * perDay,
    lateDeduction: days.lateDays * perDay,
    halfDayDeduction: Math.round((days.halfDay * perDay) / 2),
    joinDeduction: days.preJoinDays * perDay,
    exitDeduction: days.postExitDays * perDay,
  };
}
/** The part of a month's salary that was earned on the days that count. */
function earnedOf(gross: number, days: UnpaidDays) {
  const d = dayDeductions(gross, days);
  const unpaid =
    d.absentDeduction + d.lateDeduction + d.halfDayDeduction + d.joinDeduction + d.exitDeduction;
  return Math.max(0, gross - unpaid);
}
const unpaidDaysOf = (r: PayRow): UnpaidDays => ({
  unauthorised: r.unauthorised,
  lateDays: Math.max(0, r.workingDays - r.unauthorised - r.payableDays),
  halfDay: r.halfDay ?? 0,
  preJoinDays: r.preJoinDays ?? 0,
  postExitDays: r.postExitDays ?? 0,
});
/** What the attendance, the leave list and the late rule say now about a month. */
function dayRecordOf(e: Employee, month: string, s: State): DayRecord {
  const rows = empAttendance(e, s).filter((r) => r.date.startsWith(month));
  const datesOf = (list: DayRow[]) => list.map((r) => r.date);
  const [start = "08:00", end = "16:00"] = e.workingHours.split("-");
  const shift = Math.max(60, toMin(end) - toMin(start));
  return {
    absent: datesOf(rows.filter((r) => r.status === "Absent")),
    late: datesOf(rows.filter((r) => r.status === "Late")),
    // Half day: attended but worked less than half of the scheduled office hours.
    halfDays: datesOf(
      rows.filter(
        (r) =>
          (r.status === "Present" || r.status === "Late") && r.worked > 0 && r.worked < shift / 2,
      ),
    ),
    leaves: approvedLeaves(e.id, s)
      .filter((l) => l.from.slice(0, 7) <= month && l.to.slice(0, 7) >= month)
      .map(({ from, to }) => ({ from, to })),
    lateRule: s.lateRule,
  };
}
/** Counts a period: absence without approved leave and every `lateRule` lates cost a day. */
function countDays(record: DayRecord, period: Period) {
  const daysIn = (dates: string[]) =>
    dates.filter((date) => date >= period.from && date <= period.to).length;
  const absent = daysIn(record.absent);
  const late = daysIn(record.late);
  return {
    absent,
    late,
    halfDay: daysIn(record.halfDays),
    unauthorised: Math.max(0, absent - leaveDaysIn(record.leaves, period)),
    lateDays: record.lateRule > 0 ? Math.floor(late / record.lateRule) : 0,
  };
}
/**
 * The unpaid days of a submitted month. In the month somebody leaves they are counted again up to the last
 * working day, from the record on the sheet. Only people who are not on the sheet are counted live.
 */
function unpaidDaysNow(e: Employee, month: string, paid: PayRow | undefined, s: State): UnpaidDays {
  const leavesNow = exitOf(e, s)?.lastDay.startsWith(month);
  if (paid && !leavesNow) return unpaidDaysOf(paid);
  const record = paid?.record ?? dayRecordOf(e, month, s);
  return { ...countDays(record, employedDays(e, month, s)), ...daysNotEmployed(e, month, s) };
}
const sumOf = (list: Arrears[], key: "pay" | "tax") =>
  roundTaka(list.reduce((total, a) => total + a[key], 0));
/** Loan, lunch and other deductions that a month's pay was too small for. Its net stopped at 0. */
function deductionsNotTaken(r: PayRow) {
  const unpaidDays =
    r.absentDeduction +
    r.lateDeduction +
    (r.halfDayDeduction ?? 0) +
    (r.joinDeduction ?? 0) +
    (r.exitDeduction ?? 0);
  const earned = Math.max(0, r.gross - unpaidDays) + r.totalEarning - r.gross;
  return Math.max(0, r.totalDeduction - unpaidDays - earned);
}

/** Salary paid for days after the last working day, on a sheet submitted before the resignation counted. */
const paidAfterExit = (paid: PayRow, days: UnpaidDays) =>
  Math.max(0, earnedOf(paid.gross, unpaidDaysOf(paid)) - earnedOf(paid.gross, days));
/**
 * What a submitted month still owes at this salary, before any arrears: the salary it should have had,
 * minus what was paid and the deductions it was too small for. Paid salary is never taken back here.
 */
function owedFor(
  e: Employee,
  month: string,
  gross: number,
  paid: PayRow | undefined,
  s: State,
): number {
  const days = unpaidDaysNow(e, month, paid, s);
  // Whoever was not on that month's sheet was paid nothing for it.
  if (!paid) return earnedOf(gross, days);
  const notTaken = deductionsNotTaken(paid) + Math.max(0, paidAfterExit(paid, days) - paid.net);
  const paidForDays = Math.min(
    earnedOf(paid.gross, days),
    earnedOf(paid.gross, unpaidDaysOf(paid)),
  );
  return Math.max(0, roundTaka(earnedOf(gross, days) - paidForDays - notTaken));
}

/** What a salary change still owes for months that are already submitted. */
export function arrearsOf(
  change: Pick<Increment, "empId" | "previous" | "next" | "month">,
  s: State = store.get(),
): Arrears[] {
  const e = employeeOf(change.empId, s);
  if (!e) return [];
  const { gender } = profileOf(e, s);
  const lastMonth = exitOf(e, s)?.lastDay.slice(0, 7);
  const granted = approvedChanges(e.id, s).flatMap((i) => i.arrears ?? []);
  return Object.values(s.runs)
    .filter((run) => run.submitted && run.month >= change.month && worksIn(e, run.month, s))
    .sort((a, b) => a.month.localeCompare(b.month))
    .flatMap(({ month, rows }) => {
      const paid = rows.find((r) => r.empId === e.id);
      const earlier = granted.filter((a) => a.month === month);
      let before = sumOf(earlier, "pay");
      // Arrears approved before the resignation counted the whole month. The settlement corrects them.
      if (month === lastMonth)
        before = Math.min(before, owedFor(e, month, change.previous, paid, s));
      const pay = roundTaka(owedFor(e, month, change.next, paid, s) - before);
      if (pay <= 0) return [];
      // What an earlier change added to this month is taxed already, so only the new step counts.
      const taxedGross = earlier.length ? change.previous : (paid?.gross ?? 0);
      const tax = aitOf(change.next, gender, s) - aitOf(taxedGross, gender, s);
      return [{ month, pay, tax: Math.min(pay, Math.max(0, tax)) }];
    });
}
/** Changes whose arrears belong in this month's salary: the first one submitted after the months owed. */
export const arrearsDueIn = (empId: string, month: string, s: State) =>
  s.increments.filter((i) => {
    const last = i.arrears?.at(-1);
    if (i.empId !== empId || !last || i.arrearsSettled) return false;
    if (i.arrearsPaidIn) return i.arrearsPaidIn === month;
    return last.month < month && !s.runs[month]?.submitted;
  });

/** Unpaid days before joining and after the last working day, of the 30 days that a month's salary is for. */
function daysNotEmployed(e: Employee, month: string, s: State) {
  const lastDay = exitOf(e, s)?.lastDay;
  // Whoever stays until the last date of the month gets all of it, also in February.
  const leavesEarly = lastDay && lastDay.startsWith(month) && addDays(lastDay, 1).startsWith(month);
  return {
    preJoinDays: e.joined.startsWith(month) ? Number(e.joined.slice(8, 10)) - 1 : 0,
    postExitDays: leavesEarly ? Math.max(0, 30 - Number(lastDay.slice(8, 10))) : 0,
  };
}

/** The one salary rule: a day is gross ÷ 30, and `countDays` says which days are not paid. */
export function payslipOf(
  e: Employee,
  month: string,
  s: State = store.get(),
  record: DayRecord = dayRecordOf(e, month, s),
): PayRow {
  const p = profileOf(e, s);
  const gross = grossOf(e, month, s);
  const employed = employedDays(e, month, s);
  const { absent, late, halfDay, unauthorised, lateDays } = countDays(record, employed);
  const specialLeave = leaveDaysIn(approvedLeaves(e.id, s, "Special"), employed);
  const shortLeave =
    leaveDaysIn(approvedLeaves(e.id, s, "Short"), employed) +
    leaveDaysIn(approvedLeaves(e.id, s, "Early"), employed);
  const wd = workingDays(employed);
  const adj = s.adjustments[pKey(e.id, month)];
  const overtime = Math.round((s.overtime[pKey(e.id, month)] ?? 0) * s.otRate);
  const festival = s.festival[pKey(e.id, month)] ?? 0;
  const basic = Math.round((gross * p.basicPct) / 100);
  const owed = arrearsDueIn(e.id, month, s).flatMap((i) => i.arrears ?? []);
  const arrears = sumOf(owed, "pay");
  const arrearsAit = sumOf(owed, "tax");
  const totalEarning = roundTaka(
    gross + p.allowance + overtime + festival + (adj?.add ?? 0) + arrears,
  );
  const { preJoinDays, postExitDays } = daysNotEmployed(e, month, s);
  const { perDay, absentDeduction, lateDeduction, halfDayDeduction, joinDeduction, exitDeduction } =
    dayDeductions(gross, { unauthorised, lateDays, halfDay, preJoinDays, postExitDays });
  const ait = aitOf(gross, p.gender, s);
  const otherDeduction = p.otherDeduction + (adj?.deduct ?? 0);
  const totalDeduction = roundTaka(
    absentDeduction +
      lateDeduction +
      halfDayDeduction +
      joinDeduction +
      exitDeduction +
      p.lunch +
      otherDeduction +
      p.loan +
      ait +
      arrearsAit,
  );
  return {
    empId: e.id,
    name: e.name,
    department: e.department,
    designation: e.designation,
    joined: e.joined,
    workingDays: wd,
    absent,
    late,
    specialLeave,
    shortLeave,
    unauthorised,
    payableDays: Math.max(0, wd - unauthorised - lateDays),
    basic,
    gross,
    perDay,
    allowance: p.allowance,
    overtime,
    festival,
    adjustmentAdd: adj?.add ?? 0,
    arrears,
    arrearsAit,
    arrearsMonths: [...new Set(owed.map((a) => a.month))].sort(),
    totalEarning,
    absentDeduction,
    lateDeduction,
    halfDay,
    halfDayDeduction,
    preJoinDays,
    joinDeduction,
    postExitDays,
    exitDeduction,
    lunch: p.lunch,
    otherDeduction,
    loan: p.loan,
    ait,
    totalDeduction,
    net: Math.max(0, roundTaka(totalEarning - totalDeduction)),
    payType: p.payType,
    remarks: adj?.note ?? "",
    record,
  };
}
/** Where the salary sheet of a month stands. */
export function sheetStatus(month: string, s: State = store.get()): SheetStatus {
  const run = s.runs[month];
  if (run?.submitted) return "Approved";
  if (run?.waiting) return "Waiting for approval";
  return run?.returns?.length ? "Returned" : "Draft";
}
/** Months whose salary sheet has this status, oldest first. Drafts that were never sent are not saved. */
export const monthsWithSheet = (status: SheetStatus, s: State = store.get()) =>
  Object.keys(s.runs)
    .filter((month) => sheetStatus(month, s) === status)
    .sort();
/** The salary sheet of a month: as HR sent it, or live for everybody employed in it until then. */
export function salarySheet(month: string, s: State = store.get()): PayRow[] {
  const run = s.runs[month];
  if (run && (run.submitted || run.waiting)) return run.rows;
  return peopleOf(s)
    .employees.filter((e) => worksIn(e, month, s))
    .map((e) => payslipOf(e, month, s));
}
/**
 * Whether a waiting sheet still says what the rules, salaries, leaves and staff list say now. Attendance
 * dates stay as they were sent: a new day in the current month does not make its sheet wrong.
 */
export function isUpToDate(run: PayRun, s: State) {
  const rowsNow = peopleOf(s)
    .employees.filter((e) => worksIn(e, run.month, s))
    .map((e) => {
      const sent = run.rows.find((r) => r.empId === e.id)?.record;
      if (!sent) return payslipOf(e, run.month, s);
      const { absent, late, halfDays } = sent;
      const record = { ...dayRecordOf(e, run.month, s), absent, late, halfDays };
      return payslipOf(e, run.month, s, record);
    });
  // The order of the staff list does not matter, only what is on it.
  // The database does not keep the order of a row's fields either.
  const textOf = (rows: PayRow[]) =>
    rows
      .map((r) =>
        JSON.stringify(r, (_, v: unknown) =>
          v && typeof v === "object" && !Array.isArray(v)
            ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
            : v,
        ),
      )
      .sort()
      .join();
  return textOf(rowsNow) === textOf(run.rows);
}

// ---------- Final settlement ----------
/** True when a leaver's arrears up to this month are for the final settlement: no salary sheet follows them. */
export function arrearsLeftToSettle(empId: string, upTo: string, s: State = store.get()) {
  const e = employeeOf(empId, s);
  const lastMonth = e && exitOf(e, s)?.lastDay.slice(0, 7);
  return Boolean(lastMonth && (upTo >= lastMonth || s.runs[lastMonth]?.submitted));
}
export const isLeftToSettle = (i: Increment, s: State) => {
  const last = i.arrears?.at(-1);
  if (!last || i.arrearsPaidIn || i.arrearsSettled) return false;
  return arrearsLeftToSettle(i.empId, last.month, s);
};
const afterTax = (list: Arrears[]) => roundTaka(sumOf(list, "pay") - sumOf(list, "tax"));
/** The part of a month's arrears, up to `most`, that was really earned. */
function earnedPart(list: Arrears[], month: string, most: number): Arrears {
  const inMonth = list.filter((a) => a.month === month);
  const pay = Math.min(sumOf(inMonth, "pay"), most);
  return { month, pay, tax: Math.min(pay, sumOf(inMonth, "tax")) };
}

export interface FinalPay {
  /** The last month worked. Its salary is paid by the salary sheet only, never by the settlement. */
  month: string;
  submitted: boolean;
  /** The month was submitted without the employee, so nobody was paid for it. Only a salary change can. */
  missing: boolean;
  salary: number;
  /** Arrears that no salary sheet will pay any more, after tax. */
  arrears: number;
  /** Paid for days after the last working day, because the sheet was submitted before the approval. */
  overpaid: number;
}
/**
 * What the salary sheets leave for the final settlement of an approved resignation. Null when it does not
 * end the present job: the joining date was moved after the last working day.
 */
export function finalPayOf(r: Resign, s: State = store.get()): FinalPay | null {
  const e = employeeOf(r.empId, s);
  if (!e || exitOf(e, s)?.id !== r.id) return null;
  const month = r.lastDay.slice(0, 7);
  const submitted = Boolean(s.runs[month]?.submitted);
  const lastRow = salarySheet(month, s).find((x) => x.empId === e.id);
  const paid = submitted ? lastRow : undefined;

  let overpaid = paid
    ? Math.min(paid.net, paidAfterExit(paid, unpaidDaysNow(e, month, paid, s)))
    : 0;
  for (const run of Object.values(s.runs)) {
    if (!run.submitted || run.month <= month) continue;
    const row = run.rows.find((x) => x.empId === e.id);
    // Arrears on a later sheet are for earlier months. They are looked at below.
    if (row) overpaid += Math.max(0, row.net - (row.arrears ?? 0) + (row.arrearsAit ?? 0));
  }

  // Arrears approved before the resignation may count days after the last working day.
  const changes = s.increments.filter((i) => i.empId === e.id);
  const paidArrears = changes.filter((i) => i.arrearsPaidIn).flatMap((i) => i.arrears ?? []);
  const unpaidArrears = changes.filter((i) => isLeftToSettle(i, s)).flatMap((i) => i.arrears ?? []);
  const earlier = (list: Arrears[]) => list.filter((a) => a.month < month);
  const gross = grossOf(e, month, s);
  const owed = submitted ? owedFor(e, month, gross, paid, s) : 0;
  const kept = earnedPart(paidArrears, month, owed);
  const left = earnedPart(unpaidArrears, month, owed - kept.pay);
  overpaid += afterTax(paidArrears) - afterTax([...earlier(paidArrears), kept]);
  // An absence after the last working day may cost more on the sheet than the days not worked. That needs
  // no salary change: the salary was approved, only the days were counted wrong.
  const deductedAfterExit = paid
    ? earnedOf(gross, unpaidDaysNow(e, month, paid, s)) - earnedOf(gross, unpaidDaysOf(paid))
    : 0;
  const paidBack = Math.max(0, Math.min(deductedAfterExit, owed - kept.pay - left.pay));
  return {
    month,
    submitted,
    missing: submitted && !lastRow,
    salary: lastRow?.net ?? 0,
    arrears: roundTaka(afterTax([...earlier(unpaidArrears), left]) + paidBack),
    overpaid: roundTaka(overpaid),
  };
}
/**
 * Why an employee cannot get this joining date, or null. A date after the last working day starts a new job,
 * so the old one must be finished first: its last salary and its final settlement.
 */
export function joiningDateProblem(empId: string, joined: string, s: State = store.get()) {
  const e = employeeOf(empId, s);
  const r =
    e &&
    s.resigns.find(
      (x) =>
        x.empId === empId && x.status !== "Rejected" && x.lastDay >= e.joined && x.lastDay < joined,
    );
  if (!r) return null;
  const lastMonth = r.lastDay.slice(0, 7);
  if (r.status === "Pending") return "A resignation of this employee is waiting for a decision";
  if (joined.startsWith(lastMonth))
    return `This employee still works here in ${monthLabel(lastMonth)}. A new job can start in the month after it`;
  if (!s.runs[lastMonth]?.submitted)
    return `The salary of ${monthLabel(lastMonth)} must be submitted and approved first: it is the last one of the old job`;
  if (!r.settlement) return "Save the final settlement of the old job first";
  // The settlement took this salary back, but the sheet still counts the month as paid.
  const paidMonth = Object.values(s.runs).find(
    (run) =>
      run.submitted &&
      run.month >= joined.slice(0, 7) &&
      run.rows.some((row) => row.empId === empId),
  )?.month;
  if (paidMonth)
    return `The salary of ${monthLabel(paidMonth)} is already submitted with the old job on it. Choose a date in a later month and pay the earlier days as an adjustment`;
  return null;
}
export interface PayLine {
  label: string;
  amount: number;
}
/** The lines of a payslip, on screen and in print. They always add up to its two totals. */
export function payslipLines(r: PayRow): { earnings: PayLine[]; deductions: PayLine[] } {
  const line = (label: string, amount = 0): PayLine[] => (amount ? [{ label, amount }] : []);
  const owedFor = (r.arrearsMonths ?? []).map(monthLabel).join(", ");
  return {
    earnings: [
      { label: "Gross salary", amount: r.gross },
      ...line("Additional allowance", r.allowance),
      ...line("Overtime", r.overtime),
      ...line("Festival bonus", r.festival),
      ...line("Adjustment", r.adjustmentAdd),
      ...line(`Arrears (${owedFor})`, r.arrears),
    ],
    deductions: [
      ...line("Absent deduction", r.absentDeduction),
      ...line("Late deduction", r.lateDeduction),
      ...line("Half-day deduction", r.halfDayDeduction),
      ...line("Days before joining", r.joinDeduction),
      ...line("Days after the last working day", r.exitDeduction),
      ...line("Lunch", r.lunch),
      ...line("Loan adjustment", r.loan),
      ...line("AIT (income tax)", r.ait),
      ...line("AIT on arrears", r.arrearsAit),
      ...line("Other deduction", r.otherDeduction),
    ],
  };
}

// ---------- Actions ----------
const mayManageSalary = (byId: string) => {
  const by = employeeOf(byId, store.get());
  return Boolean(by && can(by, "module.hr"));
};
/** Super Admin is the role of the Managing Director. */
export const isManagingDirector = (byId: string) => {
  const by = employeeOf(byId, store.get());
  return Boolean(by && by.role === "super_admin" && by.loginActive !== false);
};
const NO_PAYROLL_PERMISSION = "You do not have permission to change payroll";
const lockedProblem = (month: string) =>
  sheetStatus(month) === "Waiting for approval"
    ? `The salary of ${monthLabel(month)} is waiting for the Managing Director, so nothing can be changed`
    : null;
/** Why the amounts of a month cannot be changed by this person now, or null. */
function monthInputProblem(month: string, byId: string) {
  if (!mayManageSalary(byId)) return NO_PAYROLL_PERMISSION;
  if (sheetStatus(month) === "Approved")
    return `The salary of ${monthLabel(month)} is already approved`;
  return lockedProblem(month);
}
/** Why this person cannot decide the salary sheet of a month, or null. */
function decideRunProblem(run: PayRun | undefined, byId: string) {
  if (!isManagingDirector(byId)) return "Only the Managing Director can decide a salary sheet";
  if (!run?.waiting) return "This salary sheet is not waiting for approval";
  if (run.submittedBy === byId) return "Another person must decide the salary sheet you sent";
  return null;
}
/** Why a salary change is not possible, or null. Checked when it is written and again when it is approved. */
export function salaryChangeProblem(empId: string, increment: number, month: string, s: State) {
  const e = employeeOf(empId, s);
  if (!e) return "The employee is not in the staff list";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return "Choose the month the new salary starts from";
  if (month < e.joined.slice(0, 7)) return "The new salary cannot start before the joining month";
  const exit = exitOf(e, s);
  if (exit?.settlement) return "The final settlement of this employee is already saved";
  if (exit && month > exit.lastDay.slice(0, 7))
    return `This employee leaves in ${monthLabel(exit.lastDay.slice(0, 7))}. The new salary cannot start after that month`;
  const latest = approvedChanges(empId, s)[0];
  if (latest && month < latest.month)
    return `The salary already changes in ${monthLabel(latest.month)}. Choose that month or a later one`;
  const gross = grossOf(e, month, s);
  if (!Number.isFinite(increment) || gross + increment <= 0) return "Enter a valid amount";
  // An amount of 0 approves an old salary as it is, or pays an approved one for a month that was missed.
  const nothingOwed = !arrearsOf({ empId, previous: gross, next: gross, month }, s).length;
  if (increment === 0 && hasApprovedSalary(e, s) && nothingOwed) return "Enter a valid amount";
  const submitted = Object.values(s.runs).filter((run) => run.submitted && run.month >= month);
  const lastPaid = submitted
    .map((run) => run.month)
    .sort()
    .at(-1);
  if (increment < 0 && lastPaid)
    return `The salary of ${monthLabel(lastPaid)} is already submitted. A lower salary can only start after it`;
  return null;
}
/** Why this person cannot decide a Pending salary change, or null. */
export function salaryDecisionProblem(
  change: Increment,
  status: "Approved" | "Rejected",
  byId: string,
  s: State,
): string | null {
  if (change.empId === byId) return "You cannot decide your own salary";
  if (change.createdBy === byId) return "Another person must decide the salary change you wrote";
  if (status === "Rejected") return null;
  // The staff list, the salary or the submitted months may have changed since it was written.
  const problem = salaryChangeProblem(change.empId, change.increment, change.month, s);
  if (problem) return problem;
  const e = employeeOf(change.empId, s)!;
  if (!change.createdBy || grossOf(e, change.month, s) !== change.previous)
    return "This salary change is out of date. Reject it and write it again";
  return null;
}
/** Why a resignation cannot be filed, or null. One that is not rejected is enough for a job. */
export function resignProblem(empId: string, lastDay: string, s: State) {
  const joined = employeeOf(empId, s)?.joined ?? "";
  if (lastDay < joined) return "The last working day cannot be before the joining date";
  // A resignation from before the joining date ended an earlier job here.
  const thisJob = s.resigns.filter((x) => x.empId === empId && x.lastDay >= joined);
  if (thisJob.some((x) => x.status !== "Rejected"))
    return "A resignation for this employee already exists";
  return null;
}
/** Why this person cannot decide a resignation, or null. */
export function resignDecisionProblem(r: Resign | undefined, byId: string) {
  if (!r || r.status !== "Pending") return "Already decided";
  if (r.empId === byId) return "You cannot decide your own resignation";
  if (r.createdBy === byId) return "Another person must decide the resignation you wrote";
  return null;
}
/** Why the final settlement cannot be saved now, or null. */
export function settleProblem(r: Resign | undefined) {
  if (!r || r.status !== "Approved") return "The resignation must be approved first";
  if (r.settlement) return "The final settlement is already saved";
  if (CLEARANCE_DEPTS.some((d) => !r.clearance[d]))
    return "All departments must give clearance first";
  return null;
}
export const payroll = {
  /** Saves pay details. The salary stays as it is: it needs `addIncrement` and a second person. */
  saveProfile(empId: string, edit: ProfileEdit, byId: string): string | null {
    if (!mayManageSalary(byId)) return "You do not have permission to change pay details";
    const e = employeeOf(empId, store.get());
    if (!e) return "The employee is not in the staff list";
    store.set((s) => {
      const saved = profileOf(e, s);
      return {
        ...s,
        profiles: { ...s.profiles, [empId]: { ...saved, ...edit, gross: saved.gross } },
      };
    });
    return null;
  },
  saveAit(a: AitSettings, otRate: number, lateRule: number, byId: string): string | null {
    if (!mayManageSalary(byId)) return NO_PAYROLL_PERMISSION;
    store.set((s) => ({ ...s, ait: a, otRate, lateRule }));
    return null;
  },
  /** Corrects the attendance of a day. In an approved month it no longer changes the sheet. */
  setManual(empId: string, date: string, m: ManualAttendance, byId: string): string | null {
    if (!mayManageSalary(byId)) return NO_PAYROLL_PERMISSION;
    const problem = lockedProblem(date.slice(0, 7));
    if (problem) return problem;
    if (m.outTime && toMin(m.outTime) <= toMin(m.inTime)) return "Out time must be after in time";
    store.set((s) => ({
      ...s,
      manual: { ...s.manual, [empId]: { ...s.manual[empId], [date]: m } },
    }));
    return null;
  },
  setOvertime(empId: string, month: string, hours: number, byId: string): string | null {
    const problem = monthInputProblem(month, byId);
    if (problem) return problem;
    store.set((s) => ({ ...s, overtime: { ...s.overtime, [pKey(empId, month)]: hours } }));
    return null;
  },
  setFestival(empId: string, month: string, amount: number, byId: string): string | null {
    const problem = monthInputProblem(month, byId);
    if (problem) return problem;
    store.set((s) => ({ ...s, festival: { ...s.festival, [pKey(empId, month)]: amount } }));
    return null;
  },
  setAdjustment(empId: string, month: string, a: Adjustment, byId: string): string | null {
    const problem = monthInputProblem(month, byId);
    if (problem) return problem;
    store.set((s) => ({ ...s, adjustments: { ...s.adjustments, [pKey(empId, month)]: a } }));
    return null;
  },
  /** Writes a first salary, a raise or a cut. Nothing changes until a second person approves it. */
  addIncrement(empId: string, increment: number, month: string, byId: string): string | null {
    if (!mayManageSalary(byId)) return "You do not have permission to change salaries";
    const saved = store.get();
    const problem = salaryChangeProblem(empId, increment, month, saved);
    if (problem) return problem;
    if (saved.increments.some((i) => i.empId === empId && i.status === "Pending"))
      return "A salary change is already waiting for approval";
    const previous = grossOf(employeeOf(empId, saved)!, month, saved);
    const change: Increment = {
      id: uid("IC-"),
      empId,
      previous,
      increment,
      next: roundTaka(previous + increment),
      month,
      status: "Pending",
      createdBy: byId,
    };
    store.set((s) => ({ ...s, increments: [change, ...s.increments] }));
    return null;
  },
  /**
   * An approved change counts from its start month; months already submitted become arrears in the next
   * salary. The maker and the employee cannot decide.
   */
  decideIncrement(id: string, status: "Approved" | "Rejected", byId: string): string | null {
    const saved = store.get();
    const change = saved.increments.find((i) => i.id === id);
    if (!change || change.status !== "Pending") return "This salary change is already decided";
    if (!mayManageSalary(byId)) return "You do not have permission to decide salary changes";
    const problem = salaryDecisionProblem(change, status, byId, saved);
    if (problem) return problem;
    const decision: Partial<Increment> = { status, decidedBy: byId, decidedOn: today() };
    if (status === "Approved") decision.arrears = arrearsOf(change, saved);
    store.set((s) => ({
      ...s,
      increments: s.increments.map((i) => (i.id === id ? { ...i, ...decision } : i)),
    }));
    return null;
  },
  /** HR sends the month's salary sheet to the Managing Director. It is locked until they decide. */
  submitRun(month: string, byId: string): string | null {
    if (!mayManageSalary(byId)) return "You do not have permission to submit salaries";
    // Whoever approves the sheet cannot be the one who made it.
    if (isManagingDirector(byId))
      return "HR prepares the salary sheet. The Managing Director only approves it";
    const saved = store.get();
    const status = sheetStatus(month, saved);
    if (status === "Approved") return "This month's salary is already approved";
    if (status === "Waiting for approval")
      return "This month's salary is already sent for approval";
    if (month > thisMonth()) return `${monthLabel(month)} has not started yet`;
    const run: PayRun = {
      month,
      generatedOn: today(),
      submitted: false,
      waiting: true,
      submittedBy: byId,
      returns: saved.runs[month]?.returns ?? [],
      rows: salarySheet(month, saved),
    };
    store.set((s) => ({ ...s, runs: { ...s.runs, [month]: run } }));
    return null;
  },
  /** Makes the salary sheet final. The arrears on it count as paid from now on. */
  approveRun(month: string, byId: string): string | null {
    const saved = store.get();
    const run = saved.runs[month];
    const problem = decideRunProblem(run, byId);
    if (problem || !run) return problem;
    // A salary, a leave, a resignation or a rule may have changed since HR sent it.
    if (!isUpToDate(run, saved))
      return "Something on this sheet changed after it was sent. Return it, so HR can send it again";
    const paid = new Set(
      run.rows.flatMap((r) => arrearsDueIn(r.empId, month, saved)).map((change) => change.id),
    );
    const approved: PayRun = {
      ...run,
      submitted: true,
      waiting: false,
      approvedBy: byId,
      approvedOn: today(),
    };
    store.set((s) => ({
      ...s,
      runs: { ...s.runs, [month]: approved },
      increments: s.increments.map((i) => (paid.has(i.id) ? { ...i, arrearsPaidIn: month } : i)),
    }));
    return null;
  },
  /** Sends the sheet back to HR, who corrects the month and submits it again. */
  returnRun(month: string, reason: string, byId: string): string | null {
    const run = store.get().runs[month];
    const problem = decideRunProblem(run, byId);
    if (problem || !run) return problem;
    if (!reason.trim()) return "Write what HR has to correct";
    const returns = [...(run.returns ?? []), { by: byId, on: today(), reason: reason.trim() }];
    store.set((s) => ({
      ...s,
      runs: { ...s.runs, [month]: { ...run, waiting: false, returns } },
    }));
    return null;
  },
  requestResign(r: Omit<Resign, "id" | "status" | "clearance" | "createdOn">) {
    const problem = resignProblem(r.empId, r.lastDay, store.get());
    if (problem) return problem;
    store.set((s) => ({
      ...s,
      resigns: [
        { ...r, id: uid("RS-"), status: "Pending", clearance: {}, createdOn: today() },
        ...s.resigns,
      ],
    }));
    return null;
  },
  decideResign(id: string, status: "Approved" | "Rejected", byId: string) {
    const r = store.get().resigns.find((x) => x.id === id);
    const problem = resignDecisionProblem(r, byId);
    if (problem) return problem;
    store.set((s) => ({
      ...s,
      resigns: s.resigns.map((x) => (x.id === id ? { ...x, status, decidedBy: byId } : x)),
    }));
    return null;
  },
  setClearance(id: string, dept: (typeof CLEARANCE_DEPTS)[number], ok: boolean) {
    store.set((s) => ({
      ...s,
      resigns: s.resigns.map((r) =>
        r.id === id ? { ...r, clearance: { ...r.clearance, [dept]: ok } } : r,
      ),
    }));
  },
  /** Saves the final settlement. The arrears that `finalPayOf` leaves to it count as paid from now on. */
  settle(
    id: string,
    payable: number,
    deduction: number,
    note: string,
    byId: string,
  ): string | null {
    if (!mayManageSalary(byId)) return "You do not have permission to save a settlement";
    const saved = store.get();
    const r = saved.resigns.find((x) => x.id === id);
    const problem = settleProblem(r);
    if (problem || !r) return problem;
    store.set((s) => ({
      ...s,
      resigns: s.resigns.map((x) =>
        x.id === id ? { ...x, settlement: { payable, deduction, note, settledOn: today() } } : x,
      ),
      increments: s.increments.map((i) =>
        i.empId === r.empId && isLeftToSettle(i, saved) ? { ...i, arrearsSettled: true } : i,
      ),
    }));
    return null;
  },
};
