// HR & Payroll extras from the old ERP (HRIS lists, attendance edits, resignation, letters, payroll).
// Demo store in localStorage, keyed by Employee ID. The school's server must apply the same
// salary, deduction and tax maths in `payslipOf()` before money is paid.
import { createBrowserStore } from "./browser-store";
import { archiveRow, type WithArchive } from "./archive";
import { can, attendanceLog, getHR, type LeaveRequest } from "./hr-store";
import type { Employee } from "./staff-data";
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
export interface AitSettings {
  exemptPct: number;
  maleThreshold: number;
  femaleThreshold: number;
  ratePct: number;
}
export interface Increment {
  id: string;
  empId: string;
  previous: number;
  increment: number;
  next: number;
  month: string;
  status: Approval;
  /** Employee IDs of who made and who decided it. Records from before Dec 2026 have no maker. */
  createdBy?: string;
  decidedBy?: string;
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

const BASE_GROSS: Record<string, number> = {
  Academic: 32000,
  Admin: 38000,
  "Support Staff": 16000,
};
export const defaultProfile = (e: Employee): PayProfile => ({
  gross:
    e.role === "super_admin"
      ? 120000
      : e.role === "hr_admin"
        ? 65000
        : (BASE_GROSS[e.employeeType] ?? 25000),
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

/** The one salary rule: per-day = gross ÷ 30; unauthorised absence and every `lateRule` lates cost a day. */
export function payslipOf(e: Employee, month: string, s: State = store.get()): PayRow {
  const p = profileOf(e, s);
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
  const perDay = Math.round(p.gross / 30);
  const lateDays = s.lateRule > 0 ? Math.floor(late / s.lateRule) : 0;
  const adj = s.adjustments[pKey(e.id, month)];
  const overtime = Math.round((s.overtime[pKey(e.id, month)] ?? 0) * s.otRate);
  const festival = s.festival[pKey(e.id, month)] ?? 0;
  const basic = Math.round((p.gross * p.basicPct) / 100);
  const totalEarning = p.gross + p.allowance + overtime + festival + (adj?.add ?? 0);
  const absentDeduction = unauthorised * perDay,
    lateDeduction = lateDays * perDay;
  const halfDayDeduction = Math.round((halfDay * perDay) / 2);
  // Joined during this month: days before the joining date are not paid.
  const preJoinDays = e.joined.startsWith(month)
    ? Math.max(0, Number(e.joined.slice(8, 10)) - 1)
    : 0;
  const joinDeduction = preJoinDays * perDay;
  const ait = aitOf(p.gross, p.gender, s);
  const otherDeduction = p.otherDeduction + (adj?.deduct ?? 0);
  const totalDeduction =
    absentDeduction +
    lateDeduction +
    halfDayDeduction +
    joinDeduction +
    p.lunch +
    otherDeduction +
    p.loan +
    ait;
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
    gross: p.gross,
    perDay,
    allowance: p.allowance,
    overtime,
    festival,
    adjustmentAdd: adj?.add ?? 0,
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
    net: Math.max(0, totalEarning - totalDeduction),
    payType: p.payType,
    remarks: adj?.note ?? "",
  };
}

// ---------- Actions ----------
const mayManageSalary = (byId: string) => {
  const by = getHR().employees.find((x) => x.id === byId);
  return Boolean(by && can(by, "module.hr"));
};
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
  saveProfile(empId: string, p: PayProfile) {
    store.set((s) => ({ ...s, profiles: { ...s.profiles, [empId]: p } }));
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
  addIncrement(empId: string, previous: number, increment: number, month: string, byId: string) {
    if (!mayManageSalary(byId)) return "You do not have permission to change salaries";
    if (!Number.isFinite(increment) || increment === 0 || previous + increment <= 0)
      return "Enter a valid increment amount";
    if (store.get().increments.some((i) => i.empId === empId && i.status === "Pending"))
      return "An increment is already waiting for approval";
    store.set((s) => ({
      ...s,
      increments: [
        {
          id: uid("IC-"),
          empId,
          previous,
          increment,
          next: previous + increment,
          month,
          status: "Pending",
          createdBy: byId,
        },
        ...s.increments,
      ],
    }));
    return null;
  },
  /** Approving applies the new gross to the pay profile. The maker and the employee cannot decide. */
  decideIncrement(id: string, status: "Approved" | "Rejected", byId: string): string | null {
    const inc = store.get().increments.find((i) => i.id === id);
    if (!inc || inc.status !== "Pending") return "This increment is already decided";
    if (!mayManageSalary(byId)) return "You do not have permission to decide increments";
    if (inc.empId === byId) return "You cannot decide your own increment";
    if (inc.createdBy === byId) return "Another person must decide the increment you created";
    const e = getHR().employees.find((x) => x.id === inc.empId);
    if (status === "Approved" && !e) return "The employee is not in the staff list";
    store.set((s) => ({
      ...s,
      profiles:
        status === "Approved" && e
          ? { ...s.profiles, [e.id]: { ...profileOf(e, s), gross: inc.next } }
          : s.profiles,
      increments: s.increments.map((i) => (i.id === id ? { ...i, status, decidedBy: byId } : i)),
    }));
    return null;
  },
  saveRun(run: PayRun) {
    if (store.get().runs[run.month]?.submitted) return "This month's salary is already submitted";
    store.set((s) => ({ ...s, runs: { ...s.runs, [run.month]: run } }));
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
