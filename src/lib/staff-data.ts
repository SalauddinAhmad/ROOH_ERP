// Demo staff data. Replace with the school's own API later (same rule as portal-data.ts).

export interface ChecklistItem {
  id: string;
  title: string;
  /** How the employee proves the task: tick only, a short note, or an uploaded file. */
  proof: "check" | "note" | "file";
}
export interface Kpi {
  id: string;
  name: string;
  target: string;
  weight: number; // % of total score
  score: number; // 0–100 this month
}
export type Role =
  "super_admin" | "hr_admin" | "teacher" | "head_accountant" | "accountant" | "staff";
export type LeaveType = "Annual" | "Special" | "Short" | "Early";
export interface Employee {
  id: string;
  role: Role;
  employeeType: "Academic" | "Admin" | "Support Staff";
  phone: string;
  email: string;
  /** Office hours, e.g. "08:00-16:00" — used to calculate late arrival. */
  workingHours: string;
  leaveQuota: Record<LeaveType, number>;
  assignedClass?: string | undefined;
  password: string;
  /** Demo credential only; production uses the school's authenticated API. */
  passwordHash?: string | undefined;
  loginActive?: boolean;
  authVersion?: number;
  name: string;
  designation: string;
  department: string;
  reportsTo: string;
  joined: string;
  jobSummary: string;
  responsibilities: string[];
  checklist: ChecklistItem[];
  kpis: Kpi[];
  /** Daily checklist completion % for the last days (oldest first). */
  history: number[];
  /** Full HR file from the old ERP Employee Add form. */
  profile?: StaffProfile | undefined;
}

export interface WorkExperience {
  org: string;
  position: string;
  from: string;
  to: string;
}
export interface StaffProfile {
  title: string;
  fileNo: string;
  campus: string;
  subject: string;
  stage: "Trainee" | "Probation" | "Permanent" | "Contract";
  traineeFrom: string;
  traineeTo: string;
  probationFrom: string;
  probationTo: string;
  permanentOn: string;
  photo: string;
  gender: string;
  dob: string;
  bloodGroup: string;
  religion: string;
  nationality: string;
  marital: string;
  nid: string;
  birthCert: string;
  qualification: string;
  presentAddress: string;
  permanentAddress: string;
  guardianName: string;
  guardianRelation: string;
  guardianNid: string;
  guardianPhone: string;
  experience: WorkExperience[];
  achievements: string;
}
export const blankProfile = (): StaffProfile => ({
  title: "",
  fileNo: "",
  campus: "Campus-1",
  subject: "",
  stage: "Probation",
  traineeFrom: "",
  traineeTo: "",
  probationFrom: "",
  probationTo: "",
  permanentOn: "",
  photo: "",
  gender: "",
  dob: "",
  bloodGroup: "",
  religion: "",
  nationality: "Bangladeshi",
  marital: "",
  nid: "",
  birthCert: "",
  qualification: "",
  presentAddress: "",
  permanentAddress: "",
  guardianName: "",
  guardianRelation: "",
  guardianNid: "",
  guardianPhone: "",
  experience: [],
  achievements: "",
});

export const SEED_EMPLOYEES: Employee[] = [
  {
    id: "EMP-000",
    role: "super_admin",
    employeeType: "Admin",
    phone: "+880 1711-100000",
    email: "md@roohschool.edu.bd",
    workingHours: "09:00-17:00",
    leaveQuota: { Annual: 14, Special: 5, Short: 6, Early: 6 },
    password: "123456",
    name: "Munaem Billah",
    designation: "Managing Director",
    department: "School Administration",
    reportsTo: "Board of Directors",
    joined: "2020-01-01",
    jobSummary:
      "Owns the school's direction and has full control over every module, setting and permission.",
    responsibilities: [
      "Approve school policies and budgets",
      "Grant and revoke access for HR/Admin and staff",
      "Review overall academic and financial performance",
    ],
    checklist: [
      { id: "s1", title: "Review today's pending approvals", proof: "check" },
      { id: "s2", title: "Note key decisions of the day", proof: "note" },
    ],
    kpis: [
      { id: "k1", name: "Enrollment growth", target: "+10% yearly", weight: 50, score: 85 },
      { id: "k2", name: "Fee collection rate", target: "≥ 95%", weight: 50, score: 90 },
    ],
    history: [100, 100, 100, 50, 100, 100, 100, 100, 50, 100],
  },
  {
    id: "EMP-002",
    role: "hr_admin",
    employeeType: "Admin",
    phone: "+880 1711-100002",
    email: "hr@roohschool.edu.bd",
    workingHours: "09:00-17:00",
    leaveQuota: { Annual: 14, Special: 5, Short: 6, Early: 6 },
    password: "123456",
    name: "Sharmin Sultana",
    designation: "HR & Admin Manager",
    department: "Human Resources & Administration",
    reportsTo: "Managing Director",
    joined: "2021-03-10",
    jobSummary:
      "Manages staff records, onboarding, duties, attendance and leave across the school.",
    responsibilities: [
      "Add new staff and keep records up to date",
      "Assign duties and daily checklists",
      "Approve or reject leave requests",
      "Monitor attendance and late arrivals",
      "Prepare monthly HR reports",
    ],
    checklist: [
      { id: "h1", title: "Check today's staff attendance & late list", proof: "check" },
      { id: "h2", title: "Process pending leave requests", proof: "check" },
      { id: "h3", title: "Upload signed HR documents", proof: "file" },
    ],
    kpis: [
      {
        id: "k1",
        name: "Leave requests handled within 24h",
        target: "100%",
        weight: 40,
        score: 95,
      },
      { id: "k2", name: "Staff records complete", target: "100%", weight: 30, score: 88 },
      { id: "k3", name: "Daily checklist completion", target: "≥ 95%", weight: 30, score: 92 },
    ],
    history: [100, 100, 67, 100, 100, 100, 100, 67, 100, 100],
  },
  {
    id: "EMP-001",
    role: "teacher",
    employeeType: "Academic",
    phone: "+880 1711-100001",
    email: "farzana@roohschool.edu.bd",
    workingHours: "08:00-16:00",
    leaveQuota: { Annual: 14, Special: 5, Short: 6, Early: 6 },
    assignedClass: "Grade 4-A",
    password: "123456",
    name: "Farzana Akter",
    designation: "Class Teacher — Grade 4",
    department: "Academic Department",
    reportsTo: "Academic Coordinator",
    joined: "2023-01-08",
    jobSummary:
      "Leads Grade 4 Section A: plans and delivers English lessons, tracks every student's progress and keeps guardians informed.",
    responsibilities: [
      "Prepare weekly lesson plans and submit them before Sunday",
      "Take attendance in the first period every day",
      "Give and check homework, class work and class tests",
      "Enter marks and comments on time for monthly and term reports",
      "Update the diary for guardians every school day",
      "Report incidents and student concerns to the coordinator",
    ],
    checklist: [
      { id: "c1", title: "Take student attendance (1st period)", proof: "check" },
      { id: "c2", title: "Teach planned lesson — note topic covered", proof: "note" },
      { id: "c3", title: "Check & record yesterday's homework", proof: "check" },
      { id: "c4", title: "Update the guardian diary", proof: "note" },
      { id: "c5", title: "Upload class work photo / worksheet", proof: "file" },
    ],
    kpis: [
      {
        id: "k1",
        name: "Lesson plans submitted on time",
        target: "100% weekly",
        weight: 25,
        score: 92,
      },
      { id: "k2", name: "Daily checklist completion", target: "≥ 95%", weight: 25, score: 88 },
      { id: "k3", name: "Marks entered before deadline", target: "100%", weight: 20, score: 100 },
      {
        id: "k4",
        name: "Class average improvement",
        target: "+3% per term",
        weight: 20,
        score: 75,
      },
      { id: "k5", name: "Guardian feedback", target: "≥ 4 / 5", weight: 10, score: 90 },
    ],
    history: [100, 80, 100, 100, 60, 100, 80, 100, 100, 100],
  },
  {
    id: "EMP-014",
    role: "accountant",
    employeeType: "Admin",
    phone: "+880 1711-100014",
    email: "rafiqul@roohschool.edu.bd",
    workingHours: "09:00-17:00",
    leaveQuota: { Annual: 14, Special: 5, Short: 6, Early: 6 },
    password: "123456",
    name: "Rafiqul Islam",
    designation: "Accounts Officer",
    department: "Finance & Parent Relations",
    reportsTo: "Head of Finance",
    joined: "2022-06-15",
    jobSummary:
      "Collects and records fees, manages daily expenses and petty cash, and prepares finance reports.",
    responsibilities: [
      "Collect fees and issue receipts the same day",
      "Record all income and expenses in the system",
      "Reconcile cash and bank balance at day end",
      "Follow up with guardians on overdue fees",
      "Prepare the monthly fee due and collection report",
    ],
    checklist: [
      { id: "a1", title: "Open cash register & verify opening balance", proof: "check" },
      { id: "a2", title: "Record all fees collected today", proof: "check" },
      { id: "a3", title: "Call guardians with overdue fees — note outcome", proof: "note" },
      { id: "a4", title: "Upload day-end cash reconciliation sheet", proof: "file" },
    ],
    kpis: [
      { id: "k1", name: "Fee collection rate", target: "≥ 95% by the 15th", weight: 35, score: 89 },
      { id: "k2", name: "Daily checklist completion", target: "≥ 95%", weight: 25, score: 96 },
      { id: "k3", name: "Reconciliation accuracy", target: "0 mismatches", weight: 25, score: 100 },
      { id: "k4", name: "Reports delivered on time", target: "100%", weight: 15, score: 80 },
    ],
    history: [100, 100, 75, 100, 100, 100, 75, 100, 100, 100],
  },
];

export interface SchoolDocument {
  id: string;
  title: string;
  category: "Academic" | "HR & Leave" | "Finance" | "Admin";
  format: "DOCX" | "PDF" | "XLSX";
  /** Google Drive file ID — the admin pastes this when adding a document. */
  driveFileId: string;
}

// Placeholder Drive IDs. Replace with the school's real shared files.
export const DOCUMENTS: SchoolDocument[] = [
  {
    id: "d1",
    title: "Lesson Plan Template",
    category: "Academic",
    format: "DOCX",
    driveFileId: "REPLACE_WITH_DRIVE_ID",
  },
  {
    id: "d2",
    title: "Weekly Lesson Schedule",
    category: "Academic",
    format: "XLSX",
    driveFileId: "REPLACE_WITH_DRIVE_ID",
  },
  {
    id: "d3",
    title: "Class Test Question Format",
    category: "Academic",
    format: "DOCX",
    driveFileId: "REPLACE_WITH_DRIVE_ID",
  },
  {
    id: "d4",
    title: "Leave Application Form",
    category: "HR & Leave",
    format: "PDF",
    driveFileId: "REPLACE_WITH_DRIVE_ID",
  },
  {
    id: "d5",
    title: "Early / Short Leave Form",
    category: "HR & Leave",
    format: "PDF",
    driveFileId: "REPLACE_WITH_DRIVE_ID",
  },
  {
    id: "d6",
    title: "Resignation Letter Format",
    category: "HR & Leave",
    format: "DOCX",
    driveFileId: "REPLACE_WITH_DRIVE_ID",
  },
  {
    id: "d7",
    title: "Expense Requisition Form",
    category: "Finance",
    format: "PDF",
    driveFileId: "REPLACE_WITH_DRIVE_ID",
  },
  {
    id: "d8",
    title: "Petty Cash Voucher",
    category: "Finance",
    format: "PDF",
    driveFileId: "REPLACE_WITH_DRIVE_ID",
  },
  {
    id: "d9",
    title: "Incident Report Form",
    category: "Admin",
    format: "DOCX",
    driveFileId: "REPLACE_WITH_DRIVE_ID",
  },
  {
    id: "d10",
    title: "Staff Handbook",
    category: "Admin",
    format: "PDF",
    driveFileId: "REPLACE_WITH_DRIVE_ID",
  },
];

/** Direct-download link for a Google Drive file. */
export const driveDownloadUrl = (id: string) =>
  `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;

/** Weighted KPI score out of 100. */
export const kpiTotal = (e: Employee) =>
  Math.round(e.kpis.reduce((a, k) => a + (k.score * k.weight) / 100, 0));
export const kpiRating = (n: number) =>
  n >= 90
    ? "Outstanding"
    : n >= 80
      ? "Very good"
      : n >= 70
        ? "Good"
        : n >= 60
          ? "Needs improvement"
          : "Unsatisfactory";
