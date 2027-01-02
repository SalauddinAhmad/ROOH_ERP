// ROOH ERP central database schema (PostgreSQL, self-hosted on the school VPS).
// Student ID and Employee ID are the master keys — kept as text exactly as issued.
import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  numeric,
  date,
  jsonb,
  bigserial,
  index,
  uniqueIndex,
  check,
  primaryKey,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
  ACK_STATUSES,
  APPROVAL_STATUSES,
  AUTO_CHECKS,
  CONFIDENTIALITIES,
  EVIDENCE_TYPES,
  PRIORITIES,
  REQUEST_TYPES,
  TASK_STATUSES,
  WF_ROLE_CODES,
} from "../workflow-rules";

const stamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const branches = pgTable("branches", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  address: text("address"),
  active: boolean("active").notNull().default(true),
  ...stamps,
});

/** Buildings of a branch. Archived, never deleted: students keep the building ID. */
export const branchBuildings = pgTable(
  "branch_buildings",
  {
    id: text("id").primaryKey(),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id),
    name: text("name").notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    archivedBy: text("archived_by"),
    ...stamps,
  },
  (t) => [
    uniqueIndex("branch_buildings_name_uq")
      .on(t.branchId, sql`lower(${t.name})`)
      .where(sql`${t.archivedAt} is null`),
  ],
);

export const academicSessions = pgTable("academic_sessions", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  startsOn: date("starts_on").notNull(),
  endsOn: date("ends_on").notNull(),
  active: boolean("active").notNull().default(false),
  ...stamps,
});

export const employees = pgTable(
  "employees",
  {
    employeeId: text("employee_id").primaryKey(),
    name: text("name").notNull(),
    username: text("username"),
    role: text("role").notNull(),
    branchId: text("branch_id").references(() => branches.id),
    phone: text("phone"),
    email: text("email"),
    passwordHash: text("password_hash"), // PBKDF2-SHA256 (auth.server.ts), never plaintext
    authVersion: integer("auth_version").notNull().default(1),
    loginActive: boolean("login_active").notNull().default(true),
    status: text("status").notNull().default("active"),
    profile: jsonb("profile").notNull().default({}),
    ...stamps,
  },
  (t) => [uniqueIndex("employees_username_uq").on(t.username)],
);

export const students = pgTable(
  "students",
  {
    studentId: text("student_id").primaryKey(),
    name: text("name").notNull(),
    className: text("class_name"),
    section: text("section"),
    roll: text("roll"),
    branchId: text("branch_id").references(() => branches.id),
    sessionId: text("session_id").references(() => academicSessions.id),
    status: text("status").notNull().default("active"),
    guardianName: text("guardian_name"),
    guardianPhone: text("guardian_phone"),
    profile: jsonb("profile").notNull().default({}),
    ...stamps,
  },
  (t) => [index("students_class_idx").on(t.className, t.section)],
);

export const guardianLogins = pgTable("guardian_logins", {
  studentId: text("student_id")
    .primaryKey()
    .references(() => students.studentId),
  passwordHash: text("password_hash"),
  phoneVerified: boolean("phone_verified").notNull().default(false),
  /** Closed by the office: the guardian can no longer sign in. */
  active: boolean("active").notNull().default(true),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  ...stamps,
});

/** SMS gateway and login-code options, one row (id = 'default'). The API key is never stored here: it is SMS_API_KEY. */
export const smsSettings = pgTable(
  "sms_settings",
  {
    id: text("id").primaryKey(),
    enabled: boolean("enabled").notNull().default(false),
    provider: text("provider").notNull().default("Not connected"),
    senderId: text("sender_id").notNull().default("ROOH"),
    apiUrl: text("api_url").notNull().default(""),
    otpMinutes: integer("otp_minutes").notNull().default(10),
    maxTries: integer("max_tries").notNull().default(5),
    resendSeconds: integer("resend_seconds").notNull().default(60),
    template: text("template")
      .notNull()
      .default("Your ROOH login code is {code}. Valid for {minutes} minutes. Do not share it."),
    updatedBy: text("updated_by"),
    ...stamps,
  },
  (t) => [
    check("sms_otp_minutes_ck", sql`${t.otpMinutes} between 1 and 30`),
    check("sms_max_tries_ck", sql`${t.maxTries} between 1 and 10`),
    check("sms_resend_ck", sql`${t.resendSeconds} between 0 and 600`),
  ],
);

/** SMS gateways the office has added from the dashboard. The API key is never here: it stays in SMS_API_KEY. */
export const smsGateways = pgTable(
  "sms_gateways",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull().unique(),
    senderId: text("sender_id").notNull(),
    apiUrl: text("api_url").notNull(),
    createdBy: text("created_by"),
    ...stamps,
  },
  (t) => [check("sms_gateway_https_ck", sql`${t.apiUrl} like 'https://%'`)],
);

/** The one pending login code per guardian. Only its SHA-256 hash is kept; the code exists only in the SMS. */
export const guardianOtps = pgTable("guardian_otps", {
  studentId: text("student_id")
    .primaryKey()
    .references(() => students.studentId),
  codeHash: text("code_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  tries: integer("tries").notNull().default(0),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
});

/** Sign-in attempts per client IP for the public guardian endpoints. Operational counter, not school data. */
export const ipAttempts = pgTable("ip_attempts", {
  ip: text("ip").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

/** Guardian requests to close the app login. The office decides; a decision never deletes school records. */
export const guardianDeleteRequests = pgTable(
  "guardian_delete_requests",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    reason: text("reason").notNull(),
    status: text("status").notNull().default("Pending"),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [
    check("guardian_delete_status_ck", sql`${t.status} in ('Pending','Approved','Rejected')`),
    check("guardian_delete_reason_ck", sql`length(${t.reason}) between 5 and 500`),
    uniqueIndex("guardian_delete_one_pending")
      .on(t.studentId)
      .where(sql`${t.status} = 'Pending'`),
  ],
);

/** Admission applications, keyed by the printed form number. Status moves forward only in the store. */
export const applicants = pgTable(
  "applicants",
  {
    formNo: text("form_no").primaryKey(),
    status: text("status").notNull().default("Applied"),
    session: text("session"),
    classFor: text("class_for"),
    /** Full application record as the browser sends it (JSON, validated on the server). */
    data: jsonb("data").notNull().default({}),
    ...stamps,
  },
  (t) => [index("applicants_status_idx").on(t.status)],
);

/** Server-side sessions; browser only holds an opaque HttpOnly cookie token hash lookup. */
export const authSessions = pgTable(
  "auth_sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    kind: text("kind").notNull(), // "staff" | "guardian"
    subjectId: text("subject_id").notNull(), // Employee ID or Student ID
    authVersion: integer("auth_version").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    ip: text("ip"),
    userAgent: text("user_agent"),
  },
  (t) => [index("auth_sessions_subject_idx").on(t.kind, t.subjectId)],
);

export const loginAttempts = pgTable(
  "login_attempts",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    identifier: text("identifier").notNull(),
    ip: text("ip"),
    ok: boolean("ok").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("login_attempts_ident_idx").on(t.identifier, t.at),
    index("login_attempts_ip_idx").on(t.ip, t.at),
  ],
);

export const attendance = pgTable(
  "attendance",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    day: date("day").notNull(),
    status: text("status").notNull(), // present | absent | late | leave
    reason: text("reason"),
    /** The class and section the register was taken for. Null for rows saved before these columns. */
    className: text("class_name"),
    section: text("section"),
    markedBy: text("marked_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    uniqueIndex("attendance_student_day_uq").on(t.studentId, t.day),
    check("attendance_status_ck", sql`${t.status} in ('present','absent','late','leave')`),
  ],
);

export const feeInvoices = pgTable(
  "fee_invoices",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    head: text("head").notNull(),
    month: text("month"),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    dueOn: date("due_on"),
    ...stamps,
  },
  (t) => [index("fee_invoices_student_idx").on(t.studentId)],
);

/** Maker–checker: collector and approver must differ (enforced in server code + check). */
export const feePayments = pgTable(
  "fee_payments",
  {
    id: text("id").primaryKey(),
    receiptNo: text("receipt_no").notNull(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    method: text("method").notNull(),
    status: text("status").notNull().default("pending"), // pending | approved | rejected
    collectedBy: text("collected_by")
      .notNull()
      .references(() => employees.employeeId),
    decidedBy: text("decided_by").references(() => employees.employeeId),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    lines: jsonb("lines").notNull().default([]),
    ...stamps,
  },
  (t) => [
    uniqueIndex("fee_payments_receipt_uq").on(t.receiptNo),
    index("fee_payments_student_idx").on(t.studentId),
    check(
      "fee_payments_maker_not_checker_ck",
      sql`${t.decidedBy} is null or ${t.decidedBy} <> ${t.collectedBy}`,
    ),
  ],
);

export const examMarks = pgTable(
  "exam_marks",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    sessionId: text("session_id").references(() => academicSessions.id),
    term: text("term").notNull(),
    subject: text("subject").notNull(),
    /** Class and section the student was in when the mark was saved; a later promotion never moves it. */
    className: text("class_name"),
    section: text("section"),
    marks: numeric("marks", { precision: 6, scale: 2 }),
    fullMarks: numeric("full_marks", { precision: 6, scale: 2 }).notNull(),
    enteredBy: text("entered_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    // session_id may be NULL: coalesce it so one student has one mark per class, subject and term.
    uniqueIndex("exam_marks_uq").on(
      t.studentId,
      sql`coalesce(${t.sessionId}, '')`,
      sql`coalesce(${t.className}, '')`,
      t.term,
      t.subject,
    ),
    check("exam_marks_full_ck", sql`${t.fullMarks} > 0`),
    check(
      "exam_marks_range_ck",
      sql`${t.marks} is null or (${t.marks} >= 0 and ${t.marks} <= ${t.fullMarks})`,
    ),
  ],
);

/** Append-only finance ledger: rows are never updated or deleted, only reversed. */
export const financeLedger = pgTable(
  "finance_ledger",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    day: date("day").notNull(),
    account: text("account").notNull(),
    head: text("head").notNull(),
    direction: text("direction").notNull(), // in | out
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    sourceType: text("source_type").notNull(),
    sourceId: text("source_id").notNull(),
    reversesId: integer("reverses_id"),
    postedBy: text("posted_by")
      .notNull()
      .references(() => employees.employeeId),
    approvedBy: text("approved_by").references(() => employees.employeeId),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("finance_ledger_day_idx").on(t.day),
    check("finance_ledger_direction_ck", sql`${t.direction} in ('in','out')`),
    check("finance_ledger_amount_ck", sql`${t.amount} > 0`),
  ],
);

/**
 * School-wide finance controls. One row only (id = 1). Money above `approvalLimit` needs the
 * Chairman's approval (super_admin), so the limit lives on the server, not in the browser.
 */
export const financeSettings = pgTable(
  "finance_settings",
  {
    id: integer("id").primaryKey(),
    approvalLimit: numeric("approval_limit", { precision: 14, scale: 2 }).notNull(),
    updatedBy: text("updated_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [check("finance_settings_singleton_ck", sql`${t.id} = 1`)],
);

/**
 * Months that are closed for posting (YYYY-MM). Insert-only: a closed month is never reopened or
 * deleted. A later correction is a reversal entry in an open month.
 */
export const closedPeriods = pgTable(
  "closed_periods",
  {
    month: text("month").primaryKey(),
    closedBy: text("closed_by")
      .notNull()
      .references(() => employees.employeeId),
    closedAt: timestamp("closed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("closed_periods_month_ck", sql`${t.month} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`)],
);

/**
 * Cash-count or bank reconciliation per account per day. One row per account and day; a saved
 * reconciliation is never edited or deleted. `book` is the ledger balance at save time.
 */
export const reconciliations = pgTable(
  "reconciliations",
  {
    id: text("id").primaryKey(),
    account: text("account").notNull(),
    day: date("day").notNull(),
    statement: numeric("statement", { precision: 14, scale: 2 }).notNull(),
    adjustment: numeric("adjustment", { precision: 14, scale: 2 }).notNull(),
    book: numeric("book", { precision: 14, scale: 2 }).notNull(),
    difference: numeric("difference", { precision: 14, scale: 2 }).notNull(),
    note: text("note").notNull(),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    uniqueIndex("reconciliations_account_day_uq").on(t.account, t.day),
    check("reconciliations_account_ck", sql`${t.account} in ('Cash','Bank','Other')`),
  ],
);

/**
 * Money received or spent outside fees. Maker ≠ checker: the person who enters it cannot approve it.
 * Only an Approved row posts to finance_ledger. Rows are never deleted; they get a status.
 */
export const moneyEntries = pgTable(
  "money_entries",
  {
    id: text("id").primaryKey(),
    // Client key for one attempt. A repeat with the same key returns the first result, never a second row.
    idempotencyKey: text("idempotency_key").unique(),
    kind: text("kind").notNull(), // income | expense
    day: date("day").notNull(),
    account: text("account").notNull(),
    head: text("head").notNull(),
    studentId: text("student_id"),
    description: text("description").notNull().default(""),
    // Detail fields the Finance screens show; kept here so no entry loses them on the server.
    campus: text("campus").notNull().default(""),
    qty: integer("qty").notNull().default(1),
    note: text("note").notNull().default(""),
    receivedBy: text("received_by").notNull().default(""),
    subHead: text("sub_head").notNull().default(""),
    expenseType: text("expense_type").notNull().default(""),
    payee: text("payee").notNull().default(""),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    status: text("status").notNull().default("Pending"), // Pending | Approved | Rejected
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    checkedBy: text("checked_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    check("money_entries_kind_ck", sql`${t.kind} in ('income','expense')`),
    check("money_entries_qty_ck", sql`${t.qty} > 0`),
    check("money_entries_status_ck", sql`${t.status} in ('Pending','Approved','Rejected')`),
    check("money_entries_account_ck", sql`${t.account} in ('Cash','Bank','Other')`),
    check("money_entries_amount_ck", sql`${t.amount} > 0`),
    index("money_entries_day_idx").on(t.day),
  ],
);

/** Internal movement between two accounts. Posts out of one account and into another at once. */
/**
 * Income and expense heads: the only names a money entry or a bill may carry. A head is switched off,
 * never deleted, so old rows keep their name. `parent` is the parent expense head ('' = none).
 */
export const financeHeads = pgTable(
  "finance_heads",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(), // income | expense
    name: text("name").notNull(),
    parent: text("parent").notNull().default(""),
    type: text("type").notNull(), // income: Student | General; expense: OPEX | CAPEX
    price: numeric("price", { precision: 12, scale: 2 }).notNull().default("0"),
    active: boolean("active").notNull().default(true),
    createdBy: text("created_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    uniqueIndex("finance_heads_name_uq").on(t.kind, sql`lower(${t.parent})`, sql`lower(${t.name})`),
    check(
      "finance_heads_type_ck",
      sql`(${t.kind} = 'income' and ${t.type} in ('Student','General') and ${t.parent} = '') or (${t.kind} = 'expense' and ${t.type} in ('OPEX','CAPEX'))`,
    ),
    check("finance_heads_price_ck", sql`${t.price} >= 0`),
  ],
);

export const transferEntries = pgTable(
  "transfer_entries",
  {
    id: text("id").primaryKey(),
    // Client key for one attempt, so a resend after a dropped connection moves the money once.
    idempotencyKey: text("idempotency_key").unique(),
    day: date("day").notNull(),
    fromAccount: text("from_account").notNull(),
    toAccount: text("to_account").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    note: text("note").notNull().default(""),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    check("transfer_entries_distinct_ck", sql`${t.fromAccount} <> ${t.toAccount}`),
    check("transfer_entries_amount_ck", sql`${t.amount} > 0`),
  ],
);

/**
 * Petty cash handed to one person. Open until settled. Settling never edits the advance: it sets
 * status and settledOn once, and the cash difference posts to the ledger.
 */
export const pettyAdvances = pgTable(
  "petty_advances",
  {
    id: text("id").primaryKey(),
    empId: text("emp_id").notNull(),
    day: date("day").notNull(),
    assigned: numeric("assigned", { precision: 14, scale: 2 }).notNull(),
    status: text("status").notNull().default("Open"), // Open | Settled
    settledOn: date("settled_on"),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    settledBy: text("settled_by").references(() => employees.employeeId),
    idempotencyKey: text("idempotency_key").unique(),
    ...stamps,
  },
  (t) => [
    check("petty_advances_status_ck", sql`${t.status} in ('Open','Settled')`),
    check("petty_advances_assigned_ck", sql`${t.assigned} > 0`),
  ],
);

/** One spending line against a petty advance. Lines are never edited or deleted. */
export const pettyLines = pgTable(
  "petty_lines",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    advanceId: text("advance_id")
      .notNull()
      .references(() => pettyAdvances.id),
    day: date("day").notNull(),
    description: text("description").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    idempotencyKey: text("idempotency_key").unique(),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("petty_lines_amount_ck", sql`${t.amount} > 0`)],
);

/**
 * A purchase bill owed to a supplier. Unpaid until paid once; the payment posts one ledger row.
 * The attached file is kept as metadata only, as in the browser store.
 */
export const bills = pgTable(
  "bills",
  {
    id: text("id").primaryKey(),
    poNo: text("po_no").notNull().default(""),
    supplier: text("supplier").notNull(),
    contact: text("contact").notNull().default(""),
    billNo: text("bill_no").notNull(),
    day: date("day").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    notes: text("notes").notNull().default(""),
    head: text("head").notNull().default(""),
    summary: text("summary").notNull().default(""),
    fileName: text("file_name"),
    fileSize: integer("file_size"),
    fileType: text("file_type"),
    status: text("status").notNull().default("Unpaid"), // Unpaid | Paid
    paidFrom: text("paid_from"),
    paidOn: date("paid_on"),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    paidBy: text("paid_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    check("bills_status_ck", sql`${t.status} in ('Unpaid','Paid')`),
    check("bills_amount_ck", sql`${t.amount} > 0`),
    uniqueIndex("bills_supplier_bill_uq").on(sql`lower(${t.supplier})`, sql`lower(${t.billNo})`),
  ],
);

/**
 * Karz-e-Hassana interest-free staff loan. The row is created once; approvals, the payout and each
 * repayment are separate append-only rows, so nothing already decided is ever edited.
 */
export const karzLoans = pgTable(
  "karz_loans",
  {
    id: text("id").primaryKey(),
    empId: text("emp_id").notNull(),
    designation: text("designation").notNull().default(""),
    day: date("day").notNull(),
    reason: text("reason").notNull().default(""),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    months: integer("months").notNull(),
    monthly: numeric("monthly", { precision: 14, scale: 2 }).notNull(),
    session: text("session").notNull().default(""),
    requestedBy: text("requested_by")
      .notNull()
      .references(() => employees.employeeId),
    disbursedOn: date("disbursed_on"),
    disbursedFrom: text("disbursed_from"),
    disbursedBy: text("disbursed_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    check("karz_loans_amount_ck", sql`${t.amount} > 0 and ${t.amount} <= 500000`),
    check("karz_loans_months_ck", sql`${t.months} between 1 and 36`),
  ],
);

/** One decision per loan per step (HR, Manager, Super Admin). Insert-only, unique per step. */
export const karzApprovals = pgTable(
  "karz_approvals",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    loanId: text("loan_id")
      .notNull()
      .references(() => karzLoans.id),
    step: text("step").notNull(),
    decision: text("decision").notNull(),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    decidedAt: timestamp("decided_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("karz_approvals_loan_step_uq").on(t.loanId, t.step),
    check("karz_approvals_step_ck", sql`${t.step} in ('HR','Manager','Super Admin')`),
    check("karz_approvals_decision_ck", sql`${t.decision} in ('Approved','Rejected')`),
  ],
);

/** A repayment received from a staff member against a loan. Append-only. */
export const karzRepayments = pgTable(
  "karz_repayments",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    loanId: text("loan_id")
      .notNull()
      .references(() => karzLoans.id),
    day: date("day").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    idempotencyKey: text("idempotency_key").unique(),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("karz_repayments_amount_ck", sql`${t.amount} > 0`)],
);

/**
 * A fee charged to one student for one month. Created once; voiding sets status Removed (never
 * deleted), and the partial unique index allows a voided fee to be charged again.
 */
/** Fee kinds. A new type needs approval by another person before it can be charged. Archived, never erased. */
export const feeTypes = pgTable(
  "fee_types",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    approved: boolean("approved").notNull().default(false),
    addedBy: text("added_by").notNull(),
    approvedBy: text("approved_by"),
    archived: boolean("archived").notNull().default(false),
    ...stamps,
  },
  (t) => [
    uniqueIndex("fee_types_name_uq")
      .on(sql`lower(${t.name})`)
      .where(sql`${t.archived} = false`),
    check("fee_types_approver_ck", sql`${t.approvedBy} is null or ${t.approvedBy} <> ${t.addedBy}`),
  ],
);

/** The amount of one fee type for every class or one class. Amounts are money: numeric(12,2). */
export const feeAmounts = pgTable(
  "fee_amounts",
  {
    id: text("id").primaryKey(),
    scope: text("scope").notNull(),
    branchId: text("branch_id").notNull().default(""),
    typeName: text("type_name").notNull(),
    className: text("class_name").notNull().default(""),
    description: text("description").notNull().default(""),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    recurring: boolean("recurring").notNull().default(false),
    active: boolean("active").notNull().default(true),
    ...stamps,
  },
  (t) => [
    check("fee_amounts_scope_ck", sql`${t.scope} in ('Global','Specific')`),
    check("fee_amounts_amount_ck", sql`${t.amount} >= 0`),
    check("fee_amounts_class_ck", sql`${t.scope} = 'Global' or length(${t.className}) > 0`),
  ],
);

export const feeCharges = pgTable(
  "fee_charges",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id").notNull(),
    month: text("month").notNull(),
    typeName: text("type_name").notNull(),
    description: text("description").notNull().default(""),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    dueDate: date("due_date").notNull(),
    kind: text("kind").notNull(),
    createdOn: date("created_on").notNull(),
    status: text("status").notNull().default("Active"),
    createdBy: text("created_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    uniqueIndex("fee_charges_active_uq")
      .on(t.studentId, t.month, t.typeName)
      .where(sql`${t.status} = 'Active'`),
    index("fee_charges_student_idx").on(t.studentId),
    check("fee_charges_amount_ck", sql`${t.amount} > 0`),
    check("fee_charges_kind_ck", sql`${t.kind} in ('Regular','Dues','Extra')`),
    check("fee_charges_status_ck", sql`${t.status} in ('Active','Removed')`),
  ],
);

/** Financial aid for one student on one fee type. Approved by the Chairman only, never edited. */
/** Discount kinds (financial aid types). Archived, never erased. */
export const feeDiscountTypes = pgTable(
  "fee_discount_types",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    archived: boolean("archived").notNull().default(false),
    ...stamps,
  },
  (t) => [
    uniqueIndex("fee_discount_types_name_uq")
      .on(sql`lower(${t.name})`)
      .where(sql`${t.archived} = false`),
  ],
);

/** Extra fee facilities (transport, lab, etc.). A changed amount needs approval by another person. */
export const feeFacilities = pgTable(
  "fee_facilities",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    recurring: boolean("recurring").notNull().default(false),
    active: boolean("active").notNull().default(true),
    approved: boolean("approved").notNull().default(false),
    addedBy: text("added_by").notNull(),
    approvedBy: text("approved_by"),
    ...stamps,
  },
  (t) => [
    uniqueIndex("fee_facilities_name_uq").on(sql`lower(${t.name})`),
    check("fee_facilities_amount_ck", sql`${t.amount} >= 0`),
    check(
      "fee_facilities_approver_ck",
      sql`${t.approvedBy} is null or ${t.approvedBy} <> ${t.addedBy}`,
    ),
  ],
);

/** A student enrolled in a facility. Leaving sets active=false; the row is kept. */
export const feeFacilityMembers = pgTable(
  "fee_facility_members",
  {
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    facilityId: text("facility_id")
      .notNull()
      .references(() => feeFacilities.id),
    since: text("since").notNull(),
    active: boolean("active").notNull().default(true),
    ...stamps,
  },
  (t) => [primaryKey({ columns: [t.studentId, t.facilityId] })],
);

/** Fee settings: one row (id 'main'). The SMS API key is never stored here. */
export const feeSettings = pgTable(
  "fee_settings",
  {
    id: text("id").primaryKey(),
    graceDays: integer("grace_days").notNull().default(5),
    smsProvider: text("sms_provider").notNull().default("Not connected"),
    smsSenderId: text("sms_sender_id").notNull().default("ROOH"),
    smsApiUrl: text("sms_api_url").notNull().default(""),
    dueTemplate: text("due_template").notNull(),
    smsProfiles: jsonb("sms_profiles").notNull().default({}),
    updatedBy: text("updated_by"),
    ...stamps,
  },
  (t) => [check("fee_settings_grace_ck", sql`${t.graceDays} between 0 and 90`)],
);

export const feeConcessions = pgTable(
  "fee_concessions",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id").notNull(),
    discountType: text("discount_type").notNull(),
    applicableFor: text("applicable_for").notNull(),
    mode: text("mode").notNull(),
    value: numeric("value", { precision: 12, scale: 2 }).notNull(),
    reason: text("reason").notNull().default(""),
    status: text("status").notNull().default("Pending"),
    createdOn: date("created_on").notNull(),
    decidedOn: date("decided_on"),
    recommendedBy: text("recommended_by").references(() => employees.employeeId),
    decidedBy: text("decided_by").references(() => employees.employeeId),
    archived: boolean("archived").notNull().default(false),
    ...stamps,
  },
  (t) => [
    index("fee_concessions_student_idx").on(t.studentId),
    check("fee_concessions_mode_ck", sql`${t.mode} in ('%','Fixed')`),
    check("fee_concessions_value_ck", sql`${t.value} > 0`),
    check("fee_concessions_status_ck", sql`${t.status} in ('Pending','Approved','Rejected')`),
  ],
);

/** One fee receipt. Money posts to finance_ledger only when another person approves it. */
export const feeReceipts = pgTable(
  "fee_receipts",
  {
    id: text("id").primaryKey(),
    // Client key for one attempt. A repeat with the same key returns the first receipt, never a second one.
    idempotencyKey: text("idempotency_key").unique(),
    receiptNo: text("receipt_no").notNull().unique(),
    studentId: text("student_id").notNull(),
    day: date("day").notNull(),
    mode: text("mode").notNull(),
    reference: text("reference").notNull().default(""),
    total: numeric("total", { precision: 12, scale: 2 }).notNull(),
    collectedBy: text("collected_by")
      .notNull()
      .references(() => employees.employeeId),
    collectedByName: text("collected_by_name").notNull(),
    status: text("status").notNull().default("Pending"),
    decidedBy: text("decided_by").references(() => employees.employeeId),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    note: text("note").notNull().default(""),
    ...stamps,
  },
  (t) => [
    index("fee_receipts_student_idx").on(t.studentId),
    check("fee_receipts_total_ck", sql`${t.total} > 0`),
    check("fee_receipts_mode_ck", sql`${t.mode} in ('Cash','Bank','bKash','Nagad','Other')`),
    check("fee_receipts_status_ck", sql`${t.status} in ('Pending','Approved','Rejected')`),
  ],
);

/** The invoices one receipt pays, with the amount. Insert-only. */
export const feeReceiptLines = pgTable(
  "fee_receipt_lines",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    paymentId: text("payment_id")
      .notNull()
      .references(() => feeReceipts.id),
    invoiceId: text("invoice_id")
      .notNull()
      .references(() => feeCharges.id),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  },
  (t) => [
    uniqueIndex("fee_receipt_lines_uq").on(t.paymentId, t.invoiceId),
    index("fee_receipt_lines_invoice_idx").on(t.invoiceId),
    check("fee_receipt_lines_amount_ck", sql`${t.amount} > 0`),
  ],
);

/** Append-only audit trail for every sensitive action. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    actorId: text("actor_id"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    details: jsonb("details").notNull().default({}),
    ip: text("ip"),
  },
  (t) => [index("audit_log_entity_idx").on(t.entity, t.entityId)],
);

/**
 * A departmental budget plan. Lines are kept as one jsonb list on the row, so a draft can be edited
 * without deleting anything. Status moves once: Draft → Submitted → Approved | Rejected.
 */
export const budgets = pgTable(
  "budgets",
  {
    id: text("id").primaryKey(),
    program: text("program").notNull(),
    guests: integer("guests").notNull().default(0),
    campus: text("campus").notNull().default(""),
    day: date("day").notNull(),
    lines: jsonb("lines").notNull(),
    status: text("status").notNull().default("Draft"),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    decidedBy: text("decided_by").references(() => employees.employeeId),
    idempotencyKey: text("idempotency_key").unique(),
    ...stamps,
  },
  (t) => [
    check("budgets_status_ck", sql`${t.status} in ('Draft','Submitted','Approved','Rejected')`),
    check("budgets_guests_ck", sql`${t.guests} >= 0`),
  ],
);

/** Student exit requests. Approval moves the student to Alumni; the row itself is never deleted. */
export const studentExits = pgTable(
  "student_exits",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    exitDate: date("exit_date").notNull(),
    reason: text("reason").notNull(),
    feedback: text("feedback").notNull().default(""),
    status: text("status").notNull().default("Pending"),
    requestedBy: text("requested_by")
      .notNull()
      .references(() => employees.employeeId),
    decidedBy: text("decided_by").references(() => employees.employeeId),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    check("student_exits_status_ck", sql`${t.status} in ('Pending','Approved','Rejected')`),
    uniqueIndex("student_exits_one_pending")
      .on(t.studentId)
      .where(sql`${t.status} = 'Pending'`),
  ],
);

/** Transfer certificate requests. A certificate number is issued only on approval and never reused. */
export const tcRequests = pgTable(
  "tc_requests",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    reason: text("reason").notNull(),
    status: text("status").notNull().default("Pending"),
    requestedOn: date("requested_on").notNull(),
    certNo: text("cert_no"),
    issuedOn: date("issued_on"),
    requestedBy: text("requested_by")
      .notNull()
      .references(() => employees.employeeId),
    decidedBy: text("decided_by").references(() => employees.employeeId),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    check("tc_requests_status_ck", sql`${t.status} in ('Pending','Approved','Rejected')`),
    uniqueIndex("tc_requests_cert_no_uq").on(t.certNo),
    uniqueIndex("tc_requests_one_pending")
      .on(t.studentId)
      .where(sql`${t.status} = 'Pending'`),
  ],
);

/** Discipline and incident notes on a student. File metadata only; the file itself is not stored here. */
export const studentIncidents = pgTable(
  "student_incidents",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    incidentDate: date("incident_date").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    action: text("action").notNull().default(""),
    file: jsonb("file"),
    recordedBy: text("recorded_by")
      .notNull()
      .references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [index("student_incidents_student_idx").on(t.studentId)],
);

/** School houses. A new house waits for approval; a house with students cannot be removed. */
export const schoolHouses = pgTable(
  "school_houses",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    approved: boolean("approved").notNull().default(false),
    archived: boolean("archived").notNull().default(false),
    ...stamps,
  },
  (t) => [uniqueIndex("school_houses_name_uq").on(sql`lower(${t.name})`)],
);

/** Sold admission forms, keyed by the printed form number (case-insensitive unique). */
export const soldForms = pgTable(
  "sold_forms",
  {
    formNo: text("form_no").primaryKey(),
    branchId: text("branch_id")
      .notNull()
      .references(() => branches.id),
    soldDate: date("sold_date").notNull(),
    price: numeric("price", { precision: 12, scale: 2 }).notNull(),
    paymentMode: text("payment_mode").notNull(),
    record: jsonb("record").notNull(),
    soldBy: text("sold_by")
      .notNull()
      .references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    uniqueIndex("sold_forms_formno_ci_uq").on(sql`lower(${t.formNo})`),
    check("sold_forms_price_ck", sql`${t.price} >= 0`),
  ],
);

/** The certificate wording and signatures. One row, id 'main'. */
export const certSettings = pgTable("cert_settings", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  sign1: text("sign1").notNull(),
  sign2: text("sign2").notNull(),
  updatedBy: text("updated_by").references(() => employees.employeeId),
  ...stamps,
});

// ---------- B6 exams: configuration, class performance, behaviour, publication, eligibility, passes ----------

/** Marks split for one class and subject (exam, CT, CW, HW). Each row must total 100. */
export const examWeights = pgTable(
  "exam_weights",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    className: text("class_name").notNull(),
    subject: text("subject").notNull(),
    exam: integer("exam").notNull(),
    ct: integer("ct").notNull(),
    cw: integer("cw").notNull(),
    hw: integer("hw").notNull(),
    updatedBy: text("updated_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    uniqueIndex("exam_weights_class_subject_uq").on(t.className, t.subject),
    check("exam_weights_total_ck", sql`${t.exam} + ${t.ct} + ${t.cw} + ${t.hw} = 100`),
    check(
      "exam_weights_parts_ck",
      sql`${t.exam} >= 0 and ${t.ct} >= 0 and ${t.cw} >= 0 and ${t.hw} >= 0`,
    ),
  ],
);

/**
 * Grade scale. scope '' is the default scale; any other value is a class name.
 * A new scale never deletes the old one: old rows get active = false.
 */
export const examGradeBands = pgTable(
  "exam_grade_bands",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    scope: text("scope").notNull().default(""),
    grade: text("grade").notNull(),
    minMark: numeric("min_mark", { precision: 5, scale: 2 }).notNull(),
    maxMark: numeric("max_mark", { precision: 5, scale: 2 }).notNull(),
    point: numeric("point", { precision: 3, scale: 2 }).notNull(),
    remark: text("remark"),
    active: boolean("active").notNull().default(true),
    updatedBy: text("updated_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    uniqueIndex("exam_grade_bands_active_grade_uq")
      .on(t.scope, t.grade)
      .where(sql`${t.active}`),
    check(
      "exam_grade_bands_range_ck",
      sql`${t.minMark} >= 0 and ${t.maxMark} <= 100 and ${t.minMark} <= ${t.maxMark}`,
    ),
    check("exam_grade_bands_point_ck", sql`${t.point} >= 0`),
  ],
);

/** Class-performance marks (out of 10) for one subject, per student. */
export const examClassPerf = pgTable(
  "exam_class_perf",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    term: text("term").notNull(),
    className: text("class_name").notNull(),
    section: text("section").notNull(),
    subject: text("subject").notNull(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    marks: numeric("marks", { precision: 4, scale: 2 }).notNull(),
    enteredBy: text("entered_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    uniqueIndex("exam_class_perf_uq").on(t.term, t.studentId, t.className, t.subject),
    check("exam_class_perf_range_ck", sql`${t.marks} >= 0 and ${t.marks} <= 10`),
  ],
);

/** Behaviour ratings for one student and term (report card). */
export const studentBehaviour = pgTable(
  "student_behaviour",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    term: text("term").notNull(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    /** Class and section the student was in when rated. Null only for rows with no known class. */
    className: text("class_name"),
    section: text("section"),
    punctuality: text("punctuality").notNull().default(""),
    behavior: text("behavior").notNull().default(""),
    cleanliness: text("cleanliness").notNull().default(""),
    handwriting: text("handwriting").notNull().default(""),
    comments: text("comments").notNull().default(""),
    updatedBy: text("updated_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => {
    const rating = (c: typeof t.punctuality) =>
      sql`${c} in ('', 'Excellent', 'Very Good', 'Good', 'Needs Improvement')`;
    return [
      uniqueIndex("student_behaviour_uq").on(t.term, t.studentId, t.className),
      check("student_behaviour_punctuality_ck", rating(t.punctuality)),
      check("student_behaviour_behavior_ck", rating(t.behavior)),
      check("student_behaviour_cleanliness_ck", rating(t.cleanliness)),
      check("student_behaviour_handwriting_ck", rating(t.handwriting)),
    ];
  },
);

/** Whether a term's results for one class and section are published to guardians. */
export const examPublications = pgTable(
  "exam_publications",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    term: text("term").notNull(),
    className: text("class_name").notNull(),
    section: text("section").notNull(),
    published: boolean("published").notNull().default(false),
    updatedBy: text("updated_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [uniqueIndex("exam_publications_uq").on(t.term, t.className, t.section)],
);

/** Term eligibility decision per student. */
export const examEligibility = pgTable(
  "exam_eligibility",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    term: text("term").notNull(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    status: text("status").notNull(),
    decidedBy: text("decided_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    uniqueIndex("exam_eligibility_uq").on(t.term, t.studentId),
    check("exam_eligibility_status_ck", sql`${t.status} in ('Pending', 'Approved', 'Rejected')`),
  ],
);

/** Temporary exam pass (sit even when not eligible). The requester can never decide their own pass. */
export const tempPasses = pgTable(
  "temp_passes",
  {
    id: text("id").primaryKey(),
    term: text("term").notNull(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    exam: text("exam").notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    status: text("status").notNull().default("Pending"),
    requestedBy: text("requested_by")
      .notNull()
      .references(() => employees.employeeId),
    decidedBy: text("decided_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    uniqueIndex("temp_passes_open_uq")
      .on(t.studentId, t.term)
      .where(sql`${t.status} <> 'Rejected'`),
    check("temp_passes_dates_ck", sql`${t.endDate} >= ${t.startDate}`),
    check("temp_passes_status_ck", sql`${t.status} in ('Pending', 'Approved', 'Rejected')`),
    check(
      "temp_passes_maker_not_checker_ck",
      sql`${t.decidedBy} is null or ${t.decidedBy} <> ${t.requestedBy}`,
    ),
  ],
);

/** Exam timetable entries per class. The attached file is not stored yet (see status file). */
export const examSchedules = pgTable("exam_schedules", {
  id: text("id").primaryKey(),
  examType: text("exam_type").notNull(),
  className: text("class_name").notNull(),
  title: text("title").notNull(),
  /** Removing a timetable entry archives it; the row is kept. */
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  /** Routine file (PDF or image, at most 2 MB), base64 text. Null when the entry has no file. */
  fileName: text("file_name"),
  fileType: text("file_type"),
  fileSize: integer("file_size"),
  fileData: text("file_data"),
  addedBy: text("added_by").references(() => employees.employeeId),
  ...stamps,
});

/** Coursework (Home Work, Class Work, Class Test, Term Project). Marks are kept per Student ID. */
export const academicTasks = pgTable(
  "academic_tasks",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    term: text("term").notNull(),
    taskDate: date("task_date").notNull(),
    className: text("class_name").notNull(),
    section: text("section").notNull(),
    subject: text("subject").notNull(),
    title: text("title").notNull(),
    details: text("details").notNull().default(""),
    fullMarks: integer("full_marks").notNull(),
    marks: jsonb("marks").notNull().default({}),
    /** Removing a task archives it; its marks are kept. */
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    addedBy: text("added_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    index("academic_tasks_class_idx").on(t.term, t.className, t.section),
    check(
      "academic_tasks_kind_ck",
      sql`${t.kind} in ('Home Work', 'Class Work', 'Class Test', 'Term Project')`,
    ),
    check("academic_tasks_term_ck", sql`${t.term} in ('Mid Term', 'Final Term')`),
    check("academic_tasks_full_ck", sql`${t.fullMarks} > 0`),
  ],
);

/** Monthly report period for one class and section. Removing archives it. */
export const examMonthlyReports = pgTable(
  "exam_monthly_reports",
  {
    id: text("id").primaryKey(),
    term: text("term").notNull(),
    className: text("class_name").notNull(),
    section: text("section").notNull(),
    fromDate: date("from_date").notNull(),
    toDate: date("to_date").notNull(),
    published: boolean("published").notNull().default(false),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    addedBy: text("added_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    uniqueIndex("exam_monthly_period_uq")
      .on(t.term, t.className, t.section, t.fromDate, t.toDate)
      .where(sql`${t.archivedAt} is null`),
    check("exam_monthly_dates_ck", sql`${t.toDate} >= ${t.fromDate}`),
  ],
);

/** Promotion record per Student ID and destination session; the student's class moves in the same transaction. */
export const examPromotions = pgTable(
  "exam_promotions",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    promotionType: text("promotion_type").notNull(),
    fromSession: text("from_session").notNull(),
    fromClass: text("from_class").notNull(),
    fromSection: text("from_section").notNull(),
    toSession: text("to_session").notNull(),
    toClass: text("to_class").notNull(),
    toSection: text("to_section").notNull(),
    decidedBy: text("decided_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    uniqueIndex("exam_promotions_student_session_uq").on(t.studentId, t.toSession),
    check(
      "exam_promotions_type_ck",
      sql`${t.promotionType} in ('Passed', 'Failed', 'Conditional')`,
    ),
  ],
);

/**
 * One salary sheet per month ("YYYY-MM"). HR sends the sheet (status Waiting, rows frozen); only the
 * Managing Director approves (Approved, final) or returns it to HR with a reason (Draft). Maker and
 * checker are different people by a database check, so a sheet can never be decided by its sender.
 */
export const payRuns = pgTable(
  "pay_runs",
  {
    month: text("month").primaryKey(),
    status: text("status").notNull().default("Draft"),
    rows: jsonb("rows").notNull().default([]),
    submittedBy: text("submitted_by").references(() => employees.employeeId),
    submittedOn: date("submitted_on"),
    approvedBy: text("approved_by").references(() => employees.employeeId),
    approvedOn: date("approved_on"),
    /** Oldest first: { by, on, reason } for every time the Managing Director sent the sheet back. */
    returns: jsonb("returns").notNull().default([]),
    ...stamps,
  },
  (t) => [
    check("pay_runs_month_ck", sql`${t.month} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    check("pay_runs_status_ck", sql`${t.status} in ('Draft','Waiting','Approved')`),
    check(
      "pay_runs_maker_checker_ck",
      sql`${t.status} <> 'Approved' or (${t.approvedBy} is not null and ${t.approvedBy} <> ${t.submittedBy})`,
    ),
  ],
);

/**
 * Weekly lesson plan per class and subject. A teacher sends it; the approver (another staff member)
 * approves or returns it. The database check keeps sender and decider different people.
 */
export const academicLessonPlans = pgTable(
  "academic_lesson_plans",
  {
    id: text("id").primaryKey(),
    term: text("term").notNull(),
    className: text("class_name").notNull(),
    subject: text("subject").notNull(),
    week: text("week").notNull(),
    chapter: text("chapter").notNull(),
    topic: text("topic").notNull(),
    lesson: text("lesson").notNull().default(""),
    duration: text("duration").notNull().default(""),
    status: text("status").notNull().default("Pending"),
    submittedBy: text("submitted_by").references(() => employees.employeeId),
    submittedOn: date("submitted_on").notNull(),
    decidedBy: text("decided_by").references(() => employees.employeeId),
    decidedOn: date("decided_on"),
    /** Removing a plan archives it; it is never hard-deleted. */
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    index("academic_lesson_plans_class_idx").on(t.term, t.className, t.subject),
    check("academic_lesson_plans_term_ck", sql`${t.term} in ('Mid Term', 'Final Term')`),
    check(
      "academic_lesson_plans_status_ck",
      sql`${t.status} in ('Pending', 'Approved', 'Returned')`,
    ),
    check(
      "academic_lesson_plans_decided_ck",
      sql`${t.status} = 'Pending' or ${t.decidedBy} is not null`,
    ),
    check(
      "academic_lesson_plans_maker_checker_ck",
      sql`${t.decidedBy} is null or ${t.decidedBy} <> ${t.submittedBy}`,
    ),
  ],
);

/**
 * Daily diary note to guardians. A null student means the whole class. Homework and class work refer
 * to academic_tasks of the same class, checked by the server before saving.
 */
export const academicDiary = pgTable(
  "academic_diary",
  {
    id: text("id").primaryKey(),
    entryDate: date("entry_date").notNull(),
    term: text("term").notNull(),
    className: text("class_name").notNull(),
    section: text("section").notNull(),
    studentId: text("student_id").references(() => students.studentId),
    subject: text("subject").notNull(),
    homeworkId: text("homework_id").notNull().default(""),
    classworkId: text("classwork_id").notNull().default(""),
    note: text("note").notNull().default(""),
    addedBy: text("added_by").references(() => employees.employeeId),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    index("academic_diary_class_idx").on(t.className, t.section, t.entryDate),
    index("academic_diary_student_idx").on(t.studentId),
    check("academic_diary_term_ck", sql`${t.term} in ('Mid Term', 'Final Term')`),
  ],
);

/** Project group inside one class and section. A student can be in one group per subject. */
export const academicGroups = pgTable(
  "academic_groups",
  {
    id: text("id").primaryKey(),
    className: text("class_name").notNull(),
    section: text("section").notNull(),
    name: text("name").notNull(),
    subject: text("subject").notNull(),
    topic: text("topic").notNull().default(""),
    members: jsonb("members").notNull().default([]),
    addedBy: text("added_by").references(() => employees.employeeId),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    index("academic_groups_class_idx").on(t.className, t.section, t.subject),
    check("academic_groups_members_ck", sql`jsonb_typeof(${t.members}) = 'array'`),
  ],
);

/**
 * Pay profile per employee. The gross salary is never edited here: it changes only through an approved
 * salary change (salary_changes), so every change has a maker and a checker.
 */
export const payProfiles = pgTable(
  "pay_profiles",
  {
    employeeId: text("employee_id")
      .primaryKey()
      .references(() => employees.employeeId),
    gross: numeric("gross", { precision: 12, scale: 2 }).notNull().default("0"),
    basicPct: integer("basic_pct").notNull().default(60),
    allowance: numeric("allowance", { precision: 12, scale: 2 }).notNull().default("0"),
    lunch: numeric("lunch", { precision: 12, scale: 2 }).notNull().default("0"),
    loan: numeric("loan", { precision: 12, scale: 2 }).notNull().default("0"),
    otherDeduction: numeric("other_deduction", { precision: 12, scale: 2 }).notNull().default("0"),
    payType: text("pay_type").notNull().default("Bank Account"),
    bankName: text("bank_name").notNull().default(""),
    accountName: text("account_name").notNull().default(""),
    accountNo: text("account_no").notNull().default(""),
    branch: text("branch").notNull().default(""),
    gender: text("gender").notNull().default("Male"),
    fileNo: text("file_no").notNull().default(""),
    title: text("title").notNull().default(""),
    updatedBy: text("updated_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    check("pay_profiles_basic_ck", sql`${t.basicPct} between 0 and 100`),
    check("pay_profiles_gross_ck", sql`${t.gross} >= 0`),
    check(
      "pay_profiles_money_ck",
      sql`${t.allowance} >= 0 and ${t.lunch} >= 0 and ${t.loan} >= 0 and ${t.otherDeduction} >= 0`,
    ),
    check("pay_profiles_pay_type_ck", sql`${t.payType} in ('Bank Account','Cash')`),
    check("pay_profiles_gender_ck", sql`${t.gender} in ('Male','Female')`),
  ],
);

/**
 * A salary change: first salary, raise or cut. The maker proposes it; another staff member decides.
 * An approved change counts from its start month (`month`); months already submitted become arrears.
 * pay_profiles.gross stays the salary from before any approved change. One Pending change per employee.
 */
export const salaryChanges = pgTable(
  "salary_changes",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.employeeId),
    previous: numeric("previous", { precision: 12, scale: 2 }).notNull(),
    increment: numeric("increment", { precision: 12, scale: 2 }).notNull(),
    next: numeric("next", { precision: 12, scale: 2 }).notNull(),
    month: text("month").notNull(),
    status: text("status").notNull().default("Pending"),
    createdBy: text("created_by")
      .notNull()
      .references(() => employees.employeeId),
    decidedBy: text("decided_by").references(() => employees.employeeId),
    decidedOn: date("decided_on"),
    /** What an approval still owes for months already submitted: [{ month, pay, tax }]. */
    arrears: jsonb("arrears").notNull().default([]),
    /** The month whose salary sheet paid the arrears. */
    arrearsPaidIn: text("arrears_paid_in"),
    /** The final settlement took the arrears over, because no salary sheet follows them. */
    arrearsSettled: boolean("arrears_settled").notNull().default(false),
    ...stamps,
  },
  (t) => [
    check("salary_changes_month_ck", sql`${t.month} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    check("salary_changes_status_ck", sql`${t.status} in ('Pending','Approved','Rejected')`),
    check(
      "salary_changes_next_ck",
      sql`${t.next} >= 0 and ${t.next} = ${t.previous} + ${t.increment}`,
    ),
    check(
      "salary_changes_maker_checker_ck",
      sql`${t.status} = 'Pending' or (${t.decidedBy} is not null and ${t.decidedBy} <> ${t.createdBy})`,
    ),
    index("salary_changes_employee_idx").on(t.employeeId, t.status),
    uniqueIndex("salary_changes_one_pending_uq")
      .on(t.employeeId)
      .where(sql`${t.status} = 'Pending'`),
  ],
);

/** Per employee and month: overtime hours, festival bonus and the manual adjustment on the sheet. */
export const payrollMonthInputs = pgTable(
  "payroll_month_inputs",
  {
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.employeeId),
    month: text("month").notNull(),
    overtimeHours: numeric("overtime_hours", { precision: 6, scale: 2 }).notNull().default("0"),
    festival: numeric("festival", { precision: 12, scale: 2 }).notNull().default("0"),
    adjustmentAdd: numeric("adjustment_add", { precision: 12, scale: 2 }).notNull().default("0"),
    adjustmentDeduct: numeric("adjustment_deduct", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    adjustmentNote: text("adjustment_note").notNull().default(""),
    updatedBy: text("updated_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    primaryKey({ columns: [t.employeeId, t.month] }),
    check("payroll_month_inputs_month_ck", sql`${t.month} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    check(
      "payroll_month_inputs_amounts_ck",
      sql`${t.overtimeHours} >= 0 and ${t.festival} >= 0 and ${t.adjustmentAdd} >= 0 and ${t.adjustmentDeduct} >= 0`,
    ),
  ],
);

/** Daily check-in and check-out of an employee. One row per employee and day. */
export const staffCheckins = pgTable(
  "staff_checkins",
  {
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.employeeId),
    day: date("day").notNull(),
    inTime: text("in_time"),
    outTime: text("out_time"),
    /** HR's correction of the day (an empty in time marks it absent). The check-in times stay as recorded. */
    manualIn: text("manual_in"),
    manualOut: text("manual_out"),
    correctedBy: text("corrected_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    primaryKey({ columns: [t.employeeId, t.day] }),
    check(
      "staff_checkins_manual_ck",
      sql`(${t.manualIn} is null or ${t.manualIn} ~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$') and (${t.manualOut} is null or ${t.manualOut} ~ '^(([01][0-9]|2[0-3]):[0-5][0-9])?$')`,
    ),
    check(
      "staff_checkins_time_ck",
      sql`(${t.inTime} is null or ${t.inTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') and (${t.outTime} is null or ${t.outTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')`,
    ),
  ],
);

/**
 * Leave request. The applicant cannot decide it; the database check keeps the two people different.
 * Status moves only from Pending.
 */
export const leaveRequests = pgTable(
  "leave_requests",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.employeeId),
    type: text("type").notNull(),
    fromDay: date("from_day").notNull(),
    toDay: date("to_day").notNull(),
    days: integer("days").notNull(),
    reason: text("reason").notNull().default(""),
    contact: text("contact").notNull().default(""),
    status: text("status").notNull().default("Pending"),
    appliedOn: date("applied_on").notNull(),
    decidedBy: text("decided_by").references(() => employees.employeeId),
    decidedOn: date("decided_on"),
    ...stamps,
  },
  (t) => [
    check("leave_requests_days_ck", sql`${t.days} >= 1 and ${t.toDay} >= ${t.fromDay}`),
    check(
      "leave_requests_status_ck",
      sql`${t.status} in ('Pending','Approved','Rejected','Cancelled')`,
    ),
    check(
      "leave_requests_maker_checker_ck",
      sql`${t.status} in ('Pending','Cancelled') or (${t.decidedBy} is not null and ${t.decidedBy} <> ${t.employeeId})`,
    ),
    index("leave_requests_employee_idx").on(t.employeeId, t.fromDay),
  ],
);

/** Resignation. The employee cannot approve their own resignation (same rule as leave). */
export const resignations = pgTable(
  "resignations",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.employeeId),
    lastDay: date("last_day").notNull(),
    createdOn: date("created_on").notNull(),
    reason: text("reason").notNull().default(""),
    approverId: text("approver_id")
      .notNull()
      .references(() => employees.employeeId),
    status: text("status").notNull().default("Pending"),
    decidedBy: text("decided_by").references(() => employees.employeeId),
    clearance: jsonb("clearance").notNull().default({}),
    /** Who filed it: the employee, or HR for them. The filer cannot decide it. */
    createdBy: text("created_by").references(() => employees.employeeId),
    /** Final settlement: { payable, deduction, note, settledOn, settledBy }. Saved once. */
    settlement: jsonb("settlement"),
    ...stamps,
  },
  (t) => [
    uniqueIndex("resignations_one_pending_uq")
      .on(t.employeeId)
      .where(sql`${t.status} = 'Pending'`),
    check("resignations_status_ck", sql`${t.status} in ('Pending','Approved','Rejected')`),
    check(
      "resignations_maker_checker_ck",
      sql`${t.status} = 'Pending' or (${t.decidedBy} is not null and ${t.decidedBy} <> ${t.employeeId})`,
    ),
  ],
);

/** Letters issued to staff (appointment, NOC, experience, and so on). Append-only. */
export const staffLetters = pgTable(
  "staff_letters",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.employeeId),
    kind: text("kind").notNull(),
    day: date("day").notNull(),
    startDay: date("start_day"),
    body: text("body").notNull().default(""),
    createdBy: text("created_by")
      .notNull()
      .references(() => employees.employeeId),
    /** A withdrawn letter is hidden from the screens and kept here. */
    removedAt: timestamp("removed_at", { withTimezone: true }),
    removedBy: text("removed_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [index("staff_letters_employee_idx").on(t.employeeId, t.day)],
);

/** Exit interview of a leaving employee. Append-only; rating 1 to 5. */
export const exitInterviews = pgTable(
  "exit_interviews",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.employeeId),
    day: date("day").notNull(),
    reasons: jsonb("reasons").notNull().default([]),
    strongest: text("strongest").notNull().default(""),
    improve: text("improve").notNull().default(""),
    supervisor: text("supervisor").notNull().default(""),
    rating: integer("rating").notNull(),
    recordedBy: text("recorded_by")
      .notNull()
      .references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    check("exit_interviews_rating_ck", sql`${t.rating} between 1 and 5`),
    check("exit_interviews_reasons_ck", sql`jsonb_typeof(${t.reasons}) = 'array'`),
  ],
);

/** HR titles, designations and departments. Removing one sets removed_at; nothing is deleted. */
export const hrListItems = pgTable(
  "hr_list_items",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    name: text("name").notNull(),
    /** Departments only: "Academic", "Admin" or "Support Staff". */
    type: text("type"),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    removedBy: text("removed_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    check("hr_list_items_kind_ck", sql`${t.kind} in ('titles','designations','departments')`),
    check("hr_list_items_type_ck", sql`(${t.kind} = 'departments') = (${t.type} is not null)`),
    uniqueIndex("hr_list_items_live_uq")
      .on(t.kind, sql`lower(${t.name})`)
      .where(sql`${t.removedAt} is null`),
  ],
);

/** The payroll rules (one row): income tax, overtime rate and the late rule. No row means the defaults. */
export const payrollSettings = pgTable(
  "payroll_settings",
  {
    id: text("id").primaryKey(),
    exemptPct: numeric("exempt_pct", { precision: 5, scale: 2 }).notNull(),
    maleThreshold: numeric("male_threshold", { precision: 14, scale: 2 }).notNull(),
    femaleThreshold: numeric("female_threshold", { precision: 14, scale: 2 }).notNull(),
    ratePct: numeric("rate_pct", { precision: 5, scale: 2 }).notNull(),
    otRate: numeric("ot_rate", { precision: 12, scale: 2 }).notNull(),
    lateRule: integer("late_rule").notNull(),
    updatedBy: text("updated_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    check("payroll_settings_one_row_ck", sql`${t.id} = 'current'`),
    check("payroll_settings_late_rule_ck", sql`${t.lateRule} between 1 and 10`),
  ],
);

// ---------------------------------------------------------------------------
// Canteen wallet and stock (Batch 2). Money is numeric(12,2). Stock and wallet balance may never go
// negative: each is checked by the database, and the server locks the row before changing it.
// Ledger, stock moves and sale lines are append-only (guards in drizzle/0029_b7_canteen.sql).
// ---------------------------------------------------------------------------

/** Menu item and its on-hand stock. `stock` only changes through canteen_stock_moves. */
export const canteenItems = pgTable(
  "canteen_items",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    category: text("category").notNull(),
    price: numeric("price", { precision: 12, scale: 2 }).notNull(),
    cost: numeric("cost", { precision: 12, scale: 2 }).notNull(),
    stock: integer("stock").notNull().default(0),
    reorder: integer("reorder").notNull().default(0),
    allergens: text("allergens").notNull().default(""),
    active: boolean("active").notNull().default(true),
    ...stamps,
  },
  (t) => [
    uniqueIndex("canteen_items_name_uq").on(sql`lower(${t.name})`),
    check("canteen_items_price_ck", sql`${t.price} > 0`),
    check("canteen_items_cost_ck", sql`${t.cost} >= 0`),
    check("canteen_items_stock_ck", sql`${t.stock} >= 0`),
    check("canteen_items_reorder_ck", sql`${t.reorder} >= 0`),
  ],
);

/**
 * One cashier's cash drawer, from opening float to counted cash. At most one open shift per cashier.
 * Expected cash is computed by the server at close. A closed shift's figures never change and no
 * shift is deleted (guards in the migration); only the settlement columns move afterwards.
 */
export const canteenShifts = pgTable(
  "canteen_shifts",
  {
    id: text("id").primaryKey(),
    cashierId: text("cashier_id")
      .notNull()
      .references(() => employees.employeeId),
    opening: numeric("opening", { precision: 12, scale: 2 }).notNull(),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
    openKey: text("open_key").notNull().unique(),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    counted: numeric("counted", { precision: 12, scale: 2 }),
    expected: numeric("expected", { precision: 12, scale: 2 }),
    difference: numeric("difference", { precision: 12, scale: 2 }),
    note: text("note").notNull().default(""),
    closeKey: text("close_key").unique(),
    // None until the cash is handed to Accounts; then follows that money entry's decision.
    settlementStatus: text("settlement_status").notNull().default("None"),
    settlementRef: text("settlement_ref").references(() => moneyEntries.id),
    settlementKey: text("settlement_key"),
    ...stamps,
  },
  (t) => [
    uniqueIndex("canteen_shifts_one_open_uq")
      .on(t.cashierId)
      .where(sql`${t.closedAt} is null`),
    index("canteen_shifts_settlement_ref_idx").on(t.settlementRef),
    check("canteen_shifts_opening_ck", sql`${t.opening} >= 0`),
    check(
      "canteen_shifts_closed_ck",
      sql`(${t.closedAt} is null and ${t.counted} is null and ${t.expected} is null and ${t.difference} is null) or (${t.closedAt} is not null and ${t.counted} is not null and ${t.difference} is not null and ${t.counted} >= 0 and ${t.expected} is not null and ${t.difference} = ${t.counted} - ${t.expected})`,
    ),
    check("canteen_shifts_note_ck", sql`coalesce(${t.difference}, 0) = 0 or ${t.note} <> ''`),
    check(
      "canteen_shifts_settlement_ck",
      sql`${t.settlementStatus} in ('None','Pending','Approved','Rejected') and ((${t.settlementStatus} = 'None') = (${t.settlementRef} is null)) and (${t.settlementStatus} = 'None' or ${t.closedAt} is not null)`,
    ),
  ],
);

/** Prepaid wallet per person (Student ID or Employee ID). `balance` is a liability, never food revenue. */
export const canteenWallets = pgTable(
  "canteen_wallets",
  {
    personId: text("person_id").primaryKey(),
    studentId: text("student_id"),
    balance: numeric("balance", { precision: 12, scale: 2 }).notNull().default("0"),
    frozen: boolean("frozen").notNull().default(false),
    dailyLimit: numeric("daily_limit", { precision: 12, scale: 2 }).notNull().default("0"),
    blockedItems: jsonb("blocked_items").notNull().default([]),
    ...stamps,
  },
  (t) => [
    check("canteen_wallets_balance_ck", sql`${t.balance} >= 0`),
    check("canteen_wallets_limit_ck", sql`${t.dailyLimit} >= 0`),
  ],
);

/** Wallet ledger. Recharge adds, Purchase subtracts, Refund adds back. Append-only. */
export const canteenWalletEntries = pgTable(
  "canteen_wallet_entries",
  {
    id: text("id").primaryKey(),
    personId: text("person_id").notNull(),
    kind: text("kind").notNull(),
    amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
    ref: text("ref").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    // The cash drawer this belongs to. Empty only for rows written before shifts were on the server.
    shiftId: text("shift_id").references(() => canteenShifts.id),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("canteen_wallet_entries_person_idx").on(t.personId),
    check("canteen_wallet_entries_kind_ck", sql`${t.kind} in ('Recharge','Purchase','Refund')`),
    check(
      "canteen_wallet_entries_sign_ck",
      sql`(${t.kind} = 'Purchase' and ${t.amount} < 0) or (${t.kind} <> 'Purchase' and ${t.amount} > 0)`,
    ),
    uniqueIndex("canteen_wallet_recharge_ref_uq")
      .on(sql`lower(${t.ref})`)
      .where(sql`${t.kind} = 'Recharge'`),
  ],
);

/** A checkout. `idempotencyKey` is unique, so a double click or retry cannot create a second sale. */
export const canteenSales = pgTable(
  "canteen_sales",
  {
    id: text("id").primaryKey(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    day: date("day").notNull(),
    personId: text("person_id").notNull().default(""),
    studentId: text("student_id"),
    mode: text("mode").notNull(),
    total: numeric("total", { precision: 12, scale: 2 }).notNull(),
    tendered: numeric("tendered", { precision: 12, scale: 2 }).notNull(),
    change: numeric("change", { precision: 12, scale: 2 }).notNull().default("0"),
    refunded: boolean("refunded").notNull().default(false),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    // The cash drawer this belongs to. Empty only for rows written before shifts were on the server.
    shiftId: text("shift_id").references(() => canteenShifts.id),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("canteen_sales_person_day_idx").on(t.personId, t.day),
    check("canteen_sales_mode_ck", sql`${t.mode} in ('Cash','Wallet')`),
    check("canteen_sales_total_ck", sql`${t.total} > 0`),
    check("canteen_sales_tendered_ck", sql`${t.tendered} >= ${t.total} and ${t.change} >= 0`),
  ],
);

/** The items of one sale, with the price and cost at the moment of sale. Append-only. */
export const canteenSaleLines = pgTable(
  "canteen_sale_lines",
  {
    saleId: text("sale_id")
      .notNull()
      .references(() => canteenSales.id),
    itemId: text("item_id")
      .notNull()
      .references(() => canteenItems.id),
    name: text("name").notNull(),
    qty: integer("qty").notNull(),
    price: numeric("price", { precision: 12, scale: 2 }).notNull(),
    cost: numeric("cost", { precision: 12, scale: 2 }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.saleId, t.itemId] }),
    check("canteen_sale_lines_qty_ck", sql`${t.qty} > 0`),
  ],
);

/** Every change to stock, with its reason. Append-only; stock on canteen_items must equal the sum. */
export const canteenStockMoves = pgTable(
  "canteen_stock_moves",
  {
    id: text("id").primaryKey(),
    itemId: text("item_id")
      .notNull()
      .references(() => canteenItems.id),
    qty: integer("qty").notNull(),
    kind: text("kind").notNull(),
    ref: text("ref").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "canteen_stock_moves_kind_ck",
      sql`${t.kind} in ('Receive','Waste','Count','Sale','Refund')`,
    ),
  ],
);

/**
 * A refund request on one sale. The requester can never decide it (maker ≠ checker, also checked
 * by the database). Only one open or approved refund per sale.
 */
export const canteenRefunds = pgTable(
  "canteen_refunds",
  {
    id: text("id").primaryKey(),
    saleId: text("sale_id")
      .notNull()
      .references(() => canteenSales.id),
    reason: text("reason").notNull(),
    restock: boolean("restock").notNull(),
    status: text("status").notNull().default("Pending"),
    requestedBy: text("requested_by")
      .notNull()
      .references(() => employees.employeeId),
    decidedBy: text("decided_by").references(() => employees.employeeId),
    // The cash drawer this belongs to. Empty only for rows written before shifts were on the server.
    shiftId: text("shift_id").references(() => canteenShifts.id),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("canteen_refunds_open_sale_uq")
      .on(t.saleId)
      .where(sql`${t.status} <> 'Rejected'`),
    check("canteen_refunds_status_ck", sql`${t.status} in ('Pending','Approved','Rejected')`),
    check(
      "canteen_refunds_decided_ck",
      sql`(${t.status} = 'Pending' and ${t.decidedBy} is null) or (${t.status} <> 'Pending' and ${t.decidedBy} is not null)`,
    ),
    check(
      "canteen_refunds_maker_checker_ck",
      sql`${t.decidedBy} is null or ${t.decidedBy} <> ${t.requestedBy}`,
    ),
  ],
);

// ---------- B7 batch 3: store, deals and procurement (server) ----------
// Stock never goes below zero (CHECK). Money impacts go to money_entries as Pending only and are
// approved by Finance. Lines, payments and stock moves are append-only. Rules: src/lib/ops.server.ts.

/** A removed store record is archived, never deleted, so old bills keep their names. */
const opsArchive = {
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  archivedBy: text("archived_by"),
};

export const opsParties = pgTable(
  "ops_parties",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(), // Customer | Vendor
    name: text("name").notNull(),
    mobile: text("mobile").notNull(),
    address: text("address").notNull().default(""),
    email: text("email").notNull().default(""),
    deliveryAddress: text("delivery_address").notNull().default(""),
    whatsapp: text("whatsapp").notNull().default(""),
    district: text("district").notNull().default(""),
    policeStation: text("police_station").notNull().default(""),
    notes: text("notes").notNull().default(""),
    ...opsArchive,
    ...stamps,
  },
  (t) => [
    check("ops_parties_kind_ck", sql`${t.kind} in ('Customer','Vendor')`),
    check("ops_parties_mobile_ck", sql`${t.mobile} ~ '^01[0-9]{9}$'`),
    uniqueIndex("ops_parties_kind_mobile_uq")
      .on(t.kind, t.mobile)
      .where(sql`${t.archivedAt} is null`),
  ],
);

export const opsSuppliers = pgTable(
  "ops_suppliers",
  {
    id: text("id").primaryKey(),
    category: text("category").notNull().default(""),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    email: text("email").notNull().default(""),
    location: text("location").notNull().default(""),
    poc: text("poc").notNull().default(""),
    pocPhone: text("poc_phone").notNull().default(""),
    ...opsArchive,
    ...stamps,
  },
  (t) => [
    check("ops_suppliers_phone_ck", sql`${t.phone} ~ '^01[0-9]{9}$'`),
    uniqueIndex("ops_suppliers_name_uq")
      .on(sql`lower(${t.name})`)
      .where(sql`${t.archivedAt} is null`),
  ],
);

export const opsProducts = pgTable(
  "ops_products",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    qty: integer("qty").notNull().default(0),
    buy: numeric("buy", { precision: 12, scale: 2 }).notNull().default("0"),
    sell: numeric("sell", { precision: 12, scale: 2 }).notNull().default("0"),
    reorder: integer("reorder").notNull().default(0),
    ...opsArchive,
    ...stamps,
  },
  (t) => [
    uniqueIndex("ops_products_name_uq")
      .on(sql`lower(${t.name})`)
      .where(sql`${t.archivedAt} is null`),
    check("ops_products_qty_ck", sql`${t.qty} >= 0`),
    check("ops_products_buy_ck", sql`${t.buy} >= 0`),
    check("ops_products_sell_ck", sql`${t.sell} >= 0`),
    check("ops_products_reorder_ck", sql`${t.reorder} >= 0`),
  ],
);

/** A sale or purchase bill. Retries with the same key return the first bill; a changed bill is refused. */
export const opsDeals = pgTable(
  "ops_deals",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(), // Sale | Purchase
    partyId: text("party_id")
      .notNull()
      .references(() => opsParties.id),
    day: date("day").notNull(),
    extraDiscount: numeric("extra_discount", { precision: 12, scale: 2 }).notNull().default("0"),
    discType: text("disc_type").notNull().default("৳"), // ৳ | %
    total: numeric("total", { precision: 14, scale: 2 }).notNull(),
    account: text("account").notNull(),
    fingerprint: text("fingerprint").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("ops_deals_kind_ck", sql`${t.kind} in ('Sale','Purchase')`),
    check("ops_deals_disc_ck", sql`${t.discType} in ('৳','%')`),
    check("ops_deals_account_ck", sql`${t.account} in ('Cash','Bank','Other')`),
    check("ops_deals_total_ck", sql`${t.total} >= 0`),
    check("ops_deals_discount_ck", sql`${t.extraDiscount} >= 0`),
    index("ops_deals_day_idx").on(t.day),
  ],
);

export const opsDealLines = pgTable(
  "ops_deal_lines",
  {
    dealId: text("deal_id")
      .notNull()
      .references(() => opsDeals.id),
    lineNo: integer("line_no").notNull(),
    productId: text("product_id")
      .notNull()
      .references(() => opsProducts.id),
    description: text("description").notNull().default(""),
    qty: integer("qty").notNull(),
    price: numeric("price", { precision: 12, scale: 2 }).notNull(),
    discount: numeric("discount", { precision: 12, scale: 2 }).notNull().default("0"),
  },
  (t) => [
    primaryKey({ columns: [t.dealId, t.lineNo] }),
    check("ops_deal_lines_qty_ck", sql`${t.qty} > 0`),
    check("ops_deal_lines_price_ck", sql`${t.price} >= 0`),
    check("ops_deal_lines_discount_ck", sql`${t.discount} >= 0`),
  ],
);

/** Each payment is one money entry sent to Finance as Pending. Paid so far = sum of these rows. */
export const opsDealPayments = pgTable(
  "ops_deal_payments",
  {
    id: text("id").primaryKey(),
    dealId: text("deal_id")
      .notNull()
      .references(() => opsDeals.id),
    day: date("day").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    fingerprint: text("fingerprint").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("ops_deal_payments_amount_ck", sql`${t.amount} > 0`),
    index("ops_deal_payments_deal_idx").on(t.dealId),
  ],
);

/** Every stock change: a sale takes stock out, a purchase puts it in. Never edited or deleted. */
export const opsStockMoves = pgTable(
  "ops_stock_moves",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => opsProducts.id),
    qty: integer("qty").notNull(), // signed: negative = out
    kind: text("kind").notNull(), // Sale | Purchase
    ref: text("ref").notNull(), // the deal id
    idempotencyKey: text("idempotency_key").notNull().unique(),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("ops_stock_moves_qty_ck", sql`${t.qty} <> 0`),
    check("ops_stock_moves_kind_ck", sql`${t.kind} in ('Sale','Purchase')`),
    index("ops_stock_moves_product_idx").on(t.productId),
  ],
);

export const opsRequisitions = pgTable(
  "ops_requisitions",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(), // Academic | Admin
    requester: text("requester").notNull(),
    designation: text("designation").notNull().default(""),
    campus: text("campus").notNull().default(""),
    location: text("location").notNull(),
    priority: text("priority").notNull(), // Urgent | Regular
    expected: date("expected").notNull(),
    docName: text("doc_name").notNull().default(""), // name only; the file is not stored
    status: text("status").notNull().default("Pending"),
    createdOn: date("created_on").notNull(),
    fingerprint: text("fingerprint").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    checkedBy: text("checked_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    check("ops_requisitions_type_ck", sql`${t.type} in ('Academic','Admin')`),
    check("ops_requisitions_priority_ck", sql`${t.priority} in ('Urgent','Regular')`),
    check(
      "ops_requisitions_status_ck",
      sql`${t.status} in ('Pending','Approved','Rejected','CS Done','Ordered','Closed')`,
    ),
    check(
      "ops_requisitions_maker_checker_ck",
      sql`${t.checkedBy} is null or ${t.checkedBy} <> ${t.byId}`,
    ),
  ],
);

export const opsRequisitionLines = pgTable(
  "ops_requisition_lines",
  {
    reqId: text("req_id")
      .notNull()
      .references(() => opsRequisitions.id),
    lineNo: integer("line_no").notNull(),
    item: text("item").notNull(),
    description: text("description").notNull().default(""),
    qty: integer("qty").notNull(),
    unit: text("unit").notNull().default(""),
  },
  (t) => [
    primaryKey({ columns: [t.reqId, t.lineNo] }),
    check("ops_requisition_lines_qty_ck", sql`${t.qty} > 0`),
  ],
);

/** Comparative statement. One open CS per requisition; a rejected one lets the requisition be re-quoted. */
export const opsCs = pgTable(
  "ops_cs",
  {
    id: text("id").primaryKey(),
    reqId: text("req_id")
      .notNull()
      .references(() => opsRequisitions.id),
    day: date("day").notNull(),
    status: text("status").notNull().default("Pending"),
    fingerprint: text("fingerprint").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    checkedBy: text("checked_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    uniqueIndex("ops_cs_open_req_uq")
      .on(t.reqId)
      .where(sql`${t.status} <> 'Rejected'`),
    check("ops_cs_status_ck", sql`${t.status} in ('Pending','Approved','Rejected')`),
    check("ops_cs_maker_checker_ck", sql`${t.checkedBy} is null or ${t.checkedBy} <> ${t.byId}`),
  ],
);

export const opsCsItems = pgTable(
  "ops_cs_items",
  {
    csId: text("cs_id")
      .notNull()
      .references(() => opsCs.id),
    itemNo: integer("item_no").notNull(),
    item: text("item").notNull(),
    description: text("description").notNull().default(""),
    qty: integer("qty").notNull(),
    unit: text("unit").notNull().default(""),
    chosenSupplierId: text("chosen_supplier_id")
      .notNull()
      .references(() => opsSuppliers.id),
  },
  (t) => [
    primaryKey({ columns: [t.csId, t.itemNo] }),
    check("ops_cs_items_qty_ck", sql`${t.qty} > 0`),
  ],
);

export const opsCsQuotes = pgTable(
  "ops_cs_quotes",
  {
    csId: text("cs_id").notNull(),
    itemNo: integer("item_no").notNull(),
    quoteNo: integer("quote_no").notNull(),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => opsSuppliers.id),
    brand: text("brand").notNull().default(""),
    price: numeric("price", { precision: 12, scale: 2 }).notNull(),
    delivery: text("delivery").notNull().default(""),
  },
  (t) => [
    primaryKey({ columns: [t.csId, t.itemNo, t.quoteNo] }),
    uniqueIndex("ops_cs_quotes_supplier_uq").on(t.csId, t.itemNo, t.supplierId),
    check("ops_cs_quotes_price_ck", sql`${t.price} > 0`),
  ],
);

/** Purchase or work order issued against an approved CS to a supplier chosen in it. */
export const opsPos = pgTable(
  "ops_pos",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(), // Purchase Order | Work Order
    day: date("day").notNull(),
    csId: text("cs_id")
      .notNull()
      .references(() => opsCs.id),
    reqId: text("req_id")
      .notNull()
      .references(() => opsRequisitions.id),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => opsSuppliers.id),
    location: text("location").notNull().default(""),
    contact: text("contact").notNull().default(""),
    poc: text("poc").notNull().default(""),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    vatPct: numeric("vat_pct", { precision: 5, scale: 2 }).notNull().default("0"),
    taxPct: numeric("tax_pct", { precision: 5, scale: 2 }).notNull().default("0"),
    terms: text("terms").notNull().default(""),
    status: text("status").notNull().default("Open"), // Open | Received | Closed
    fingerprint: text("fingerprint").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    // A CS may choose different suppliers per item; each supplier gets at most one order from it.
    uniqueIndex("ops_pos_cs_supplier_uq").on(t.csId, t.supplierId),
    check("ops_pos_type_ck", sql`${t.type} in ('Purchase Order','Work Order')`),
    check("ops_pos_status_ck", sql`${t.status} in ('Open','Received','Closed')`),
    check("ops_pos_dates_ck", sql`${t.endDate} >= ${t.startDate}`),
    check("ops_pos_vat_ck", sql`${t.vatPct} between 0 and 50`),
    check("ops_pos_tax_ck", sql`${t.taxPct} between 0 and 50`),
  ],
);

export const opsPoLines = pgTable(
  "ops_po_lines",
  {
    poId: text("po_id")
      .notNull()
      .references(() => opsPos.id),
    lineNo: integer("line_no").notNull(),
    item: text("item").notNull(),
    description: text("description").notNull().default(""),
    brand: text("brand").notNull().default(""),
    qty: integer("qty").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.poId, t.lineNo] }),
    check("ops_po_lines_qty_ck", sql`${t.qty} > 0`),
    check("ops_po_lines_amount_ck", sql`${t.amount} > 0`),
  ],
);

/**
 * FR = fund requisition (asks Accounts for money against a PO). SP = supplier payment against an
 * approved FR. Each submission carries an idempotency key; SP approval posts one pending money
 * entry per line to Finance.
 */
export const opsFrs = pgTable(
  "ops_frs",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(), // FR | SP
    reqId: text("req_id")
      .notNull()
      .references(() => opsRequisitions.id),
    poId: text("po_id").references(() => opsPos.id),
    frId: text("fr_id"), // SP only: the approved FR it pays against (checked in the server)
    day: date("day").notNull(),
    expected: date("expected").notNull(),
    status: text("status").notNull().default("Pending"),
    fingerprint: text("fingerprint").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    checkedBy: text("checked_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    check("ops_frs_kind_ck", sql`${t.kind} in ('FR','SP')`),
    check("ops_frs_status_ck", sql`${t.status} in ('Pending','Approved','Rejected')`),
    check(
      "ops_frs_links_ck",
      sql`(${t.kind} = 'FR' and ${t.poId} is not null) or (${t.kind} = 'SP' and ${t.frId} is not null)`,
    ),
    check("ops_frs_maker_checker_ck", sql`${t.checkedBy} is null or ${t.checkedBy} <> ${t.byId}`),
  ],
);

export const opsFrLines = pgTable(
  "ops_fr_lines",
  {
    frId: text("fr_id")
      .notNull()
      .references(() => opsFrs.id),
    lineNo: integer("line_no").notNull(),
    item: text("item").notNull(),
    campus: text("campus").notNull().default(""),
    supplierId: text("supplier_id")
      .notNull()
      .references(() => opsSuppliers.id),
    mop: text("mop").notNull(), // CASH | CHEQUE
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    remark: text("remark").notNull().default(""),
  },
  (t) => [
    primaryKey({ columns: [t.frId, t.lineNo] }),
    check("ops_fr_lines_mop_ck", sql`${t.mop} in ('CASH','CHEQUE')`),
    check("ops_fr_lines_amount_ck", sql`${t.amount} > 0`),
  ],
);

// ---------- B7 batch 4: workflow and settings (server) ----------
// Workflow rows are never hard-deleted and the audit trail is append-only (DB triggers). A task keeps
// its work status, approval status and acknowledgement apart: acknowledging never changes approval.
// Settings keep schools, sessions, ID prefixes and attendance periods. Staff login is not copied here:
// username, role, active flag and password hash stay on employees, the single source for auth.
const inList = (vals: readonly string[]) => sql.raw(vals.map((v) => `'${v}'`).join(", "));

export const wfAssignments = pgTable(
  "wf_assignments",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.employeeId),
    role: text("role").notNull(),
    scope: text("scope").notNull().default("school"),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on"),
    acting: boolean("acting").notNull().default(false),
    dsl: boolean("dsl").notNull().default(false),
    createdBy: text("created_by")
      .notNull()
      .references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    check("wf_assignments_role_ck", sql`${t.role} in (${inList(WF_ROLE_CODES)})`),
    check("wf_assignments_dates_ck", sql`${t.endsOn} is null or ${t.endsOn} >= ${t.startsOn}`),
    // One permanent holder per role and scope; a vacant post rolls up to the manager.
    uniqueIndex("wf_assignments_one_holder_uq")
      .on(t.role, t.scope)
      .where(sql`${t.endsOn} is null and ${t.acting} = false`),
  ],
);

export const wfTemplates = pgTable(
  "wf_templates",
  {
    id: text("id").primaryKey(),
    role: text("role").notNull(),
    name: text("name").notNull(),
    expected: text("expected").notNull(),
    frequency: text("frequency").notNull().default("daily"),
    evidenceType: text("evidence_type").notNull().default("note"),
    evidenceRequired: boolean("evidence_required").notNull().default(true),
    reviewerRole: text("reviewer_role"),
    retired: boolean("retired").notNull().default(false),
    /** The module record that completes this task by itself: attendance or class diary. */
    autoCheck: text("auto_check"),
    createdBy: text("created_by")
      .notNull()
      .references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    check(
      "wf_templates_auto_ck",
      sql`${t.autoCheck} is null or ${t.autoCheck} in (${inList(AUTO_CHECKS)})`,
    ),
    check("wf_templates_role_ck", sql`${t.role} in (${inList(WF_ROLE_CODES)})`),
    check("wf_templates_frequency_ck", sql`${t.frequency} in ('daily','weekly')`),
    check("wf_templates_evidence_ck", sql`${t.evidenceType} in (${inList(EVIDENCE_TYPES)})`),
    check(
      "wf_templates_reviewer_ck",
      sql`${t.reviewerRole} is null or ${t.reviewerRole} in (${inList(WF_ROLE_CODES)})`,
    ),
  ],
);

export const wfRequests = pgTable(
  "wf_requests",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    title: text("title").notNull(),
    payload: jsonb("payload").notNull().default({}),
    requesterId: text("requester_id")
      .notNull()
      .references(() => employees.employeeId),
    priority: text("priority").notNull().default("routine"),
    confidentiality: text("confidentiality").notNull().default("normal"),
    approverRole: text("approver_role"),
    approvalStatus: text("approval_status").notNull().default("none"),
    approvalById: text("approval_by_id").references(() => employees.employeeId),
    approvalAt: timestamp("approval_at", { withTimezone: true }),
    approvalComment: text("approval_comment"),
    approvedHash: text("approved_hash"),
    ackToRole: text("ack_to_role"),
    ackStatus: text("ack_status").notNull().default("none"),
    ackSeenAt: timestamp("ack_seen_at", { withTimezone: true }),
    ackAt: timestamp("ack_at", { withTimezone: true }),
    ackById: text("ack_by_id").references(() => employees.employeeId),
    ackComment: text("ack_comment"),
    closed: boolean("closed").notNull().default(false),
    fingerprint: text("fingerprint").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    ...stamps,
  },
  (t) => [
    check("wf_requests_type_ck", sql`${t.type} in (${inList(REQUEST_TYPES)})`),
    check("wf_requests_priority_ck", sql`${t.priority} in (${inList(PRIORITIES)})`),
    check(
      "wf_requests_confidentiality_ck",
      sql`${t.confidentiality} in (${inList(CONFIDENTIALITIES)})`,
    ),
    check("wf_requests_approval_ck", sql`${t.approvalStatus} in (${inList(APPROVAL_STATUSES)})`),
    check("wf_requests_ack_ck", sql`${t.ackStatus} in (${inList(ACK_STATUSES)})`),
    check(
      "wf_requests_approver_ck",
      sql`${t.approverRole} is null or ${t.approverRole} in (${inList(WF_ROLE_CODES)})`,
    ),
    // A decided request names who decided and when.
    check(
      "wf_requests_decided_ck",
      sql`${t.approvalStatus} in ('none','pending') or (${t.approvalById} is not null and ${t.approvalAt} is not null)`,
    ),
    // An approval carries the hash of the approved payload.
    check(
      "wf_requests_approved_hash_ck",
      sql`${t.approvalStatus} <> 'approved' or ${t.approvedHash} is not null`,
    ),
    // Maker ≠ checker: nobody decides a request they raised.
    check(
      "wf_requests_maker_checker_ck",
      sql`${t.approvalById} is null or ${t.approvalById} <> ${t.requesterId}`,
    ),
  ],
);

export const wfTasks = pgTable(
  "wf_tasks",
  {
    id: text("id").primaryKey(),
    templateId: text("template_id").references(() => wfTemplates.id),
    requestId: text("request_id").references(() => wfRequests.id),
    title: text("title").notNull(),
    expected: text("expected").notNull().default(""),
    role: text("role").notNull(),
    assigneeId: text("assignee_id")
      .notNull()
      .references(() => employees.employeeId),
    dueOn: date("due_on").notNull(),
    priority: text("priority").notNull().default("routine"),
    confidentiality: text("confidentiality").notNull().default("normal"),
    taskStatus: text("task_status").notNull().default("open"),
    ackStatus: text("ack_status").notNull().default("none"),
    approvalStatus: text("approval_status").notNull().default("none"),
    reviewerRole: text("reviewer_role"),
    approvalById: text("approval_by_id").references(() => employees.employeeId),
    approvalAt: timestamp("approval_at", { withTimezone: true }),
    reviewComment: text("review_comment"),
    note: text("note").notNull().default(""),
    blockedReason: text("blocked_reason"),
    blockedTold: text("blocked_told"),
    blockedSince: timestamp("blocked_since", { withTimezone: true }),
    evidenceType: text("evidence_type").notNull().default("note"),
    evidenceRequired: boolean("evidence_required").notNull().default(true),
    source: text("source").notNull().default("template"),
    createdBy: text("created_by")
      .notNull()
      .references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    check("wf_tasks_role_ck", sql`${t.role} in (${inList(WF_ROLE_CODES)})`),
    check(
      "wf_tasks_reviewer_ck",
      sql`${t.reviewerRole} is null or ${t.reviewerRole} in (${inList(WF_ROLE_CODES)})`,
    ),
    check("wf_tasks_status_ck", sql`${t.taskStatus} in (${inList(TASK_STATUSES)})`),
    check("wf_tasks_ack_ck", sql`${t.ackStatus} in (${inList(ACK_STATUSES)})`),
    check("wf_tasks_approval_ck", sql`${t.approvalStatus} in (${inList(APPROVAL_STATUSES)})`),
    check("wf_tasks_priority_ck", sql`${t.priority} in (${inList(PRIORITIES)})`),
    check(
      "wf_tasks_confidentiality_ck",
      sql`${t.confidentiality} in (${inList(CONFIDENTIALITIES)})`,
    ),
    check("wf_tasks_evidence_ck", sql`${t.evidenceType} in (${inList(EVIDENCE_TYPES)})`),
    check("wf_tasks_source_ck", sql`${t.source} in ('template','request','auto')`),
    // One task per template and date, however many times the day's tasks are generated.
    uniqueIndex("wf_tasks_template_day_uq")
      .on(t.templateId, t.dueOn)
      .where(sql`${t.templateId} is not null`),
    index("wf_tasks_assignee_idx").on(t.assigneeId, t.dueOn),
    // Maker ≠ checker: the assignee never approves their own task.
    check(
      "wf_tasks_maker_checker_ck",
      sql`${t.approvalById} is null or ${t.approvalById} <> ${t.assigneeId}`,
    ),
  ],
);

/** Evidence is appended, never edited. A submit writes one row per evidence value. */
export const wfEvidence = pgTable(
  "wf_evidence",
  {
    id: text("id").primaryKey(),
    taskId: text("task_id")
      .notNull()
      .references(() => wfTasks.id),
    type: text("type").notNull(),
    value: text("value").notNull(),
    /** Null when the school server completed the task from another module's record. */
    byId: text("by_id").references(() => employees.employeeId),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    fingerprint: text("fingerprint").notNull(),
    idempotencyKey: text("idempotency_key").notNull().unique(),
  },
  (t) => [
    check("wf_evidence_type_ck", sql`${t.type} in (${inList(EVIDENCE_TYPES)})`),
    check("wf_evidence_value_ck", sql`length(${t.value}) > 0`),
  ],
);

/** Workflow audit trail: one row per changed field. Append-only (DB triggers). */
export const wfAudit = pgTable(
  "wf_audit",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    entity: text("entity").notNull(),
    entityId: text("entity_id").notNull(),
    field: text("field").notNull(),
    oldValue: text("old_value").notNull().default(""),
    newValue: text("new_value").notNull().default(""),
    /** Null when the school server completed the task from another module's record. */
    byId: text("by_id").references(() => employees.employeeId),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    reason: text("reason"),
  },
  (t) => [index("wf_audit_entity_idx").on(t.entity, t.entityId)],
);

/**
 * Idempotency keys for settings writes that can be retried. The same key with the same payload
 * fingerprint returns the stored result; a different payload under the same key is refused.
 */
/** Which urgent alerts a person has already been shown, so each one sounds once. */
export const wfNoticeReads = pgTable(
  "wf_notice_reads",
  {
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.employeeId),
    requestId: text("request_id")
      .notNull()
      .references(() => wfRequests.id),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.employeeId, t.requestId] })],
);

export const stWriteKeys = pgTable("st_write_keys", {
  key: text("key").primaryKey(),
  scope: text("scope").notNull(),
  fingerprint: text("fingerprint").notNull(),
  resultId: text("result_id").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

/** Settings rows are archived, never deleted. */
const archive = {
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  archivedBy: text("archived_by"),
};

export const stSchools = pgTable(
  "st_schools",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    type: text("type").notNull().default(""),
    phone: text("phone").notNull().default(""),
    email: text("email").notNull().default(""),
    address: text("address").notNull().default(""),
    active: boolean("active").notNull().default(true),
    ...archive,
    ...stamps,
  },
  (t) => [
    uniqueIndex("st_schools_name_uq")
      .on(sql`lower(${t.name})`)
      .where(sql`${t.archivedAt} is null`),
  ],
);

export const stSessions = pgTable(
  "st_sessions",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull().unique(),
    startsOn: date("starts_on").notNull(),
    endsOn: date("ends_on").notNull(),
    active: boolean("active").notNull().default(false),
    ...archive,
    ...stamps,
  },
  (t) => [
    check("st_sessions_dates_ck", sql`${t.endsOn} > ${t.startsOn}`),
    // Exactly one active session at a time.
    uniqueIndex("st_sessions_one_active_uq")
      .on(t.active)
      .where(sql`${t.active} = true`),
  ],
);

export const stIdPrefixes = pgTable(
  "st_id_prefixes",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    prefix: text("prefix").notNull(),
    sessionName: text("session_name")
      .notNull()
      .references(() => stSessions.name, { onUpdate: "cascade" }),
    ...archive,
    ...stamps,
  },
  (t) => [
    check("st_id_prefixes_type_ck", sql`${t.type} in ('Employee','Student')`),
    check("st_id_prefixes_prefix_ck", sql`${t.prefix} ~ '^[A-Z0-9-]{2,15}$'`),
    uniqueIndex("st_id_prefixes_type_session_uq")
      .on(t.type, t.sessionName)
      .where(sql`${t.archivedAt} is null`),
  ],
);

export const stAttPeriods = pgTable(
  "st_att_periods",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    sessionName: text("session_name")
      .notNull()
      .references(() => stSessions.name, { onUpdate: "cascade" }),
    ...archive,
    ...stamps,
  },
  (t) => [
    check(
      "st_att_periods_time_ck",
      sql`${t.startTime} ~ '^[0-2][0-9]:[0-5][0-9]$' and ${t.endTime} ~ '^[0-2][0-9]:[0-5][0-9]$' and ${t.endTime} > ${t.startTime}`,
    ),
    uniqueIndex("st_att_periods_session_name_uq")
      .on(t.sessionName, sql`lower(${t.name})`)
      .where(sql`${t.archivedAt} is null`),
  ],
);

// ---------- Batch 5: HR evaluation, recruitment, daily task, front office, admission leads ----------

/**
 * Idempotency keys for Batch 5 writes. Same key + same payload fingerprint replays the stored result;
 * the same key with a different payload is refused. Append-only.
 */
export const writeKeys = pgTable("write_keys", {
  key: text("key").primaryKey(),
  scope: text("scope").notNull(),
  fingerprint: text("fingerprint").notNull(),
  resultId: text("result_id").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

const fileColumns = {
  fileName: text("file_name"),
  fileType: text("file_type"),
  fileSize: integer("file_size"),
  /** The attachment itself, base64 text. Never selected by list reads. */
  fileData: text("file_data"),
};

/** Who entered the record, and who removed it. Front office, calendar and HR talent records are never deleted. */
const recordColumns = {
  createdBy: text("created_by").notNull().default(""),
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  archivedBy: text("archived_by"),
};

/** Staff evaluations. Evaluator and target are Employee IDs; one evaluation per (kind, target, evaluator, month). */
export const hrEvaluations = pgTable(
  "hr_evaluations",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    targetId: text("target_id").notNull(),
    byId: text("by_id").notNull(),
    month: text("month").notNull(),
    lines: jsonb("lines").notNull(),
    score: integer("score").notNull(),
    band: text("band").notNull(),
    approval: text("approval").notNull(),
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    comment: text("comment").notNull().default(""),
    shareDate: date("share_date"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    archivedBy: text("archived_by"),
    ...stamps,
  },
  (t) => [
    check(
      "hr_evals_kind_ck",
      sql`${t.kind} in ('teacher-hod','teacher-coord','hod-teacher','coord-teacher','admin-hr')`,
    ),
    check("hr_evals_no_self_ck", sql`upper(${t.targetId}) <> upper(${t.byId})`),
    check("hr_evals_month_ck", sql`${t.month} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    check("hr_evals_score_ck", sql`${t.score} between 0 and 100`),
    check("hr_evals_band_ck", sql`${t.band} in ('Excellent','Good','Fair','Poor')`),
    check("hr_evals_approval_ck", sql`${t.approval} in ('Pending','Approved','Rejected')`),
    // Only the admin-hr kind waits for HR; the others are approved on save.
    check(
      "hr_evals_approval_kind_ck",
      sql`(${t.kind} = 'admin-hr') or (${t.approval} = 'Approved')`,
    ),
    // An admin-hr decision exists exactly when it is no longer Pending (the other kinds are approved on
    // save, with no decider), and a decider is neither party.
    check(
      "hr_evals_decision_ck",
      sql`(${t.kind} <> 'admin-hr' or (${t.approval} = 'Pending') = (${t.decidedBy} is null))
        and (${t.decidedBy} is null or (upper(${t.decidedBy}) <> upper(${t.byId})
          and upper(${t.decidedBy}) <> upper(${t.targetId})))`,
    ),
    // One live evaluation per kind, person, evaluator and month; an archived one frees the place.
    uniqueIndex("hr_evals_once_uq")
      .on(t.kind, sql`upper(${t.targetId})`, sql`upper(${t.byId})`, t.month)
      .where(sql`${t.archivedAt} is null`),
    index("hr_evals_target_idx").on(t.targetId, t.month),
  ],
);

export const recRequests = pgTable(
  "rec_requests",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    count: integer("count").notNull(),
    deadline: date("deadline").notNull(),
    status: text("status").notNull().default("Pending"),
    requestedBy: text("requested_by").notNull(),
    requester: text("requester").notNull().default(""),
    designation: text("designation").notNull().default(""),
    department: text("department").notNull().default(""),
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    check(
      "rec_requests_no_self_ck",
      sql`${t.decidedBy} is null or upper(${t.decidedBy}) <> upper(${t.requestedBy})`,
    ),
    check("rec_requests_type_ck", sql`${t.type} in ('Academic','Admin','Support Staff')`),
    check("rec_requests_count_ck", sql`${t.count} between 1 and 100`),
    check("rec_requests_status_ck", sql`${t.status} in ('Pending','Approved','Rejected','Filled')`),
  ],
);

export const recApplicants = pgTable(
  "rec_applicants",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    applyType: text("apply_type").notNull(),
    appliedFor: text("applied_for").notNull(),
    phone: text("phone").notNull().default(""),
    status: text("status").notNull().default("Pending"),
    interviewScores: jsonb("interview_scores")
      .notNull()
      .default(sql`'{}'::jsonb`),
    recommendation: text("recommendation"),
    department: text("department").notNull().default(""),
    careOf: text("care_of").notNull().default(""),
    receivedOn: date("received_on"),
    feedback: text("feedback").notNull().default(""),
    evaluatorId: text("evaluator_id").notNull().default(""),
    /** Interview sheet beside the scores: dates, expected salary, notice, strengths, concerns. */
    evaluation: jsonb("evaluation"),
    ...fileColumns,
    ...recordColumns,
    ...stamps,
  },
  (t) => [
    check(
      "rec_applicants_status_ck",
      sql`${t.status} in ('Pending','Call for Interview','Interview Done','Recruited','Not Recruited')`,
    ),
    check("rec_applicants_apply_ck", sql`${t.applyType} in ('Teacher','Staff','Administration')`),
    check(
      "rec_applicants_rec_ck",
      sql`${t.recommendation} is null or ${t.recommendation} in ('Recruit','Hold','Reject')`,
    ),
    check("rec_applicants_scores_ck", sql`jsonb_typeof(${t.interviewScores}) = 'object'`),
  ],
);

/** Daily task for one staff member. Status Done always carries doneAt. */
export const hrTasks = pgTable(
  "hr_tasks",
  {
    id: text("id").primaryKey(),
    due: date("due").notNull(),
    task: text("task").notNull(),
    priority: text("priority").notNull().default("Normal"),
    assigneeId: text("assignee_id").notNull(),
    status: text("status").notNull().default("To do"),
    doneAt: timestamp("done_at", { withTimezone: true }),
    createdBy: text("created_by").notNull(),
    remark: text("remark").notNull().default(""),
    doneNote: text("done_note").notNull().default(""),
    assignedOn: date("assigned_on")
      .notNull()
      .default(sql`CURRENT_DATE`),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    archivedBy: text("archived_by"),
    ...stamps,
  },
  (t) => [
    check("hr_tasks_status_ck", sql`${t.status} in ('To do','In progress','Done')`),
    check("hr_tasks_priority_ck", sql`${t.priority} in ('Normal','High')`),
    check("hr_tasks_done_ck", sql`(${t.status} = 'Done') = (${t.doneAt} is not null)`),
    check("hr_tasks_text_ck", sql`length(trim(${t.task})) between 1 and 300`),
    index("hr_tasks_assignee_idx").on(t.assigneeId, t.due),
  ],
);

/** A students' feedback sheet about one teacher. The file is read only through the download call. */
export const hrFeedback = pgTable(
  "hr_feedback",
  {
    id: text("id").primaryKey(),
    term: text("term").notNull(),
    department: text("department").notNull(),
    className: text("class_name").notNull(),
    section: text("section").notNull(),
    teacherId: text("teacher_id").notNull(),
    ...fileColumns,
    ...recordColumns,
    ...stamps,
  },
  (t) => [
    check("hr_feedback_term_ck", sql`${t.term} in ('Mid Term','Final Term')`),
    check("hr_feedback_file_ck", sql`${t.fileData} is not null`),
    index("hr_feedback_teacher_idx").on(t.teacherId),
  ],
);

export const foComplaints = pgTable(
  "fo_complaints",
  {
    id: text("id").primaryKey(),
    date: date("date").notNull(),
    type: text("type").notNull(),
    by: text("by").notNull(),
    mobile: text("mobile").notNull(),
    details: text("details").notNull(),
    status: text("status").notNull().default("Open"),
    resolution: text("resolution").notNull().default(""),
    ...fileColumns,
    ...recordColumns,
    ...stamps,
  },
  (t) => [
    check("fo_complaints_status_ck", sql`${t.status} in ('Open','In progress','Resolved')`),
    check(
      "fo_complaints_resolved_ck",
      sql`${t.status} <> 'Resolved' or length(trim(${t.resolution})) > 0`,
    ),
    check("fo_complaints_mobile_ck", sql`${t.mobile} ~ '^(\\+?880|0)1[3-9][0-9]{8}$'`),
    check(
      "fo_complaints_file_ck",
      sql`${t.fileSize} is null or ${t.fileSize} between 1 and 5242880`,
    ),
  ],
);

export const foPostal = pgTable(
  "fo_postal",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    date: date("date").notNull(),
    fromParty: text("from_party").notNull(),
    toParty: text("to_party").notNull(),
    ref: text("ref").notNull(),
    address: text("address").notNull().default(""),
    note: text("note").notNull().default(""),
    ...fileColumns,
    ...recordColumns,
    ...stamps,
  },
  (t) => [
    check("fo_postal_kind_ck", sql`${t.kind} in ('dispatch','receive')`),
    check("fo_postal_file_ck", sql`${t.fileSize} is null or ${t.fileSize} between 1 and 5242880`),
    uniqueIndex("fo_postal_ref_uq")
      .on(t.kind, sql`lower(${t.ref})`)
      .where(sql`${t.archivedAt} is null`),
  ],
);

export const foVisitors = pgTable(
  "fo_visitors",
  {
    id: text("id").primaryKey(),
    date: date("date").notNull(),
    name: text("name").notNull(),
    purpose: text("purpose").notNull(),
    mobile: text("mobile").notNull(),
    meet: text("meet").notNull().default(""),
    inTime: text("in_time").notNull(),
    outTime: text("out_time"),
    ...recordColumns,
    ...stamps,
  },
  (t) => [
    check("fo_visitors_times_ck", sql`${t.outTime} is null or ${t.outTime} > ${t.inTime}`),
    check("fo_visitors_mobile_ck", sql`${t.mobile} ~ '^(\\+?880|0)1[3-9][0-9]{8}$'`),
  ],
);

export const foNotices = pgTable(
  "fo_notices",
  {
    id: text("id").primaryKey(),
    audience: text("audience").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    fromDate: date("from_date").notNull(),
    toDate: date("to_date").notNull(),
    smsStatus: text("sms_status").notNull().default("Not requested"),
    ...fileColumns,
    ...recordColumns,
    ...stamps,
  },
  (t) => [
    check("fo_notices_audience_ck", sql`${t.audience} in ('Student','Academic','Admin')`),
    check("fo_notices_sms_ck", sql`${t.smsStatus} in ('Not requested','Waiting for SMS service')`),
    check("fo_notices_dates_ck", sql`${t.toDate} >= ${t.fromDate}`),
  ],
);

export const foEvents = pgTable(
  "fo_events",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    type: text("type").notNull(),
    date: date("date").notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    venue: text("venue").notNull(),
    organizer: text("organizer").notNull().default(""),
    audience: text("audience").notNull().default(""),
    description: text("description").notNull().default(""),
    ...recordColumns,
    ...stamps,
  },
  (t) => [
    check("fo_events_time_ck", sql`${t.endTime} > ${t.startTime}`),
    check(
      "fo_events_type_ck",
      sql`${t.type} in ('Academic','Cultural','Sports','Religious','Meeting','Holiday','Other')`,
    ),
    index("fo_events_venue_date_idx").on(sql`lower(${t.venue})`, t.date),
  ],
);

/** The school's own calendar entries. Front Office events and weekly meetings are read from their
 * own tables and shown alongside these. */
export const calendarEntries = pgTable(
  "calendar_entries",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    title: text("title").notNull(),
    fromDate: date("from_date").notNull(),
    toDate: date("to_date").notNull(),
    audience: text("audience").notNull().default(""),
    note: text("note").notNull().default(""),
    ...recordColumns,
    ...stamps,
  },
  (t) => [
    check(
      "calendar_entries_kind_ck",
      sql`${t.kind} in ('Holiday','Exam','Event','Tour','Meeting')`,
    ),
    check("calendar_entries_title_ck", sql`length(trim(${t.title})) between 1 and 120`),
    check(
      "calendar_entries_dates_ck",
      sql`${t.toDate} between ${t.fromDate} and ${t.fromDate} + 120`,
    ),
    index("calendar_entries_from_idx").on(t.fromDate),
  ],
);

/** Admission leads. The normalised phone is unique among leads that are not archived. */
export const leadLeads = pgTable(
  "lead_leads",
  {
    id: text("id").primaryKey(),
    source: text("source").notNull(),
    campaign: text("campaign").notNull().default(""),
    guardian: text("guardian").notNull(),
    phone: text("phone").notNull(),
    phoneNorm: text("phone_norm").notNull(),
    email: text("email").notNull().default(""),
    child: text("child").notNull().default(""),
    classWanted: text("class_wanted").notNull().default(""),
    area: text("area").notNull().default(""),
    stage: text("stage").notNull().default("New"),
    lostReason: text("lost_reason").notNull().default(""),
    nextFollowUp: date("next_follow_up"),
    applicantFormNo: text("applicant_form_no"),
    studentId: text("student_id"),
    /** Employee ID of the person following up; empty when nobody is. */
    assignedTo: text("assigned_to").notNull().default(""),
    /** A deleted lead is only hidden. */
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    archivedBy: text("archived_by"),
    ...stamps,
  },
  (t) => [
    check(
      "lead_leads_stage_ck",
      sql`${t.stage} in ('New','Contacted','Interested','Visit scheduled','Visited','Applied','Admitted','Lost')`,
    ),
    check("lead_leads_phone_ck", sql`${t.phoneNorm} ~ '^01[3-9][0-9]{8}$'`),
    check("lead_leads_guardian_ck", sql`length(trim(${t.guardian})) between 1 and 80`),
    check("lead_leads_lost_ck", sql`${t.stage} <> 'Lost' or length(trim(${t.lostReason})) > 0`),
    check(
      "lead_leads_applied_ck",
      sql`${t.stage} <> 'Applied' or ${t.applicantFormNo} is not null`,
    ),
    check("lead_leads_admitted_ck", sql`${t.stage} <> 'Admitted' or ${t.studentId} is not null`),
    uniqueIndex("lead_leads_phone_uq")
      .on(t.phoneNorm)
      .where(sql`${t.archivedAt} is null`),
  ],
);

/** Lead contact log. Append-only: each activity is one row. */
export const leadActivities = pgTable(
  "lead_activities",
  {
    id: text("id").primaryKey(),
    leadId: text("lead_id")
      .notNull()
      .references(() => leadLeads.id),
    kind: text("kind").notNull(),
    outcome: text("outcome").notNull().default(""),
    note: text("note").notNull().default(""),
    byId: text("by_id").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "lead_activities_kind_ck",
      sql`${t.kind} in ('Call','SMS','WhatsApp','Email','Meeting / Visit','Note','Stage','Created','Import')`,
    ),
    check("lead_activities_note_ck", sql`${t.kind} <> 'Note' or length(trim(${t.note})) > 0`),
    index("lead_activities_lead_idx").on(t.leadId, t.at),
  ],
);

/** A class and section for one session and campus. Deleting archives it. Approved by someone else. */
export const academicSections = pgTable(
  "academic_sections",
  {
    id: text("id").primaryKey(),
    session: text("session").notNull(),
    campus: text("campus").notNull(),
    schoolType: text("school_type").notNull(),
    className: text("class_name").notNull(),
    section: text("section").notNull(),
    order: integer("class_order").notNull(),
    approved: boolean("approved").notNull().default(false),
    /** Null for the rows the migration created. */
    createdBy: text("created_by").references(() => employees.employeeId),
    approvedBy: text("approved_by").references(() => employees.employeeId),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    uniqueIndex("academic_sections_uq")
      .on(t.session, t.className, sql`lower(${t.section})`)
      .where(sql`${t.archivedAt} is null`),
    check("academic_sections_order_ck", sql`${t.order} between 1 and 30`),
    check(
      "academic_sections_maker_checker_ck",
      sql`${t.approvedBy} is null or ${t.createdBy} is null or ${t.approvedBy} <> ${t.createdBy}`,
    ),
  ],
);

/** Class teacher and co-ordinator of one class-section. A teacher is class teacher of one only. */
export const academicClassStaff = pgTable(
  "academic_class_staff",
  {
    className: text("class_name").notNull(),
    section: text("section").notNull(),
    teacherId: text("teacher_id").references(() => employees.employeeId),
    coordinatorId: text("coordinator_id").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    primaryKey({ columns: [t.className, t.section] }),
    uniqueIndex("academic_class_staff_teacher_uq").on(t.teacherId),
  ],
);

/** A subject of a class. Deleting archives it. A new or renamed subject is approved by someone else. */
export const academicSubjects = pgTable(
  "academic_subjects",
  {
    id: text("id").primaryKey(),
    session: text("session").notNull(),
    className: text("class_name").notNull(),
    name: text("name").notNull(),
    examEligible: boolean("exam_eligible").notNull(),
    approved: boolean("approved").notNull().default(false),
    /** Who added it, or last changed its class or name. Null for the rows the migration created. */
    createdBy: text("created_by").references(() => employees.employeeId),
    approvedBy: text("approved_by").references(() => employees.employeeId),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    uniqueIndex("academic_subjects_uq")
      .on(t.className, t.session, sql`lower(${t.name})`)
      .where(sql`${t.archivedAt} is null`),
    check(
      "academic_subjects_maker_checker_ck",
      sql`${t.approvedBy} is null or ${t.createdBy} is null or ${t.approvedBy} <> ${t.createdBy}`,
    ),
  ],
);

/** School periods, numbered from 1. Times are "HH:MM". */
export const academicPeriods = pgTable(
  "academic_periods",
  {
    no: integer("period_no").primaryKey(),
    start: text("start_time").notNull(),
    end: text("end_time").notNull(),
    ...stamps,
  },
  (t) => [check("academic_periods_no_ck", sql`${t.no} > 0`)],
);

/**
 * One cell of a class routine. The unique index is the teacher clash rule: a teacher is in one class
 * only in the same day and period, even when two people save at once.
 */
export const academicRoutine = pgTable(
  "academic_routine",
  {
    className: text("class_name").notNull(),
    section: text("section").notNull(),
    day: text("day").notNull(),
    periodNo: integer("period_no")
      .notNull()
      .references(() => academicPeriods.no),
    subject: text("subject").notNull().default(""),
    teacherId: text("teacher_id").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    primaryKey({ columns: [t.className, t.section, t.day, t.periodNo] }),
    uniqueIndex("academic_routine_teacher_uq").on(t.day, t.periodNo, t.teacherId),
    check(
      "academic_routine_day_ck",
      sql`${t.day} in ('Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday')`,
    ),
  ],
);

/** What each day of one week needs for a class-section. Removing archives it. */
export const academicWeeklyPlans = pgTable(
  "academic_weekly_plans",
  {
    id: text("id").primaryKey(),
    term: text("term").notNull(),
    month: text("month").notNull(),
    week: text("week").notNull(),
    className: text("class_name").notNull(),
    section: text("section").notNull(),
    rows: jsonb("rows").notNull().default([]),
    addedBy: text("added_by").references(() => employees.employeeId),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    uniqueIndex("academic_weekly_plans_uq")
      .on(t.className, t.section, t.month, t.week)
      .where(sql`${t.archivedAt} is null`),
    check("academic_weekly_plans_term_ck", sql`${t.term} in ('Mid Term', 'Final Term')`),
  ],
);

/**
 * A teacher covering one period for another. One class has one substitute per period and a teacher
 * covers one class per period; both are unique indexes. Removing archives it.
 */
export const academicSubstitutes = pgTable(
  "academic_substitutes",
  {
    id: text("id").primaryKey(),
    date: date("cover_date").notNull(),
    term: text("term").notNull(),
    className: text("class_name").notNull(),
    section: text("section").notNull(),
    period: integer("period_no").notNull(),
    subject: text("subject").notNull().default(""),
    /** The regular teacher from the routine; empty when the period had none. */
    teacherId: text("teacher_id").notNull().default(""),
    substituteId: text("substitute_id")
      .notNull()
      .references(() => employees.employeeId),
    status: text("status").notNull().default("Assigned"),
    addedBy: text("added_by").references(() => employees.employeeId),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    uniqueIndex("academic_substitutes_teacher_uq")
      .on(t.date, t.period, t.substituteId)
      .where(sql`${t.archivedAt} is null`),
    uniqueIndex("academic_substitutes_class_uq")
      .on(t.date, t.period, t.className, t.section)
      .where(sql`${t.archivedAt} is null`),
    check("academic_substitutes_status_ck", sql`${t.status} in ('Assigned', 'Done')`),
    check("academic_substitutes_teacher_ck", sql`${t.substituteId} <> ${t.teacherId}`),
  ],
);

/** An extra class for selected students (Student IDs). Removing archives it. */
export const academicExtraClasses = pgTable(
  "academic_extra_classes",
  {
    id: text("id").primaryKey(),
    className: text("class_name").notNull(),
    section: text("section").notNull(),
    subject: text("subject").notNull(),
    date: date("class_date").notNull(),
    time: text("class_time").notNull(),
    note: text("note").notNull().default(""),
    students: jsonb("students").notNull().default([]),
    addedBy: text("added_by").references(() => employees.employeeId),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...stamps,
  },
  (t) => [check("academic_extra_classes_students_ck", sql`jsonb_typeof(${t.students}) = 'array'`)],
);

/** Weekly department meeting with its agenda points. Removing archives it. */
export const academicMeetings = pgTable(
  "academic_meetings",
  {
    id: text("id").primaryKey(),
    department: text("department").notNull(),
    title: text("title").notNull(),
    date: date("meeting_date").notNull(),
    items: jsonb("items").notNull().default([]),
    addedBy: text("added_by").references(() => employees.employeeId),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...stamps,
  },
  (t) => [check("academic_meetings_items_ck", sql`jsonb_typeof(${t.items}) = 'array'`)],
);

// ---------- Hifz/Arabic SPR, ECA clubs and Library (spr.server.ts) ----------

/** One Hifz or Arabic halaqa. Removing archives it; one with history cannot be removed. */
export const sprHalaqas = pgTable(
  "spr_halaqas",
  {
    id: text("id").primaryKey(),
    program: text("program").notNull(),
    number: text("halaqa_number").notNull(),
    room: text("room").notNull(),
    startDate: date("start_date").notNull(),
    ostadId: text("ostad_id")
      .notNull()
      .references(() => employees.employeeId),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    uniqueIndex("spr_halaqas_number_uq")
      .on(t.program, sql`lower(${t.number})`)
      .where(sql`${t.archivedAt} is null`),
    check("spr_halaqas_program_ck", sql`${t.program} in ('Hifz','Arabic')`),
  ],
);

/** A student is in at most one halaqa per program. Leaving sets removedAt. */
export const sprHalaqaMembers = pgTable(
  "spr_halaqa_members",
  {
    halaqaId: text("halaqa_id")
      .notNull()
      .references(() => sprHalaqas.id),
    program: text("program").notNull(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    primaryKey({ columns: [t.halaqaId, t.studentId] }),
    uniqueIndex("spr_halaqa_members_one_uq")
      .on(t.program, t.studentId)
      .where(sql`${t.removedAt} is null`),
  ],
);

/** Term or month target of one student. An emptied target is kept as ''. */
export const sprTargets = pgTable(
  "spr_targets",
  {
    halaqaId: text("halaqa_id")
      .notNull()
      .references(() => sprHalaqas.id),
    period: text("period").notNull(),
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    target: text("target").notNull(),
    ...stamps,
  },
  (t) => [
    primaryKey({ columns: [t.halaqaId, t.period, t.studentId] }),
    index("spr_targets_student_idx").on(t.studentId),
  ],
);

/** Daily progress of one halaqa and date. A re-submitted day archives the earlier version. */
export const sprDailyLogs = pgTable(
  "spr_daily_logs",
  {
    id: text("id").primaryKey(),
    halaqaId: text("halaqa_id")
      .notNull()
      .references(() => sprHalaqas.id),
    date: date("log_date").notNull(),
    term: text("term").notNull(),
    rows: jsonb("rows").notNull(),
    savedBy: text("saved_by")
      .notNull()
      .references(() => employees.employeeId),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    uniqueIndex("spr_daily_logs_day_uq")
      .on(t.halaqaId, t.date)
      .where(sql`${t.archivedAt} is null`),
    check("spr_daily_logs_rows_ck", sql`jsonb_typeof(${t.rows}) = 'object'`),
  ],
);

export const ecaClubs = pgTable(
  "eca_clubs",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    ...stamps,
  },
  (t) => [uniqueIndex("eca_clubs_name_uq").on(sql`lower(${t.name})`)],
);

/** Club membership of one student for one session. Leaving sets active = false. */
export const ecaMembers = pgTable(
  "eca_members",
  {
    clubId: text("club_id")
      .notNull()
      .references(() => ecaClubs.id),
    studentId: text("student_id")
      .notNull()
      .references(() => students.studentId),
    session: text("session").notNull(),
    since: date("since").notNull(),
    active: boolean("active").notNull().default(true),
    ...stamps,
  },
  (t) => [
    primaryKey({ columns: [t.clubId, t.studentId, t.session] }),
    index("eca_members_student_idx").on(t.studentId),
  ],
);

/** qty is every copy the library owns, including those on loan. */
export const libraryItems = pgTable(
  "library_items",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    category: text("category").notNull(),
    qty: integer("qty").notNull(),
    price: numeric("price", { precision: 12, scale: 2 }).notNull(),
    /** Set for a book added on the Library Items page, so a retried submit adds it once. */
    idempotencyKey: text("idempotency_key").unique(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    ...stamps,
  },
  (t) => [
    check("library_items_qty_ck", sql`${t.qty} >= 0`),
    check("library_items_price_ck", sql`${t.price} >= 0`),
  ],
);

/** One row only (id = 1). Without a row the late fine is the default in spr-rules.ts. */
export const librarySettings = pgTable(
  "library_settings",
  {
    id: integer("id").primaryKey(),
    finePerDay: integer("fine_per_day").notNull().default(10),
    updatedBy: text("updated_by").references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    check("library_settings_singleton_ck", sql`${t.id} = 1`),
    check("library_settings_fine_ck", sql`${t.finePerDay} between 0 and 1000`),
  ],
);

/** Items the Store sends to the library. Approving adds them to stock. */
export const libraryReceipts = pgTable(
  "library_receipts",
  {
    id: text("id").primaryKey(),
    itemName: text("item_name").notNull(),
    category: text("category").notNull(),
    campus: text("campus").notNull(),
    qty: integer("qty").notNull(),
    price: numeric("price", { precision: 12, scale: 2 }).notNull(),
    status: text("status").notNull().default("Pending"),
    date: date("receipt_date").notNull(),
    createdBy: text("created_by").references(() => employees.employeeId),
    approvedBy: text("approved_by").references(() => employees.employeeId),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    itemId: text("item_id").references(() => libraryItems.id),
    ...stamps,
  },
  (t) => [
    check("library_receipts_qty_ck", sql`${t.qty} > 0`),
    check("library_receipts_price_ck", sql`${t.price} >= 0`),
    check("library_receipts_status_ck", sql`${t.status} in ('Pending','Approved')`),
    check(
      "library_receipts_maker_checker_ck",
      sql`${t.approvedBy} is null or ${t.createdBy} is null or ${t.approvedBy} <> ${t.createdBy}`,
    ),
  ],
);

export const librarySales = pgTable(
  "library_sales",
  {
    id: text("id").primaryKey(),
    itemId: text("item_id")
      .notNull()
      .references(() => libraryItems.id),
    buyerId: text("buyer_id")
      .notNull()
      .references(() => students.studentId),
    qty: integer("qty").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    date: date("sale_date").notNull(),
    soldBy: text("sold_by")
      .notNull()
      .references(() => employees.employeeId),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    ...stamps,
  },
  (t) => [
    check("library_sales_qty_ck", sql`${t.qty} > 0`),
    index("library_sales_buyer_idx").on(t.buyerId),
  ],
);

/** A loan. personId is a Student ID or an Employee ID, as `kind` says. */
export const libraryIssues = pgTable(
  "library_issues",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    personId: text("person_id").notNull(),
    itemId: text("item_id")
      .notNull()
      .references(() => libraryItems.id),
    qty: integer("qty").notNull(),
    issueDate: date("issue_date").notNull(),
    dueDate: date("due_date").notNull(),
    returnedOn: date("returned_on"),
    fine: numeric("fine", { precision: 12, scale: 2 }).notNull().default("0"),
    /** What the late-fine rule gave on the day of return; `fine` is what staff charged. */
    ruleFine: numeric("rule_fine", { precision: 12, scale: 2 }).notNull().default("0"),
    issuedBy: text("issued_by")
      .notNull()
      .references(() => employees.employeeId),
    returnedBy: text("returned_by").references(() => employees.employeeId),
    idempotencyKey: text("idempotency_key").notNull().unique(),
    ...stamps,
  },
  (t) => [
    check("library_issues_kind_ck", sql`${t.kind} in ('Student','Teacher')`),
    check("library_issues_qty_ck", sql`${t.qty} > 0`),
    check("library_issues_due_ck", sql`${t.dueDate} >= ${t.issueDate}`),
    check("library_issues_fine_ck", sql`${t.fine} >= 0 and ${t.ruleFine} >= 0`),
    index("library_issues_item_idx").on(t.itemId),
    index("library_issues_person_idx").on(t.personId),
  ],
);

// ---------- School transport: routes and riders ----------
// A route is archived, never deleted. A ride is ended, never deleted, so who rode when stays known.
// Capacity is checked under a lock on the route row (transport.server.ts).

export const transportRoutes = pgTable(
  "transport_routes",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    startAddress: text("start_address").notNull(),
    endAddress: text("end_address").notNull(),
    pickupTime: text("pickup_time").notNull(), // HH:MM
    dropTime: text("drop_time").notNull(), // HH:MM
    supervisorId: text("supervisor_id").references(() => employees.employeeId),
    checkpoints: jsonb("checkpoints").$type<string[]>().notNull().default([]),
    capacity: integer("capacity").notNull(),
    ...opsArchive,
    ...stamps,
  },
  (t) => [
    uniqueIndex("transport_routes_name_uq")
      .on(sql`lower(${t.name})`)
      .where(sql`${t.archivedAt} is null`),
    check("transport_routes_capacity_ck", sql`${t.capacity} > 0`),
  ],
);

export const transportRiders = pgTable(
  "transport_riders",
  {
    id: text("id").primaryKey(),
    routeId: text("route_id")
      .notNull()
      .references(() => transportRoutes.id),
    studentId: text("student_id").references(() => students.studentId),
    employeeId: text("employee_id").references(() => employees.employeeId),
    checkpoint: text("checkpoint").notNull().default(""),
    since: date("since").notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    endedBy: text("ended_by").references(() => employees.employeeId),
    byId: text("by_id")
      .notNull()
      .references(() => employees.employeeId),
    ...stamps,
  },
  (t) => [
    check("transport_riders_person_ck", sql`(${t.studentId} is null) <> (${t.employeeId} is null)`),
    // One route per person at a time.
    uniqueIndex("transport_riders_student_uq")
      .on(t.studentId)
      .where(sql`${t.endedAt} is null`),
    uniqueIndex("transport_riders_employee_uq")
      .on(t.employeeId)
      .where(sql`${t.endedAt} is null`),
    index("transport_riders_route_idx").on(t.routeId),
  ],
);
