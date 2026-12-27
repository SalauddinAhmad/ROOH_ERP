// Demo HR store kept in this browser (localStorage). Replace with the school's own API.
// Holds staff records, role permissions, leave requests, check-ins and teacher class data.
import { createBrowserStore } from "./browser-store";
import { archiveRow, type WithArchive } from "./archive";
import { SEED_EMPLOYEES, type Employee, type LeaveType, type Role } from "./staff-data";
import { daysAgo, today } from "./dates";

// ---------- Permissions ----------
export const PERMISSIONS = [
  {
    key: "class.manage",
    label: "Manage own class (attendance, homework, diary)",
    group: "Academic",
  },
  { key: "marks.enter", label: "Enter class test & term marks", group: "Academic" },
  { key: "lesson.plan", label: "Submit lesson plans", group: "Academic" },
  { key: "students.view", label: "View student information", group: "Students" },
  { key: "staff.view", label: "View staff directory & attendance", group: "HR" },
  { key: "staff.manage", label: "Add / edit staff and assign duties", group: "HR" },
  { key: "leave.approve", label: "Approve or reject leave requests", group: "HR" },
  { key: "fees.collect", label: "Collect fees & issue receipts", group: "Finance" },
  { key: "finance.entry", label: "Enter income, expense & purchase bills", group: "Finance" },
  {
    key: "finance.approve",
    label: "Approve finance entries (within approval limit)",
    group: "Finance",
  },
  {
    key: "finance.close",
    label: "Cash book, reconciliation & month-end closing",
    group: "Finance",
  },
  { key: "finance.delete", label: "Remove unposted accounts records", group: "Finance" },
  { key: "finance.reports", label: "Accounts reports & exports", group: "Finance" },
  { key: "fees.discount", label: "Recommend fee discounts", group: "Finance" },
  { key: "roles.manage", label: "Change roles & permissions", group: "System" },
  { key: "canteen.sell", label: "Canteen POS & cash shifts", group: "Canteen" },
  { key: "canteen.stock", label: "Canteen menu & stock movements", group: "Canteen" },
  { key: "canteen.wallet", label: "Canteen wallet recharge & controls", group: "Canteen" },
  { key: "canteen.refund", label: "Approve canteen refunds", group: "Canteen" },
  { key: "canteen.reports", label: "Canteen reports & reconciliation", group: "Canteen" },
  { key: "module.canteen", label: "Canteen & cafeteria", group: "Sections" },
  { key: "module.front-office", label: "Front Office & events", group: "Sections" },
  { key: "module.students", label: "Admissions & student records", group: "Sections" },
  {
    key: "module.academics",
    label: "Academics (classes, routines, Hifz, library)",
    group: "Sections",
  },
  { key: "module.exams", label: "Exams & results", group: "Sections" },
  { key: "module.fees", label: "Fees & discounts", group: "Sections" },
  { key: "module.finance", label: "Finance & accounts", group: "Sections" },
  { key: "module.operations", label: "Store, procurement & transport", group: "Sections" },
  { key: "module.hr", label: "HR & payroll", group: "Sections" },
  { key: "module.settings", label: "School settings, branches & buildings", group: "Sections" },
] as const;
export type Permission = (typeof PERMISSIONS)[number]["key"];

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super Admin",
  hr_admin: "HR / Admin",
  teacher: "Teacher",
  head_accountant: "Senior Head Accountant",
  accountant: "Accountant",
  staff: "Staff",
};

const ALL = PERMISSIONS.map((p) => p.key) as Permission[];
const DEFAULT_ROLE_PERMS: Record<Role, Permission[]> = {
  super_admin: ALL,
  hr_admin: [
    "students.view",
    "staff.view",
    "staff.manage",
    "leave.approve",
    "module.hr",
    "module.front-office",
  ],
  teacher: [
    "class.manage",
    "marks.enter",
    "lesson.plan",
    "students.view",
    "module.academics",
    "module.exams",
  ],
  head_accountant: [
    "students.view",
    "fees.collect",
    "finance.entry",
    "finance.approve",
    "finance.close",
    "finance.reports",
    "finance.delete",
    "fees.discount",
    "module.fees",
    "module.finance",
    "module.operations",
    "module.hr",
  ],
  accountant: ["students.view", "fees.collect", "finance.entry", "module.fees", "module.finance"],
  staff: [],
};

// ---------- Leave ----------
export type LeaveStatus = "Pending" | "Approved" | "Rejected";
export interface LeaveRequest {
  id: string;
  empId: string;
  type: LeaveType;
  from: string;
  to: string;
  days: number;
  reason: string;
  contact: string;
  status: LeaveStatus;
  appliedOn: string;
  decidedBy?: string | undefined;
}

// ---------- Attendance ----------
export interface CheckIn {
  date: string;
  inTime?: string | undefined;
  outTime?: string | undefined;
}

// ---------- Teacher class ----------
export interface Homework {
  id: string;
  date: string;
  subject: string;
  title: string;
}

// ---------- Branches & buildings (multi-branch, multi-building) ----------
export interface Building {
  id: string;
  name: string;
}
export interface Branch {
  id: string;
  name: string;
  address: string;
  buildings: Building[];
}

interface State extends WithArchive {
  branches: Branch[];
  employees: Employee[];
  rolePerms: Record<Role, Permission[]>;
  leaves: LeaveRequest[];
  checkins: Record<string, CheckIn[]>; // by empId, today's/real check-ins
  classAttendance: Record<string, Record<string, "P" | "A" | "L">>; // `${class}|${date}` → studentId → mark
  homework: Record<string, Homework[]>; // by class
  /** Highest amount (৳) a non-Super-Admin approver may approve; larger entries go to the Chairman. Set by the Chairman. */
  financeLimit: number;
}

const seed = (): State => ({
  branches: [
    {
      id: "BR-1",
      name: "Main Campus",
      address: "House 35, Road 05, Sector 13, Uttara, Dhaka",
      buildings: [{ id: "BL-1", name: "Main Building" }],
    },
  ],
  employees: SEED_EMPLOYEES,
  rolePerms: DEFAULT_ROLE_PERMS,
  financeLimit: 25000,
  leaves: [
    {
      id: "L1",
      empId: "EMP-001",
      type: "Annual",
      from: daysAgo(40),
      to: daysAgo(38),
      days: 3,
      reason: "Family visit to Sylhet",
      contact: "+880 1711-100001",
      status: "Approved",
      appliedOn: daysAgo(45),
      decidedBy: "Sharmin Sultana",
    },
    {
      id: "L2",
      empId: "EMP-001",
      type: "Short",
      from: daysAgo(12),
      to: daysAgo(12),
      days: 1,
      reason: "Doctor's appointment",
      contact: "+880 1711-100001",
      status: "Approved",
      appliedOn: daysAgo(13),
      decidedBy: "Sharmin Sultana",
    },
    {
      id: "L3",
      empId: "EMP-014",
      type: "Special",
      from: daysAgo(-2),
      to: daysAgo(-3),
      days: 2,
      reason: "Sister's wedding",
      contact: "+880 1711-100014",
      status: "Pending",
      appliedOn: daysAgo(1),
    },
  ],
  checkins: {},
  classAttendance: {},
  homework: {
    "Grade 4-A": [
      {
        id: "H1",
        date: daysAgo(1),
        subject: "English",
        title: "Write a paragraph: My Favourite Season",
      },
      {
        id: "H2",
        date: daysAgo(2),
        subject: "English",
        title: "Learn spellings — Unit 5 word list",
      },
    ],
  },
});

function migrate(saved: State): State {
  // Saved before the accountant role existed: move the Accounts Officer to it once, so that a role
  // changed by hand later stays.
  const hadAccountantRole = !!saved.rolePerms.accountant;
  const accountant = saved.rolePerms.accountant ?? DEFAULT_ROLE_PERMS.accountant;
  // The first demo version had a placeholder address for the main branch.
  const mainBranchAddress = seed().branches[0]!.address;
  return {
    ...saved,
    rolePerms: {
      ...DEFAULT_ROLE_PERMS,
      ...saved.rolePerms,
      accountant,
    },
    employees: saved.employees.map((e) =>
      !hadAccountantRole && e.id === "EMP-014" && e.role === "staff"
        ? { ...e, role: "accountant" }
        : e,
    ),
    branches: saved.branches.map((b) =>
      b.id === "BR-1" ? { ...b, address: mainBranchAddress } : b,
    ),
  };
}

const store = createBrowserStore<State>({ key: "rooh-hr-store-v2", seed, migrate });
export const useHR = store.use;
export const getHR = store.get;
/** Employee ID → name for lists; an ID that is not in the staff list is shown as it is. */
export function useEmployeeName(): (id: string) => string {
  const employees = useHR((s) => s.employees);
  return (id) => employees.find((e) => e.id === id)?.name ?? id;
}

// ---------- Queries ----------
const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
async function derivePassword(password: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: "PBKDF2", hash: "SHA-256", salt, iterations: 210000 },
        key,
        256,
      ),
    ),
  );
}
export async function hashStaffPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2:${hex(salt)}:${await derivePassword(password, salt)}`;
}
export async function findEmployee(id: string, password: string) {
  const employee = store
    .get()
    .employees.find((e) => e.id.toLowerCase() === id.trim().toLowerCase());
  if (!employee || employee.loginActive === false || !password) return null;
  if (employee.passwordHash) {
    const [scheme, saltHex, expected] = employee.passwordHash.split(":");
    if (scheme !== "pbkdf2" || !saltHex || !expected || !/^[a-f0-9]{32}$/.test(saltHex))
      return null;
    const salt = new Uint8Array(saltHex.match(/../g)?.map((part) => parseInt(part, 16)) ?? []);
    if ((await derivePassword(password, salt)) !== expected) return null;
  } else if (employee.password !== password) return null;
  // Re-check after asynchronous hashing: an account may have changed in the meantime.
  const current = getEmployee(employee.id);
  return current && current.loginActive !== false && current.authVersion === employee.authVersion
    ? current
    : null;
}
export function getEmployee(id: string) {
  return store.get().employees.find((e) => e.id === id) ?? null;
}
export function permsOf(e: Employee, s: Pick<State, "rolePerms"> = store.get()): Permission[] {
  return e.role === "super_admin" ? ALL : (s.rolePerms[e.role] ?? []);
}
/** Server-side permission rule: the role from the central database with the standard role permissions.
 *  Changes made on the Roles page live in one browser only and never widen access on the server. */
export function serverPermsOf(role: string): Permission[] {
  return isRole(role) ? DEFAULT_ROLE_PERMS[role] : [];
}
export const isRole = (role: string): role is Role => Object.hasOwn(ROLE_LABEL, role);
export const can = (e: Employee, p: Permission, s?: State) =>
  e.loginActive !== false && permsOf(e, s).includes(p);
/** Finance approval rule: needs finance.approve; Super Admin has no limit, others up to the Chairman-set limit. */
export function approvalCheck(e: Employee, amount: number, s: State = store.get()): string | null {
  if (e.role === "accountant" || !can(e, "finance.approve", s))
    return "You do not have approval permission";
  if (e.role !== "super_admin" && amount > s.financeLimit)
    return `Above your approval limit (৳${s.financeLimit.toLocaleString("en-IN")}) — Chairman must approve`;
  return null;
}

/** Demo policy only; the school's authenticated API must enforce this independently. */
export function deletionCheck(byId: string): string | null {
  const employee = getEmployee(byId);
  if (!employee || employee.role === "accountant" || !can(employee, "finance.delete"))
    return "You do not have permission to delete accounts records";
  return null;
}

/** The calendar year a leave belongs to: the year it starts in. */
export const leaveYear = (l: Pick<LeaveRequest, "from">) => l.from.slice(0, 4);

/** Approved leave days per type in one calendar year (this year unless told otherwise). */
export function leaveUsed(empId: string, leaves: LeaveRequest[], year = today().slice(0, 4)) {
  const used: Record<LeaveType, number> = { Annual: 0, Special: 0, Short: 0, Early: 0 };
  leaves
    .filter((l) => l.empId === empId && l.status === "Approved" && leaveYear(l) === year)
    .forEach((l) => (used[l.type] += l.days));
  return used;
}

/** Days of this type the employee can still take in the year. */
export const leaveLeft = (e: Employee, type: LeaveType, leaves: LeaveRequest[], year?: string) =>
  e.leaveQuota[type] - leaveUsed(e.id, leaves, year)[type];

export const leaveTone = (s: LeaveStatus) =>
  s === "Approved" ? "success" : s === "Rejected" ? "danger" : "brand";

/** Demo attendance history (last 20 working days) + any real check-ins. */
export function attendanceLog(e: Employee, checkins: CheckIn[] = []) {
  const [start = "08:00", end = "16:00"] = e.workingHours.split("-");
  const rows: {
    date: string;
    inTime: string;
    outTime: string;
    late: number;
    status: "Present" | "Late" | "Absent" | "Leave";
  }[] = [];
  let seedN = e.id.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const rnd = () => (seedN = (seedN * 9301 + 49297) % 233280) / 233280;
  const toMin = (t: string) => {
    const [h = 0, m = 0] = t.split(":").map(Number);
    return h * 60 + m;
  };
  const fmt = (m: number) =>
    `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  for (let i = 28; i >= 1 && rows.length < 20; i--) {
    const date = daysAgo(i);
    const weekday = new Date(date).getUTCDay();
    if (weekday === 5 || weekday === 6) continue; // Fri/Sat weekend
    const r = rnd();
    if (r < 0.04) {
      rows.push({ date, inTime: "—", outTime: "—", late: 0, status: "Absent" });
      continue;
    }
    const inM = toMin(start) - 15 + Math.floor(rnd() * (r > 0.85 ? 45 : 18));
    const outM = toMin(end) + Math.floor(rnd() * 30) - 5;
    const late = Math.max(0, inM - toMin(start));
    rows.push({
      date,
      inTime: fmt(inM),
      outTime: fmt(outM),
      late,
      status: late > 0 ? "Late" : "Present",
    });
  }
  const checkIn = checkins.find((c) => c.date === today());
  if (checkIn?.inTime) {
    const late = Math.max(0, toMin(checkIn.inTime) - toMin(start));
    rows.push({
      date: checkIn.date,
      inTime: checkIn.inTime,
      outTime: checkIn.outTime ?? "—",
      late,
      status: late > 0 ? "Late" : "Present",
    });
  }
  return rows.reverse();
}

// ---------- Mutations ----------
const nowTime = () => new Date().toTimeString().slice(0, 5);
const uid = (p: string) => p + Math.random().toString(36).slice(2, 8).toUpperCase();

const clean = (v: string, max = 80) => v.replace(/\s+/g, " ").trim().slice(0, max);

export const hr = {
  addBranch(name: string, address: string) {
    const n = clean(name);
    if (!n) return false;
    store.set((s) => ({
      ...s,
      branches: [
        ...s.branches,
        { id: uid("BR-"), name: n, address: clean(address, 160), buildings: [] },
      ],
    }));
    return true;
  },
  /** `studentCount` comes from the caller, because the student store is a separate module. */
  removeBranch(id: string, studentCount: number): string | null {
    if (store.get().branches.length <= 1) return "The school needs at least one branch";
    if (studentCount > 0)
      return `${studentCount} student(s) belong to this branch. Move them to another branch first`;
    store.set((s) => archiveRow(s, "branches", id));
    return null;
  },
  addBuilding(branchId: string, name: string) {
    const n = clean(name);
    if (!n) return false;
    store.set((s) => ({
      ...s,
      branches: s.branches.map((b) =>
        b.id === branchId ? { ...b, buildings: [...b.buildings, { id: uid("BL-"), name: n }] } : b,
      ),
    }));
    return true;
  },
  removeBuilding(branchId: string, id: string) {
    store.set((s) => ({
      ...s,
      branches: s.branches.map((b) =>
        b.id === branchId ? { ...b, buildings: b.buildings.filter((x) => x.id !== id) } : b,
      ),
    }));
  },
  checkIn(empId: string) {
    store.set((s) => ({
      ...s,
      checkins: {
        ...s.checkins,
        [empId]: [
          ...(s.checkins[empId] ?? []).filter((c) => c.date !== today()),
          { date: today(), inTime: nowTime() },
        ],
      },
    }));
  },
  checkOut(empId: string) {
    store.set((s) => ({
      ...s,
      checkins: {
        ...s.checkins,
        [empId]: (s.checkins[empId] ?? []).map((c) =>
          c.date === today() ? { ...c, outTime: nowTime() } : c,
        ),
      },
    }));
  },
  applyLeave(r: Omit<LeaveRequest, "id" | "status" | "appliedOn">) {
    store.set((s) => ({
      ...s,
      leaves: [{ ...r, id: uid("L"), status: "Pending", appliedOn: today() }, ...s.leaves],
    }));
  },
  /** Returns why the request cannot be decided, or null when it is saved. */
  decideLeave(id: string, status: "Approved" | "Rejected", byId: string): string | null {
    const { leaves, employees } = store.get();
    const leave = leaves.find((l) => l.id === id);
    if (!leave) return "Leave request not found";
    if (leave.status !== "Pending") return "This request is already decided";
    const decider = employees.find((e) => e.id === byId);
    if (!decider || !can(decider, "leave.approve"))
      return "You do not have permission to decide leave requests";
    if (leave.empId === byId) return "You cannot decide your own leave request";
    const applicant = employees.find((e) => e.id === leave.empId);
    if (status === "Approved") {
      if (!applicant) return "The applicant is not in the staff list";
      const left = leaveLeft(applicant, leave.type, leaves, leaveYear(leave));
      if (leave.days > left)
        return `Only ${left} ${leave.type.toLowerCase()} leave day(s) left in ${leaveYear(leave)}`;
    }
    store.set((s) => ({
      ...s,
      leaves: s.leaves.map((l) => (l.id === id ? { ...l, status, decidedBy: decider.name } : l)),
    }));
    return null;
  },
  cancelLeave(id: string) {
    store.set((s) => ({
      ...s,
      leaves: s.leaves.filter((l) => !(l.id === id && l.status === "Pending")),
    }));
  },
  upsertEmployee(e: Employee) {
    store.set((s) => ({
      ...s,
      employees: s.employees.some((x) => x.id === e.id)
        ? s.employees.map((x) => (x.id === e.id ? e : x))
        : [...s.employees, e],
    }));
  },
  /** After a central-server login: add a member of staff this browser does not know yet, and let the server's name and role win.
   *  An unknown role gets the lowest access. A login turned off in this browser stays off. */
  syncServerStaff(srv: { employeeId: string; name: string; role: string }) {
    const role: Role = isRole(srv.role) ? srv.role : "staff";
    store.reload();
    const known = getEmployee(srv.employeeId);
    if (known) {
      if (known.role !== role || known.name !== srv.name)
        hr.upsertEmployee({ ...known, role, name: srv.name });
      return;
    }
    hr.upsertEmployee({
      id: srv.employeeId,
      name: srv.name,
      role,
      designation: ROLE_LABEL[role],
      password: "",
      loginActive: true,
      employeeType: role === "teacher" ? "Academic" : "Admin",
      phone: "",
      email: "",
      workingHours: "08:00-16:00",
      leaveQuota: { Annual: 14, Special: 5, Short: 6, Early: 6 },
      department: "",
      reportsTo: "",
      joined: "",
      jobSummary: "",
      responsibilities: [],
      checklist: [],
      kpis: [],
      history: [],
    });
  },
  setFinanceLimit(n: number) {
    if (!Number.isFinite(n) || n < 0) return;
    store.set((s) => ({ ...s, financeLimit: Math.round(n) }));
  },
  setRolePerm(role: Role, p: Permission, on: boolean) {
    if (role === "super_admin") return;
    store.set((s) => ({
      ...s,
      rolePerms: {
        ...s.rolePerms,
        [role]: on
          ? [...new Set([...s.rolePerms[role], p])]
          : s.rolePerms[role].filter((x) => x !== p),
      },
    }));
  },
  markClass(cls: string, date: string, studentId: string, mark: "P" | "A" | "L") {
    const k = `${cls}|${date}`;
    store.set((s) => ({
      ...s,
      classAttendance: {
        ...s.classAttendance,
        [k]: { ...s.classAttendance[k], [studentId]: mark },
      },
    }));
  },
  addHomework(cls: string, hw: Omit<Homework, "id">) {
    store.set((s) => ({
      ...s,
      homework: { ...s.homework, [cls]: [{ ...hw, id: uid("H") }, ...(s.homework[cls] ?? [])] },
    }));
  },
  nextEmployeeId() {
    const n =
      Math.max(...store.get().employees.map((e) => Number(e.id.replace(/\D/g, "")) || 0)) + 1;
    return `EMP-${String(n).padStart(3, "0")}`;
  },
};

export const CLASS_ROSTER: Record<string, { id: string; name: string; roll: number }[]> = {
  "Grade 4-A": [
    "Ayaan Rahman",
    "Zara Chowdhury",
    "Ibrahim Khan",
    "Nafisa Islam",
    "Rayan Ahmed",
    "Aisha Siddiqua",
    "Yusuf Hasan",
    "Tasnim Akter",
    "Arham Hossain",
    "Mehreen Kabir",
    "Omar Faruk",
    "Labiba Noor",
  ].map((name, i) => ({ id: `RIS-4A-${String(i + 1).padStart(2, "0")}`, name, roll: i + 1 })),
};

/** Test helper: reset browser demo records. */
export const __resetHR = store.reset;
