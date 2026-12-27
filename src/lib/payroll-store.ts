// HR & Payroll extras from the old ERP (HRIS lists, attendance edits, resignation, letters, payroll).
// Demo store in localStorage, keyed by Employee ID. The school's server must apply the same
// salary, deduction and tax maths in `payslipOf()` before money is paid.
import { createBrowserStore } from "./browser-store";
import { archiveRow, type WithArchive } from "./archive";
import { can, attendanceLog, getEmployee, getHR, type LeaveRequest } from "./hr-store";
import { monthLabel } from "./fee-store";
import type { Employee } from "./staff-data";
import { roundTaka } from "./amount";
import { today } from "./dates";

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
/** A first salary (previous 0), a raise, a cut (negative) or an old salary approved as it is (0). */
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
}
export interface Adjustment {
  add: number;
  deduct: number;
  note: string;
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
  lunch: number;
  otherDeduction: number;
  loan: number;
  ait: number;
  totalDeduction: number;
  net: number;
  payType: string;
  remarks: string;
}
export interface PayRun {
  month: string;
  generatedOn: string;
  submitted: boolean;
  submittedBy?: string;
  rows: PayRow[];
}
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

interface State extends WithArchive {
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

const uid = (p: string) => p + Math.random().toString(36).slice(2, 8).toUpperCase();
export const pKey = (empId: string, month: string) => `${empId}|${month}`;

/** Salaries of the four demo people. Everybody else has none (0) until a first salary is approved. */
const DEMO_GROSS: Record<string, number> = {
  "EMP-000": 120000,
  "EMP-001": 32000,
  "EMP-002": 65000,
  "EMP-014": 38000,
};
export const defaultProfile = (e: Employee): PayProfile => ({
  gross: DEMO_GROSS[e.id] ?? 0,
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

const seed = (): State => ({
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

const store = createBrowserStore<State>({ key: "rooh-payroll-store-v1", seed });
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
  return (
    saved === DEMO_GROSS[e.id] ||
    s.increments.some(
      (i) =>
        i.empId === e.id && i.status === "Approved" && (Boolean(i.decidedOn) || i.next === saved),
    )
  );
}
/** Who already worked here in a month but has no approved salary, so HR can send it for approval. */
export const withoutApprovedSalary = (month: string, s: State = store.get()) =>
  getHR().employees.filter((e) => e.joined.slice(0, 7) <= month && !hasApprovedSalary(e, s));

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
  const base = attendanceLog(e, getHR().checkins[e.id] ?? []);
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

/** School working days (Sun–Thu) in a YYYY-MM month. */
export function workingDays(month: string) {
  const [y = 0, m = 1] = month.split("-").map(Number);
  const days = new Date(y, m, 0).getDate();
  let n = 0;
  for (let d = 1; d <= days; d++) {
    const w = new Date(y, m - 1, d).getDay();
    if (w !== 5 && w !== 6) n++;
  }
  return n;
}
const leaveDaysIn = (leaves: LeaveRequest[], empId: string, month: string, type?: string) =>
  leaves
    .filter(
      (l) =>
        l.empId === empId &&
        l.status === "Approved" &&
        (!type || l.type === type) &&
        (l.from.startsWith(month) || l.to.startsWith(month)),
    )
    .reduce((a, l) => a + l.days, 0);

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
  };
}
/** The part of a month's salary that was earned on the days that count. */
function earnedOf(gross: number, days: UnpaidDays) {
  const d = dayDeductions(gross, days);
  const unpaid = d.absentDeduction + d.lateDeduction + d.halfDayDeduction + d.joinDeduction;
  return Math.max(0, gross - unpaid);
}
const sumOf = (list: Arrears[], key: "pay" | "tax") =>
  roundTaka(list.reduce((total, a) => total + a[key], 0));
/** Loan, lunch and other deductions that a month's pay was too small for. Its net stopped at 0. */
function deductionsNotTaken(r: PayRow) {
  const unpaidDays =
    r.absentDeduction + r.lateDeduction + (r.halfDayDeduction ?? 0) + (r.joinDeduction ?? 0);
  const earned = Math.max(0, r.gross - unpaidDays) + r.totalEarning - r.gross;
  return Math.max(0, r.totalDeduction - unpaidDays - earned);
}

/**
 * What a salary change still owes for months that are already submitted: the salary these months should
 * have had, minus what was paid and the deductions it was too small for. Paid salary is never taken back.
 */
export function arrearsOf(change: Increment, s: State = store.get()): Arrears[] {
  const e = getEmployee(change.empId);
  if (!e) return [];
  const { gender } = profileOf(e, s);
  const granted = approvedChanges(e.id, s).flatMap((i) => i.arrears ?? []);
  return Object.values(s.runs)
    .filter((run) => run.submitted && run.month >= change.month)
    .sort((a, b) => a.month.localeCompare(b.month))
    .flatMap(({ month, rows }) => {
      const paid = rows.find((r) => r.empId === e.id);
      // Whoever was not on that month's sheet was paid nothing for it.
      const paidGross = paid?.gross ?? 0;
      const row = paid ?? payslipOf(e, month, s);
      const days = {
        unauthorised: row.unauthorised,
        lateDays: Math.max(0, row.workingDays - row.unauthorised - row.payableDays),
        halfDay: row.halfDay ?? 0,
        preJoinDays: row.preJoinDays ?? 0,
      };
      const before = granted.filter((a) => a.month === month);
      const owed = earnedOf(change.next, days) - (paid ? deductionsNotTaken(paid) : 0);
      const pay = roundTaka(owed - earnedOf(paidGross, days) - sumOf(before, "pay"));
      if (pay <= 0) return [];
      // What an earlier change added to this month is taxed already, so only the new step counts.
      const taxedGross = before.length ? change.previous : paidGross;
      const tax = aitOf(change.next, gender, s) - aitOf(taxedGross, gender, s);
      return [{ month, pay, tax: Math.min(pay, Math.max(0, tax)) }];
    });
}
/** Changes whose arrears belong in this month's salary: the first one submitted after the months owed. */
const arrearsDueIn = (empId: string, month: string, s: State) =>
  s.increments.filter((i) => {
    const last = i.arrears?.at(-1);
    if (i.empId !== empId || !last) return false;
    if (i.arrearsPaidIn) return i.arrearsPaidIn === month;
    return last.month < month && !s.runs[month]?.submitted;
  });

/** The one salary rule: per-day = gross ÷ 30; unauthorised absence and every `lateRule` lates cost a day. */
export function payslipOf(e: Employee, month: string, s: State = store.get()): PayRow {
  const p = profileOf(e, s);
  const gross = grossOf(e, month, s);
  const hrs = getHR();
  const rows = empAttendance(e, s).filter((r) => r.date.startsWith(month));
  const absentDays = rows.filter((r) => r.status === "Absent").length;
  const late = rows.filter((r) => r.status === "Late").length;
  // Half day: attended but worked less than half of the scheduled office hours.
  const [st = "08:00", en = "16:00"] = e.workingHours.split("-");
  const mins = (t: string) => {
    const [h = 0, m = 0] = t.split(":").map(Number);
    return h * 60 + m;
  };
  const shift = Math.max(60, mins(en) - mins(st));
  const halfDay = rows.filter(
    (r) => (r.status === "Present" || r.status === "Late") && r.worked > 0 && r.worked < shift / 2,
  ).length;
  const specialLeave = leaveDaysIn(hrs.leaves, e.id, month, "Special");
  const shortLeave =
    leaveDaysIn(hrs.leaves, e.id, month, "Short") + leaveDaysIn(hrs.leaves, e.id, month, "Early");
  const allLeave = leaveDaysIn(hrs.leaves, e.id, month);
  const unauthorised = Math.max(0, absentDays - allLeave);
  const wd = workingDays(month);
  const lateDays = s.lateRule > 0 ? Math.floor(late / s.lateRule) : 0;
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
  // Joined during this month: days before the joining date are not paid.
  const preJoinDays = e.joined.startsWith(month)
    ? Math.max(0, Number(e.joined.slice(8, 10)) - 1)
    : 0;
  const { perDay, absentDeduction, lateDeduction, halfDayDeduction, joinDeduction } = dayDeductions(
    gross,
    { unauthorised, lateDays, halfDay, preJoinDays },
  );
  const ait = aitOf(gross, p.gender, s);
  const otherDeduction = p.otherDeduction + (adj?.deduct ?? 0);
  const totalDeduction = roundTaka(
    absentDeduction +
      lateDeduction +
      halfDayDeduction +
      joinDeduction +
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
    absent: absentDays,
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
    lunch: p.lunch,
    otherDeduction,
    loan: p.loan,
    ait,
    totalDeduction,
    net: Math.max(0, roundTaka(totalEarning - totalDeduction)),
    payType: p.payType,
    remarks: adj?.note ?? "",
  };
}
/** The salary sheet of a month: as it was submitted, or calculated live until then. */
export function salarySheet(month: string, s: State = store.get()): PayRow[] {
  const run = s.runs[month];
  return run?.submitted ? run.rows : getHR().employees.map((e) => payslipOf(e, month, s));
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
  const by = getEmployee(byId);
  return Boolean(by && can(by, "module.hr"));
};
/** Why a salary change is not possible, or null. Checked when it is written and again when it is approved. */
function salaryChangeProblem(empId: string, increment: number, month: string, s: State) {
  const e = getEmployee(empId);
  if (!e) return "The employee is not in the staff list";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return "Choose the month the new salary starts from";
  if (month < e.joined.slice(0, 7)) return "The new salary cannot start before the joining month";
  const latest = approvedChanges(empId, s)[0];
  if (latest && month < latest.month)
    return `The salary already changes in ${monthLabel(latest.month)}. Choose that month or a later one`;
  // An amount of 0 only makes sense to have an old salary approved as it is.
  const changesNothing = increment === 0 && hasApprovedSalary(e, s);
  if (!Number.isFinite(increment) || changesNothing || grossOf(e, month, s) + increment <= 0)
    return "Enter a valid amount";
  const submitted = Object.values(s.runs).filter((run) => run.submitted && run.month >= month);
  const lastPaid = submitted
    .map((run) => run.month)
    .sort()
    .at(-1);
  if (increment < 0 && lastPaid)
    return `The salary of ${monthLabel(lastPaid)} is already submitted. A lower salary can only start after it`;
  return null;
}
const has = (list: string[], v: string) => list.some((x) => x.toLowerCase() === v.toLowerCase());
export const payroll = {
  addListItem(kind: "titles" | "designations", v: string) {
    if (has(store.get()[kind], v)) return "Already in the list";
    store.set((s) => ({ ...s, [kind]: [...s[kind], v] }));
    return null;
  },
  removeListItem(kind: "titles" | "designations", v: string) {
    store.set((s) => ({ ...s, [kind]: s[kind].filter((x) => x !== v) }));
  },
  addDepartment(d: Department) {
    if (
      has(
        store.get().departments.map((x) => x.name),
        d.name,
      )
    )
      return "This department already exists";
    store.set((s) => ({ ...s, departments: [...s.departments, d] }));
    return null;
  },
  removeDepartment(name: string) {
    store.set((s) => ({ ...s, departments: s.departments.filter((x) => x.name !== name) }));
  },
  /** Saves pay details. The salary stays as it is: it needs `addIncrement` and a second person. */
  saveProfile(empId: string, edit: ProfileEdit, byId: string): string | null {
    if (!mayManageSalary(byId)) return "You do not have permission to change pay details";
    const e = getEmployee(empId);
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
  saveAit(a: AitSettings, otRate: number, lateRule: number) {
    store.set((s) => ({ ...s, ait: a, otRate, lateRule }));
  },
  setManual(empId: string, date: string, m: ManualAttendance) {
    if (m.outTime && toMin(m.outTime) <= toMin(m.inTime)) return "Out time must be after in time";
    store.set((s) => ({
      ...s,
      manual: { ...s.manual, [empId]: { ...s.manual[empId], [date]: m } },
    }));
    return null;
  },
  setOvertime(empId: string, month: string, hours: number) {
    store.set((s) => ({ ...s, overtime: { ...s.overtime, [pKey(empId, month)]: hours } }));
  },
  setFestival(empId: string, month: string, amount: number) {
    store.set((s) => ({ ...s, festival: { ...s.festival, [pKey(empId, month)]: amount } }));
  },
  setAdjustment(empId: string, month: string, a: Adjustment) {
    store.set((s) => ({ ...s, adjustments: { ...s.adjustments, [pKey(empId, month)]: a } }));
  },
  /** Writes a first salary, a raise or a cut. Nothing changes until a second person approves it. */
  addIncrement(empId: string, increment: number, month: string, byId: string): string | null {
    if (!mayManageSalary(byId)) return "You do not have permission to change salaries";
    const saved = store.get();
    const problem = salaryChangeProblem(empId, increment, month, saved);
    if (problem) return problem;
    if (saved.increments.some((i) => i.empId === empId && i.status === "Pending"))
      return "A salary change is already waiting for approval";
    const previous = grossOf(getEmployee(empId)!, month, saved);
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
    if (change.empId === byId) return "You cannot decide your own salary";
    if (change.createdBy === byId) return "Another person must decide the salary change you wrote";
    const decision: Partial<Increment> = { status, decidedBy: byId, decidedOn: today() };
    if (status === "Approved") {
      // The staff list, the salary or the submitted months may have changed since it was written.
      const problem = salaryChangeProblem(change.empId, change.increment, change.month, saved);
      if (problem) return problem;
      if (
        !change.createdBy ||
        grossOf(getEmployee(change.empId)!, change.month, saved) !== change.previous
      )
        return "This salary change is out of date. Reject it and write it again";
      decision.arrears = arrearsOf(change, saved);
    }
    store.set((s) => ({
      ...s,
      increments: s.increments.map((i) => (i.id === id ? { ...i, ...decision } : i)),
    }));
    return null;
  },
  /** Locks the month's salary sheet as final. The arrears on it count as paid from now on. */
  submitRun(month: string, byId: string): string | null {
    if (!mayManageSalary(byId)) return "You do not have permission to submit salaries";
    const saved = store.get();
    if (saved.runs[month]?.submitted) return "This month's salary is already submitted";
    const rows = salarySheet(month, saved);
    const paid = new Set(
      rows.flatMap((r) => arrearsDueIn(r.empId, month, saved)).map((change) => change.id),
    );
    const run: PayRun = { month, generatedOn: today(), submitted: true, submittedBy: byId, rows };
    store.set((s) => ({
      ...s,
      runs: { ...s.runs, [month]: run },
      increments: s.increments.map((i) => (paid.has(i.id) ? { ...i, arrearsPaidIn: month } : i)),
    }));
    return null;
  },
  requestResign(r: Omit<Resign, "id" | "status" | "clearance" | "createdOn">) {
    if (store.get().resigns.some((x) => x.empId === r.empId && x.status !== "Rejected"))
      return "A resignation for this employee already exists";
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
    if (!r || r.status !== "Pending") return "Already decided";
    if (r.empId === byId) return "You cannot decide your own resignation";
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
  settle(id: string, payable: number, deduction: number, note: string) {
    const r = store.get().resigns.find((x) => x.id === id);
    if (!r || r.status !== "Approved") return "The resignation must be approved first";
    if (r.settlement) return "The final settlement is already saved";
    if (CLEARANCE_DEPTS.some((d) => !r.clearance[d]))
      return "All departments must give clearance first";
    store.set((s) => ({
      ...s,
      resigns: s.resigns.map((x) =>
        x.id === id ? { ...x, settlement: { payable, deduction, note, settledOn: today() } } : x,
      ),
    }));
    return null;
  },
  addLetter(l: Omit<Letter, "id">) {
    store.set((s) => ({ ...s, letters: [{ ...l, id: uid("LT-") }, ...s.letters] }));
  },
  removeLetter(id: string) {
    store.set((s) => archiveRow(s, "letters", id));
  },
  addInterview(i: Omit<ExitInterview, "id">) {
    store.set((s) => ({ ...s, interviews: [{ ...i, id: uid("EI-") }, ...s.interviews] }));
  },
};
