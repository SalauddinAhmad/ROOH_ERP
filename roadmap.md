# Roadmap — build each ERP section in full (from docs/old-erp/scan-report.md)

- [x] Navigation UX: detailed Task Navigator PRD prepared from screenshot, current registry and saved ERP records.
- [x] Navigation UX implementation — approved light Task Navigator with search, groups, favorites/recent, desktop drawer and mobile sheet.
- [x] Navigation UX refinement: wrapping group overview without horizontal scrolling, full labels/counts, uncapped tasks/search; Academic (12), Fees Collection (15), Library navigation and section reset verified.
- [x] Replace instructional section workspace with shared usable task selection; direct Front Office visit, Lead Tracker navigation and back verified without browser errors.

- [x] Super Admin dashboard, branches & buildings, 9-section menu
- [x] Student master record: chosen redesign, saved photo, admission/assessment, fees/receipts/facilities, historical attendance, coursework/groups/extra classes/current schedules, SPR targets, clubs/library, incidents/exit/TC (desktop/mobile verified)
- [x] 1. Admissions & Students (17 pages, audited vs old ERP, branded calendar, multi-school history)
- [x] 2. Fees (17 pages: setup, forward, collect, approve, receipts, due report, discounts)
- [ ] 2b. Real SMS sending (blocked: school SMS provider + server key)
- [x] 3. Academics
- [x] 4. Exams & Results (13 pages + Grading Settings, report cards on student record)
- [x] 5. HR & Payroll: HRIS, Letters, Payroll + Payslip (29 pages)
- [x] 5b. HR: Evaluation (6), Recruitment (4), Daily Task (3)
- [x] 6. Finance & Accounts (19 pages: income, expenses, cash book, reports, budget, Karz)
- [x] 7. Front Office
- [x] 8. Store & Operations (24 pages: store, procurement chain + audit, transport)
- [x] 9. Settings (remaining pages)

- [x] Guardian app fee popup/lock linked to Fees section
- [x] Fees & SMS Settings page (real sending needs school server + provider key)
- [x] Academics: Class & Subject, Department Hub, Academic (19 pages)
- [x] Academics remaining: Hifz SPR, Arabic SPR, ECA & Club, Library (19 pages)
- [x] Next: HR & Payroll, Finance & Accounts, Front Office, Store & Inventory, System Settings
- [x] Login page: premium SaaS redesign — desktop floating split card (teal form + brand illustration), mobile-app-like UI


- [x] Mobile app-style glass sign-in screen (logo, Student/Staff toggle, Student ID, Password, Sign in) — verified mobile + desktop, sign-in flows pass.
- [x] Settings: School, Session, User Settings, User Id Prefix, Employee Attendance Period (from old ERP)
- [x] Front Office: all 8 pages from old ERP
- [x] Front Office: Lead Management (import Facebook/other leads, calls/messages timeline, pipeline to admission)
- [x] Dashboard redesign: live KPIs, money summary, 6-month fee chart, lead pipeline, attention list, events, quick actions
- [x] Dashboard: period selector (Today / This month / This session / Custom range) filtering cards, money summary and fee chart

## Old-ERP parity audit (Oct 7)
- [x] Every old page has a new page (189/189)
- [x] Print / PDF / Excel / CSV + table search on every list page (shared PageTools)
- [x] Row Edit/Delete on list pages — Library, Ops parties/products/routes, Academics subjects/sections/meetings/substitutes/lesson plans/groups/extra classes
- [x] Student Admission "Import from CSV"; attachment download on Complaints/Admission Test
- [ ] Live re-check of old ERP for fields the scan missed

## Print & PDF parity (old ERP)
- [x] Redesign shared letterhead: official logo only at left; phone, website, then address at right; Poppins, teal/gray; Print and PDF visually verified.
- [x] School pad for every table Print/PDF (logo, Uttara address, title, A4, footer, signatures), real PDF download, Copy, selected-row print
- [x] Student/Employee ID cards (front + back, CR80), Gate Pass card
- [x] Fee money receipt: Student + Office copy, amount in words, PDF
- [x] Expense & Income vouchers with 4 signatures (Approve pages)
- [x] Purchase & Petty Cash vouchers (4 signatures)
- [x] Admission form sale receipt (office + guardian copy, amount in words)
- [x] Admit cards and payslips on school pad (signatures, amount in words)
- [x] TC, program, experience, NOC certificates and HR letters on school pad

- [x] Academic Calendar page + dashboard mini calendar
- [x] Dashboard widgets inspired by prototype (next)

## Workflow Brief (R1)
- [x] Auto-complete: attendance + diary saves finish My Day tasks (linked record, still reviewed)
- [x] Task engine, My Day, Review Queue, Requests, Audit Log, Chairman 4 sections
- [x] Posts & JD Tasks screen (assign posts, acting, DSL, end post with task handover, add/retire templates)
- [x] Principal dashboard with post/department filters
- [x] R1.1: fee discount (20% policy), staff warning / zero-tolerance flow (restricted HR)
- [ ] Waiting on school: Google Sheet sample, staff list, leave policy, Hifz record sample
- [x] Purchase Bill check — rules only (suggest head, summary, missing details); no AI, no API key, runs offline
- [x] Urgent notices play an alert tone + toast once per notice for staff in that role
- [x] Safeguarding (DSL) case page: severity, actions, follow-up, close; Chairman metric links to it

## A-Z audit fixes (Oct 17)
- [x] Canteen demo: seven staff pages + guardian history; cash / Student & Employee ID wallets, menu, stock movements, recharge controls, receipts, independent refunds, shifts and pending Accounts settlement. Signed-in recharge → sale → student history → close → settlement → reload and mobile layout verified; 109 tests passed. Illustrative menu only; real school-server storage / payments and store-stock synchronisation remain blocked by the production cutover dependency.
- [ ] Legacy ERP cutover request (Oct 17): transfer real student, staff, fees, attendance and results while preserving IDs and history. Source: school office records and school-authorized exports, not dependent on old vendor; collection checklist in docs/migration-school-data.md. Blocked: actual school-supplied files, school VPS central database/API access, reconciled trial import and school approval before switching off the old ERP; never import live data into browser demo stores.
- [x] Priority 1: User Settings controls staff credentials, roles and account availability; password reset, username login, disabled-session invalidation verified in signed-in UI.
- [x] Priority 1: pending fee collections are separate from approved balances and reserve collectible dues; identified independent approval, guardian status and persistence verified; 87 tests pass.
- [x] Old-ERP gaps: full staff HR file (photo, title, file no, campus, stages, personal/NID/blood, addresses, guardian, experience), class-specific grading with ranges/remarks, half-day and joining-date salary deduction, salary comparison breakdown, duplicate-promotion block, separate admission test image + PDF.
- [ ] Staff CSV import and real biometric attendance for payroll (blocked: school staff file and attendance device export).
- [ ] School sign-off: result formula, payroll deduction and approval/access policies (blocked: school-approved examples and rules).
- [ ] Production cutover: school's VPS database, server-side authentication/permissions, backup restore drill and reconciled legacy-data import (blocked: school server access and legacy export; backend remains last).
- [x] Accounting follow-up: reconciliation, month-end closing, saved reports and discount recommendation pages; Accountant approval/deletion restrictions. Store tests passed; signed-in Senior Head Accountant reconciliation → close → reload, recommendation → Financial Aid and Accountant denied access/actions verified. Production enforcement remains part of school-server backend work.
- [x] Salary sheet: name column + header stay fixed while scrolling
- [x] Attendance: weekend special-class override, "Rest present"
- [x] Guardian app: fee popup → hideable reminder strip; bell shows count
- [x] Admission form: auto-saved draft with Restore/Discard
- [x] Cash book: Opening + In − Out = Closing cards
- [x] Requisition: 5-step progress bar with next-step button
- [ ] Multi-computer sync (blocked: central server database — backend done last)
- [x] Backend step 1: PostgreSQL schema (core, auth sessions, attendance, fees, marks, ledger, audit), migration, /api/health, deploy migration step. Next: server login (blocked for live use: DATABASE_URL on VPS).
