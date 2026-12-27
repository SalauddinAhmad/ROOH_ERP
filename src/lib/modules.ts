// The new ERP's section map: all 32 menus of the old ERP (docs/old-erp/scan-report.md)
// grouped into 9 sections. Each section is guarded by one permission.
// `built` points to a page that already exists in the new app.
import {
  Banknote,
  BookOpen,
  Building2,
  ClipboardList,
  GraduationCap,
  Landmark,
  PackageSearch,
  Settings,
  Users,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";

export interface ModulePage {
  name: string;
  built?: string;
}
export interface OldMenu {
  name: string;
  pages: ModulePage[];
}
export interface Section {
  id: string;
  label: string;
  summary: string;
  icon: LucideIcon;
  menus: OldMenu[];
}

const p = (...names: string[]): ModulePage[] => names.map((name) => ({ name }));

export const SECTIONS = [
  {
    id: "front-office",
    label: "Front Office",
    icon: ClipboardList,
    summary: "Visitors, complaints, post, contacts and school events.",
    menus: [
      {
        name: "Front Office",
        pages: [
          { name: "Employee Contact", built: "/staff/front/contacts" },
          { name: "Complain Box", built: "/staff/front/complaints" },
          { name: "Postal Dispatch", built: "/staff/front/postal-dispatch" },
          { name: "Postal Receive", built: "/staff/front/postal-receive" },
          { name: "Visitors Book", built: "/staff/front/visitors" },
          { name: "Event News", built: "/staff/front/event-news" },
        ],
      },
      { name: "Admission Leads", pages: [{ name: "Lead Tracker", built: "/staff/front/leads" }] },
      {
        name: "Events Record",
        pages: [
          { name: "Events List", built: "/staff/front/events" },
          { name: "Create Events", built: "/staff/front/create-event" },
        ],
      },
    ],
  },
  {
    id: "students",
    label: "Admissions & Students",
    icon: Users,
    summary: "Admission process, student records, exits, alumni and certificates.",
    menus: [
      {
        name: "Admission Process",
        pages: [
          { name: "Sold Form", built: "/staff/students/sold-form" },
          { name: "Admission Form", built: "/staff/students/admission-form" },
          { name: "Applicant List", built: "/staff/students/applicants" },
          { name: "Admission Test", built: "/staff/students/admission-test" },
          { name: "Eligible Student", built: "/staff/students/eligible" },
        ],
      },
      {
        name: "Student Information",
        pages: [
          { name: "Student Details", built: "/staff/students/list" },
          { name: "Student Admission", built: "/staff/students/admit" },
          { name: "Admission Pending", built: "/staff/students/pending" },
          { name: "Student House", built: "/staff/students/houses" },
          { name: "Sibling List", built: "/staff/students/siblings" },
          { name: "Student Exit", built: "/staff/students/exit" },
          { name: "Alumni Student", built: "/staff/students/alumni" },
          { name: "Incident Report", built: "/staff/students/incidents" },
        ],
      },
      {
        name: "Certifications",
        pages: [
          { name: "ID Card Generate", built: "/staff/students/id-cards" },
          { name: "TC Application", built: "/staff/students/tc" },
          { name: "Program Certificate", built: "/staff/students/program-certificate" },
          { name: "Certificate Customize", built: "/staff/students/certificate-settings" },
        ],
      },
    ],
  },
  {
    id: "academics",
    label: "Academics",
    icon: BookOpen,
    summary: "Classes, routines, daily teaching, Hifz & Arabic, clubs and library.",
    menus: [
      {
        name: "Calendar",
        pages: [{ name: "Academic Calendar", built: "/staff/academics/calendar" }],
      },
      {
        name: "Class & Subject",
        pages: [
          { name: "Class Teacher & Co-Ordinator", built: "/staff/academics/class-staff" },
          { name: "Class & Section", built: "/staff/academics/class-sections" },
          { name: "Class & Subject", built: "/staff/academics/subjects" },
        ],
      },
      {
        name: "Department Hub",
        pages: [
          { name: "Weekly Meeting", built: "/staff/academics/meetings" },
          { name: "Lesson Plan", built: "/staff/academics/lesson-plans" },
          { name: "Class Routine", built: "/staff/academics/class-routine" },
          { name: "Teacher Routine", built: "/staff/academics/teacher-routine" },
        ],
      },
      {
        name: "Academic",
        pages: [
          { name: "Student Attendance", built: "/staff/academics/attendance" },
          { name: "Student Attendance Device", built: "/staff/academics/attendance-device" },
          { name: "Home Work", built: "/staff/academics/homework" },
          { name: "Class Work", built: "/staff/academics/classwork" },
          { name: "Class Test", built: "/staff/academics/class-test" },
          { name: "Term Project", built: "/staff/academics/term-project" },
          { name: "Group Project", built: "/staff/academics/group-project" },
          { name: "Special & Extra Class", built: "/staff/academics/extra-class" },
          { name: "Extra Class List", built: "/staff/academics/extra-class-list" },
          { name: "Diary", built: "/staff/academics/diary" },
          { name: "Weekly Lesson Schedule", built: "/staff/academics/weekly-schedule" },
          { name: "Substitute Teacher", built: "/staff/academics/substitute" },
        ],
      },
      {
        name: "Hifz SPR",
        pages: [
          { name: "Halaqa Assign", built: "/staff/academics/hifz-halaqa-assign" },
          { name: "Halaqa Students", built: "/staff/academics/hifz-halaqa-students" },
          { name: "Hifz Term Target", built: "/staff/academics/hifz-term-target" },
          { name: "Hifz Month Target", built: "/staff/academics/hifz-month-target" },
          { name: "Hifz Daily Progress", built: "/staff/academics/hifz-daily-progress" },
          { name: "Hifz Progress Report", built: "/staff/academics/hifz-progress-report" },
        ],
      },
      {
        name: "Arabic SPR",
        pages: [
          { name: "Halaqa Assign", built: "/staff/academics/arabic-halaqa-assign" },
          { name: "Halaqa Students", built: "/staff/academics/arabic-halaqa-students" },
          { name: "Arabic Term Target", built: "/staff/academics/arabic-term-target" },
          { name: "Arabic Month Target", built: "/staff/academics/arabic-month-target" },
          { name: "Arabic Daily Progress", built: "/staff/academics/arabic-daily-progress" },
          { name: "Arabic Progress Report", built: "/staff/academics/arabic-progress-report" },
        ],
      },
      {
        name: "ECA & Club",
        pages: [
          { name: "ECA Enrollment", built: "/staff/academics/eca-enrollment" },
          { name: "ECA Members", built: "/staff/academics/eca-members" },
        ],
      },
      {
        name: "Library",
        pages: [
          { name: "Library Sell", built: "/staff/academics/library-sell" },
          { name: "Receive From Store", built: "/staff/academics/library-receive" },
          { name: "Library Items", built: "/staff/academics/library-items" },
          { name: "Item Issue", built: "/staff/academics/library-issue" },
          { name: "Item Return", built: "/staff/academics/library-return" },
        ],
      },
    ],
  },
  {
    id: "exams",
    label: "Exams & Results",
    icon: GraduationCap,
    summary: "Progress reports, term results, promotion and exam papers.",
    menus: [
      {
        name: "Student Progress Report",
        pages: [
          { name: "Report Parameter", built: "/staff/exams/report-parameter" },
          { name: "Monthly Report", built: "/staff/exams/monthly-report" },
          { name: "Performance Summary", built: "/staff/exams/performance-summary" },
          { name: "Student Class Performance", built: "/staff/exams/class-performance" },
          { name: "Make Term Result", built: "/staff/exams/make-result" },
          { name: "Term Report", built: "/staff/exams/term-report" },
          { name: "Student Promotion", built: "/staff/exams/promotion" },
          { name: "Promoted Student List", built: "/staff/exams/promoted-list" },
        ],
      },
      {
        name: "Examination",
        pages: [
          { name: "Admit Card Generate", built: "/staff/exams/admit-card" },
          { name: "Exam Eligibility", built: "/staff/exams/eligibility" },
          { name: "Temporary Pass", built: "/staff/exams/temporary-pass" },
          { name: "Exam Schedule", built: "/staff/exams/schedule" },
          { name: "Admission Admit Card", built: "/staff/exams/admission-admit-card" },
        ],
      },
    ],
  },
  {
    id: "fees",
    label: "Fees",
    icon: Banknote,
    summary: "Fee setup, monthly forwarding, collection, receipts, dues and discounts.",
    menus: [
      {
        name: "Fees Collection",
        pages: [
          { name: "Fees Type", built: "/staff/fees/types" },
          { name: "Fees Info", built: "/staff/fees/info" },
          { name: "Extra Facilities Info", built: "/staff/fees/facilities" },
          { name: "Fees Forward", built: "/staff/fees/forward" },
          { name: "Dues Fees Forward", built: "/staff/fees/dues-forward" },
          { name: "Forwarded Fees", built: "/staff/fees/forwarded" },
          { name: "Extra Fees Forward", built: "/staff/fees/extra-forward" },
          { name: "Extra Fee List", built: "/staff/fees/extra-list" },
          { name: "Collect Fees", built: "/staff/fees/collect" },
          { name: "Fees Approval", built: "/staff/fees/approval" },
          { name: "Collected Fees", built: "/staff/fees/collected" },
          { name: "Quick Collection", built: "/staff/fees/quick" },
          { name: "Payment Receipt", built: "/staff/fees/receipt" },
          { name: "Fees Due Report", built: "/staff/fees/due-report" },
          { name: "Fees & SMS Settings", built: "/staff/fees/settings" },
        ],
      },
      {
        name: "Fees Discount",
        pages: [
          { name: "Discount Recommendations", built: "/staff/fees/discount-recommendations" },
          { name: "Discount Type", built: "/staff/fees/discount-types" },
          { name: "Discount Assign", built: "/staff/fees/discount-assign" },
          { name: "Financial Aid", built: "/staff/fees/financial-aid" },
        ],
      },
    ],
  },
  {
    id: "finance",
    label: "Finance & Accounts",
    icon: Landmark,
    summary: "Income, expenses, accounts, budget and Karz-e-Hassana.",
    menus: [
      {
        name: "Income",
        pages: [
          { name: "Student Income", built: "/staff/finance/student-income" },
          { name: "General Income", built: "/staff/finance/general-income" },
          { name: "Income Head", built: "/staff/finance/income-heads" },
          { name: "Approve Income", built: "/staff/finance/approve-income" },
        ],
      },
      {
        name: "Expenses",
        pages: [
          { name: "Add Expense", built: "/staff/finance/add-expense" },
          { name: "Expense Head", built: "/staff/finance/expense-heads" },
          { name: "Approve Expense", built: "/staff/finance/approve-expense" },
        ],
      },
      {
        name: "Closing & Reports",
        pages: [
          { name: "Cash & Bank Reconciliation", built: "/staff/finance/reconciliation" },
          { name: "Month-end Closing", built: "/staff/finance/month-end" },
          { name: "Accounts Reports", built: "/staff/finance/reports" },
        ],
      },
      {
        name: "Accounts",
        pages: [
          { name: "Petty Cash Settlement", built: "/staff/finance/petty-cash" },
          { name: "Purchase Bill", built: "/staff/finance/purchase-bills" },
          { name: "Amount Transfer", built: "/staff/finance/transfer" },
          { name: "Transaction Accounts", built: "/staff/finance/accounts" },
          { name: "Transaction Reports", built: "/staff/finance/transactions" },
          { name: "Transaction Summary Report", built: "/staff/finance/summary" },
          { name: "Daily Transaction Report", built: "/staff/finance/daily" },
        ],
      },
      {
        name: "Budget",
        pages: [
          { name: "Budget List", built: "/staff/finance/budgets" },
          { name: "Make Budget", built: "/staff/finance/make-budget" },
        ],
      },
      {
        name: "Karz e Hassana",
        pages: [
          { name: "Karz Request", built: "/staff/finance/karz-request" },
          { name: "Karz Approval", built: "/staff/finance/karz-approval" },
          { name: "Karz Management", built: "/staff/finance/karz-management" },
        ],
      },
    ],
  },
  {
    id: "operations",
    label: "Store & Operations",
    icon: PackageSearch,
    summary: "Store & inventory, procurement and transport routes.",
    menus: [
      {
        name: "Store & Inventory",
        pages: [
          { name: "Customer", built: "/staff/ops/customers" },
          { name: "Product Info", built: "/staff/ops/products" },
          { name: "Product Sale", built: "/staff/ops/sale" },
          { name: "Product Sale List", built: "/staff/ops/sales" },
          { name: "Invoice", built: "/staff/ops/invoices" },
          { name: "Vendor", built: "/staff/ops/vendors" },
          { name: "Product Purchase", built: "/staff/ops/purchase" },
          { name: "Purchase History", built: "/staff/ops/purchases" },
          { name: "Billing", built: "/staff/ops/billing" },
          { name: "Store Products", built: "/staff/ops/stock" },
        ],
      },
      {
        name: "Procurement",
        pages: [
          { name: "Make Requisition", built: "/staff/ops/requisition" },
          { name: "Requisition List", built: "/staff/ops/requisitions" },
          { name: "Suppliers", built: "/staff/ops/suppliers" },
          { name: "CS Generation", built: "/staff/ops/cs-generate" },
          { name: "CS List", built: "/staff/ops/cs-list" },
          { name: "Generate Order", built: "/staff/ops/order" },
          { name: "Order List", built: "/staff/ops/orders" },
          { name: "Make FR", built: "/staff/ops/fr" },
          { name: "FR List", built: "/staff/ops/fr-list" },
          { name: "Make SP", built: "/staff/ops/sp" },
          { name: "SP List", built: "/staff/ops/sp-list" },
          { name: "Audit Trail", built: "/staff/ops/audit" },
        ],
      },
      {
        name: "Transport",
        pages: [
          { name: "Make Route", built: "/staff/ops/make-route" },
          { name: "Assign Route", built: "/staff/ops/assign-route" },
        ],
      },
    ],
  },
  {
    id: "hr",
    label: "HR & Payroll",
    icon: Building2,
    summary: "Staff records, attendance, leave, letters, payroll, evaluation, hiring and tasks.",
    menus: [
      {
        name: "HRIS",
        pages: [
          { name: "Title", built: "/staff/hr/titles" },
          { name: "Designation", built: "/staff/hr/designations" },
          { name: "Employee ID Card", built: "/staff/hr/id-cards" },
          { name: "Department", built: "/staff/hr/departments" },
          { name: "Attendance", built: "/staff/hr/attendance" },
          { name: "Daily Attendance", built: "/staff/hr/daily-attendance" },
          { name: "Attendance Report", built: "/staff/hr/attendance-report" },
          { name: "Late Warning", built: "/staff/hr/late-warning" },
          { name: "Employee Info", built: "/staff/team" },
          { name: "Employee Add", built: "/staff/team" },
          { name: "Resign Request", built: "/staff/hr/resign-request" },
          { name: "Resign Management", built: "/staff/hr/resign-management" },
          { name: "Resign Clearance", built: "/staff/hr/resign-clearance" },
          { name: "Resign C&B", built: "/staff/hr/resign-cb" },
        ],
      },
      {
        name: "Leave",
        pages: [
          { name: "Leave Request", built: "/staff/leave" },
          { name: "Leave Management", built: "/staff/leave-requests" },
        ],
      },
      {
        name: "HRIS Letter",
        pages: [
          { name: "Letters", built: "/staff/hr/letters" },
          { name: "NOC Letter", built: "/staff/hr/noc" },
          { name: "Experience Certificate", built: "/staff/hr/experience" },
          { name: "Exit Interview", built: "/staff/hr/exit-interview" },
        ],
      },
      {
        name: "Payroll",
        pages: [
          { name: "Bank Account Management", built: "/staff/hr/bank-accounts" },
          { name: "AIT Management", built: "/staff/hr/ait" },
          { name: "Allowance Management", built: "/staff/hr/allowances" },
          { name: "Overtime Management", built: "/staff/hr/overtime" },
          { name: "AIT Report", built: "/staff/hr/ait-report" },
          { name: "Salary Management", built: "/staff/hr/salary-management" },
          { name: "Salary Report by HR", built: "/staff/hr/salary-report" },
          { name: "Salary Generate", built: "/staff/hr/salary-generate" },
          { name: "Overtime Payroll", built: "/staff/hr/overtime-payroll" },
          { name: "Adjustment & Overtime", built: "/staff/hr/adjustments" },
          { name: "Salary Comparison", built: "/staff/hr/salary-comparison" },
          { name: "Bank Salary", built: "/staff/hr/bank-salary" },
          { name: "Payslip", built: "/staff/hr/payslip" },
        ],
      },
      {
        name: "Evaluation",
        pages: [
          { name: "Teacher by A/HoD", built: "/staff/hr/eval-teacher-hod" },
          { name: "Teacher by AC/Co-Ordinator", built: "/staff/hr/eval-teacher-coord" },
          { name: "A/HoD by Teacher", built: "/staff/hr/eval-hod-teacher" },
          { name: "AC/Co-Ordinator by Teacher", built: "/staff/hr/eval-coord-teacher" },
          { name: "Teacher by Student", built: "/staff/hr/eval-teacher-student" },
          { name: "Admin by HR", built: "/staff/hr/eval-admin-hr" },
        ],
      },
      {
        name: "Recruitment",
        pages: [
          { name: "Recruitment Request", built: "/staff/hr/recruit-requests" },
          { name: "Recruitment Applicant List", built: "/staff/hr/recruit-applicants" },
          { name: "Applicant Evaluation", built: "/staff/hr/recruit-evaluation" },
          { name: "CV Bank", built: "/staff/hr/cv-bank" },
        ],
      },
      {
        name: "Workflow & JD Tasks",
        pages: [
          { name: "My Day", built: "/staff/workflow/my-day" },
          { name: "Review Queue", built: "/staff/workflow/review" },
          { name: "Requests", built: "/staff/workflow/requests" },
          { name: "Principal Dashboard", built: "/staff/workflow/principal" },
          { name: "Posts & JD Tasks", built: "/staff/workflow/roles" },
          { name: "Safeguarding (DSL)", built: "/staff/workflow/safeguarding" },
          { name: "Audit Log", built: "/staff/workflow/audit" },
        ],
      },
      {
        name: "Daily Task",
        pages: [
          { name: "Add Task", built: "/staff/hr/task-add" },
          { name: "Task View", built: "/staff/hr/task-view" },
          { name: "Task Management", built: "/staff/hr/task-management" },
          { name: "Daily Checklist", built: "/staff/checklist" },
        ],
      },
    ],
  },
  {
    id: "canteen",
    label: "Canteen & Cafeteria",
    icon: UtensilsCrossed,
    summary: "Counter sales, ID wallets, food stock, cash shifts and reports.",
    menus: [
      {
        name: "Counter",
        pages: [
          { name: "Point of Sale", built: "/staff/canteen/pos" },
          { name: "Sales & Refunds", built: "/staff/canteen/sales" },
          { name: "Cash Shifts", built: "/staff/canteen/shifts" },
        ],
      },
      {
        name: "Management",
        pages: [
          { name: "Menu Items", built: "/staff/canteen/items" },
          { name: "Stock Movements", built: "/staff/canteen/stock" },
          { name: "ID Wallets", built: "/staff/canteen/wallets" },
          { name: "Canteen Reports", built: "/staff/canteen/reports" },
        ],
      },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    icon: Settings,
    summary: "School profile, branches & buildings, sessions, grading, roles and users.",
    menus: [
      {
        name: "Settings",
        pages: [
          { name: "School", built: "/staff/settings/school" },
          { name: "Grading Settings", built: "/staff/exams/grading" },
          { name: "Role", built: "/staff/roles" },
          { name: "Session Settings", built: "/staff/settings/session" },
          { name: "Branches & Buildings", built: "/staff/branches" },
          { name: "User Settings", built: "/staff/settings/users" },
          { name: "Guardian App Logins", built: "/staff/settings/guardian-logins" },
          { name: "User Id Prefix", built: "/staff/settings/id-prefix" },
          { name: "Employee Attendance Period", built: "/staff/settings/attendance-period" },
        ],
      },
    ],
  },
] as const satisfies readonly Section[];

export type SectionId = (typeof SECTIONS)[number]["id"];
export const sectionPerm = (id: SectionId) => `module.${id}` as const;
export const getSection = (id: string): Section | undefined => SECTIONS.find((s) => s.id === id);
export const pageCount = (s: Section) => s.menus.reduce((a, m) => a + m.pages.length, 0);
