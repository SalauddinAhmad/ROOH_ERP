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
export interface Employee {
  id: string;
  password: string;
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
}

export const EMPLOYEES: Employee[] = [
  {
    id: "EMP-001",
    password: "123456",
    name: "Farzana Akter",
    designation: "Class Teacher — Grade 4",
    department: "Academic Department",
    reportsTo: "Academic Coordinator",
    joined: "2023-01-08",
    jobSummary: "Leads Grade 4 Section A: plans and delivers English lessons, tracks every student's progress and keeps guardians informed.",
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
      { id: "k1", name: "Lesson plans submitted on time", target: "100% weekly", weight: 25, score: 92 },
      { id: "k2", name: "Daily checklist completion", target: "≥ 95%", weight: 25, score: 88 },
      { id: "k3", name: "Marks entered before deadline", target: "100%", weight: 20, score: 100 },
      { id: "k4", name: "Class average improvement", target: "+3% per term", weight: 20, score: 75 },
      { id: "k5", name: "Guardian feedback", target: "≥ 4 / 5", weight: 10, score: 90 },
    ],
    history: [100, 80, 100, 100, 60, 100, 80, 100, 100, 100],
  },
  {
    id: "EMP-014",
    password: "123456",
    name: "Rafiqul Islam",
    designation: "Accounts Officer",
    department: "Finance & Parent Relations",
    reportsTo: "Head of Finance",
    joined: "2022-06-15",
    jobSummary: "Collects and records fees, manages daily expenses and petty cash, and prepares finance reports.",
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
  { id: "d1", title: "Lesson Plan Template", category: "Academic", format: "DOCX", driveFileId: "REPLACE_WITH_DRIVE_ID" },
  { id: "d2", title: "Weekly Lesson Schedule", category: "Academic", format: "XLSX", driveFileId: "REPLACE_WITH_DRIVE_ID" },
  { id: "d3", title: "Class Test Question Format", category: "Academic", format: "DOCX", driveFileId: "REPLACE_WITH_DRIVE_ID" },
  { id: "d4", title: "Leave Application Form", category: "HR & Leave", format: "PDF", driveFileId: "REPLACE_WITH_DRIVE_ID" },
  { id: "d5", title: "Early / Short Leave Form", category: "HR & Leave", format: "PDF", driveFileId: "REPLACE_WITH_DRIVE_ID" },
  { id: "d6", title: "Resignation Letter Format", category: "HR & Leave", format: "DOCX", driveFileId: "REPLACE_WITH_DRIVE_ID" },
  { id: "d7", title: "Expense Requisition Form", category: "Finance", format: "PDF", driveFileId: "REPLACE_WITH_DRIVE_ID" },
  { id: "d8", title: "Petty Cash Voucher", category: "Finance", format: "PDF", driveFileId: "REPLACE_WITH_DRIVE_ID" },
  { id: "d9", title: "Incident Report Form", category: "Admin", format: "DOCX", driveFileId: "REPLACE_WITH_DRIVE_ID" },
  { id: "d10", title: "Staff Handbook", category: "Admin", format: "PDF", driveFileId: "REPLACE_WITH_DRIVE_ID" },
];

/** Direct-download link for a Google Drive file. */
export const driveDownloadUrl = (id: string) => `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;

export function findEmployee(id: string, password: string) {
  return EMPLOYEES.find((e) => e.id.toLowerCase() === id.trim().toLowerCase() && e.password === password) ?? null;
}
export function getEmployee(id: string) {
  return EMPLOYEES.find((e) => e.id === id) ?? null;
}

/** Weighted KPI score out of 100. */
export const kpiTotal = (e: Employee) => Math.round(e.kpis.reduce((a, k) => a + (k.score * k.weight) / 100, 0));
export const kpiRating = (n: number) => (n >= 90 ? "Outstanding" : n >= 80 ? "Very good" : n >= 70 ? "Good" : n >= 60 ? "Needs improvement" : "Unsatisfactory");
