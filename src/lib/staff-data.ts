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
  | "super_admin"
  | "hr_admin"
  | "teacher"
  | "head_accountant"
  | "accountant"
  | "canteen_cashier"
  | "staff";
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
  /** Legacy browser-only password hash. Server staff logins use the central database. */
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
