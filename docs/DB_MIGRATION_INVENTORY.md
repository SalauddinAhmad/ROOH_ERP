# Browser store → Database inventory

Verified against the code on 28 Dec 2026 (`main` at `734a32e`). Where this file and the code disagree, the code wins. This file is step 1 of the plan to move module data from the browser into PostgreSQL. It changes no behaviour.

## 1. What is verified

- **Browser stores:** 17 files in `src/lib/*-store.ts` call `createBrowserStore`. Each keeps one JSON document in `localStorage`. (An earlier note said 18. The code has 17.)
- **Database tables:** 13, in `src/lib/db/schema.ts`.
- **Database access:** only three server files query the database: `src/lib/auth.server.ts`, `src/lib/employee-import.server.ts`, `src/lib/staff-accounts.server.ts`. They touch only `employees`, `auth_sessions`, `login_attempts` and `audit_log`. Every other table is unused by the app.
- **Dual source of truth:** staff exist in both `employees` (server login) and the `hr-store` browser document (staff directory). Adding staff in the directory does not create a login. Creating a login does not update the directory. This is the largest current inconsistency.

## 2. Table usage by app code (grep, excluding tests and `schema.ts`)

| DB table | Read or written by app code? | Notes |
|---|---|---|
| `branches` | **No** | `hr-store` (browser) holds the branch list |
| `academic_sessions` | **No** | Settings store holds sessions in the browser |
| `employees` | Yes, server: `auth.server.ts`, `employee-import.server.ts`, `staff-accounts.server.ts` | Browser `hr-store` keeps a second copy |
| `students` | **No** | `student-store` (browser) holds every student |
| `guardian_logins` | **No** | `guardian-store` holds logins and OTPs in the browser |
| `auth_sessions` | Yes, `auth.server.ts` | Staff sessions only |
| `login_attempts` | Yes, `auth.server.ts` | Staff login rate limit |
| `attendance` | **No** | `academic-store` and `hr-store` hold attendance in the browser |
| `fee_invoices` | **No** | `fee-store` holds invoices in the browser |
| `fee_payments` | **No** | `fee-store` (browser) holds payments |
| `exam_marks` | **No** | `exam-store` (browser) holds marks |
| `finance_ledger` | **No** | `finance-store` holds the ledger in the browser |
| `audit_log` | Yes, written by `employee-import.server.ts` and `staff-accounts.server.ts` | Browser `workflow-store` keeps its own audit list |

"No" means no app code reads or writes the table. Such a table cannot hold any live data today, so its contents are unknown and should be checked on the VPS (read-only) before step 2.

## 3. Browser stores, what they hold, and the target

Key names are as written in the code. "Target" is the proposed database home. Each target needs its own migration, and business rules stay in the same pure functions (CLAUDE.md §9).

| Store (key) | Top-level data | Target tables (proposed) | Risk note |
|---|---|---|---|
| `hr-store` (`rooh-hr-store-v2`) | branches, employees, rolePerms, leaves, checkins, classAttendance, homework, financeLimit | employees (exists), branches (exists), role_perms, leaves, checkins, class_attendance, homework | `rolePerms` editable in browser → privilege escalation (A17) |
| `student-store` (`rooh-student-store-v1`) | students, applicants, houses, exits, incidents, tcRequests, cert, soldForms | students (exists), applicants, exits, incidents, tc_requests, certificates | Student ID duplicates across browsers |
| `guardian-store` (`rooh-guardian-store-v1`) | logins, otps, outbox, deleteRequests | guardian_logins (exists), guardian_otps, outbox, delete_requests | Hashes and OTPs in browser |
| `fee-store` (`rooh-fee-store-v1`) | feeTypes, feeInfos, invoices, payments, discounts, discountTypes, facilities, members, receiptSeq, settings | fee_invoices, fee_payments (exist), fee_types, discounts, receipt sequence | Duplicate collection, edited receipts |
| `finance-store` (`rooh-finance-store-v1`) | incomes, expenses, transfers, reconciliations, closes, petty, bills, budgets, karz, opening, heads, seq | finance_ledger (exists, append-only), plus heads, bills, budgets, karz | Ledger editable; overdraw possible |
| `canteen-store` (`rooh-canteen-store-v1`) | items, wallets, entries, sales, moves, refunds, shifts, seq | wallet_entries, canteen_sales, stock_moves, shifts | Wallet double spend |
| `payroll-store` (`rooh-payroll-store-v1`) | profiles, runs, overtime, increments, resigns, letters, interviews, adjustments, titles, departments, designations, ait, otRate, lateRule, festival, manual | salary_profiles, salary_runs, salary_items, ait, overtime, adjustments | Salary runs editable |
| `exam-store` (`rooh-exam-store-v1`) | examMarks, grades, weights, classGrades, classPerf, behaviour, published, monthly, promotions, eligibility, passes, schedules | exam_marks (exists), exam_publications, promotions, eligibility | Published results can change |
| `academic-store` (`rooh-academic-store-v1`) | attendance, routine, periods, sections, subjects, staff, meetings, lessons, tasks, groups, extras, diary, weekly, substitutes | attendance (exists), routine, diary, tasks, groups | Attendance overwritten |
| `ops-store` (`rooh-ops-store-v1`) | customers, vendors, products, deals, requisitions, suppliers, cs, pos, frs, audit, routes, members, seq | ops_* tables | Negative stock across counters |
| `workflow-store` (`rooh-workflow-v1`) | assignments, templates, tasks, requests, audit, notices | workflow_tasks, workflow_requests, audit_log (exists) | Audit must be append-only |
| `settings-store` (`rooh-settings-store-v1`) | schools, sessions, activeSession, users, prefixes, periods | academic_sessions (exists), schools, periods | Session data is in the browser while the table is empty |
| `talent-store` (`rooh-talent-store-v1`) | evaluations, feedback, requests, applicants, tasks, seq | talent_* tables | Low money risk |
| `front-store` (`rooh-front-store-v1`) | complaints, posts, visitors, notices, events | front_* tables | Low money risk |
| `lead-store` (`rooh-lead-store-v1`) | leads | leads | Low money risk |
| `spr-store` (`rooh-spr-store-v1`) | halaqas, targets, daily, clubs, members, items, receipts, sales, issues, seq | spr_* tables | Receipts and sales need sequences |
| `calendar-store` (`rooh-calendar-store-v2`) | entries | calendar_entries | Low money risk |

Also: `session.ts` keeps the portal session in `localStorage` (`rooh-portal-student`). It should become a server-side session like `auth_sessions`.

## 4. Order of work (proposed)

Each step is a separate branch, commit, and approval. Nothing here is deployed by this document.

1. **Inventory (this file).** Done once the user has read it.
2. **Confirm the `students` and `employees` source of truth.** Decide whether `hr-store` employees become a view of the `employees` table. This removes the dual copy.
3. **Schema for the money modules first:** fee, finance, canteen, payroll. Add migrations under `drizzle/`. Never edit `0000_init.sql`. Add the CHECK constraints from `KNOWN_ISSUES.md` D1 and append-only triggers from D2.
4. **Server functions per module.** Each uses `requireStaff(perm)`, zod input, one transaction, and an audit row.
5. **Export tool.** A staff-only "export browser data" JSON per key, with SHA-256 checksum. It does not clear `localStorage`.
6. **Import tool.** Idempotent by natural key (Student ID, Employee ID, receipt number). Conflicts go to a report and are never overwritten. Seed demo rows are excluded.
7. **Reconcile** counts and money totals, browser against server, with sign-off.
8. **Switch reads** to the server. Keep the browser key read-only for 30 days, then remove it.
9. **Other modules** (talent, front, lead, spr, calendar, settings) after the money modules pass.

## 5. Open questions for the owner

- Should a staff member always have a login when added to the directory, or can directory-only staff exist (for example, guards)?
- Who signs off a reconciliation (step 7)?
- Are historical browser records needed, or only the current year?
- Can the export tool be run on the school's own computers, given that browser data lives per computer?
