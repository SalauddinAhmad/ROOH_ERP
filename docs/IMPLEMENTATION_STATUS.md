# Implementation Status — verified 10 Nov 2026

Legend: **V** fully implemented & verified (tests or recorded click-test) · **I** implemented, not fully verified · **P** partial · **D** frontend demo only (browser storage) · **M** backend migration pending · **N** not implemented · **B** blocked by external requirement.

Evidence baseline: `bunx vitest run` → 14 files, 111 tests pass (27 Dec 2026: 34 files, 347 tests). 246 route files. DB health `ok` on VPS (from user screenshots, not re-checked here).

| Feature | Status | Evidence / note |
|---|---|---|
| Login page (Student/Staff), branding, PoweredBy | V | `src/routes/index.tsx`, Playwright checks earlier |
| Staff server login, PBKDF2, cookie session, rate limit | I | `auth.server.ts`; 2 unit tests; not exercised against live DB in this review |
| Server session enforcement on staff pages | I (partial) | Server logins are checked on opening and focus; demo logins are not |
| Server-side permissions | I (gate only) | `requireStaff(perm)` is ready and tested, but no module data is on the server yet |
| Demo login fallback | D | still active; demo password in `staff-data.ts` |
| Admissions & Students (17 pages), leads, CSV import | D/M | `student-store`, `lead-store` (5 tests) |
| Student master record page | I | `staff.student.$id.tsx` |
| Fees (17 pages), maker–checker, grace lock | V (logic) / D | 12 fee tests |
| Real SMS | B | provider + `SMS_API_KEY` |
| Academics (classes, routine, attendance, HW, diary, plans) | D | no academic-store tests |
| Hifz/Arabic SPR, ECA, Library | D | 2 spr tests |
| Exams & Results, class grading | V (grading) / D | 4 exam tests |
| HR & Payroll (29 pages), payslip maths | I / D | `payroll-store.test.ts`: salary changes, arrears, payslip totals, resignation |
| HR Evaluation, Recruitment, Daily Task | I / D | no talent tests |
| Finance & Accounts, reconciliation, month close | V (logic) / D | 12 finance tests |
| Purchase-bill checker | V | 12 bill-check tests |
| Store & Ops, procurement chain, transport | V (core) / D | 4 ops tests |
| Front Office (8 pages) | V / D | 7 tests |
| Settings, user logins | V / D | 14 tests |
| Academic Calendar | I / D | no tests |
| Guardian portal + OTP | V (logic) / D | 5 guardian tests; OTP not truly sent |
| Workflow engine (R1) | V / D | 14 workflow tests |
| Canteen POS/wallet | V / D | 18 tests |
| Thermal 58/80 mm receipt layout | N | |
| Staff bulk CSV import | I / B | `scripts/staff-import.ts`, rules tested; not run on a real database; needs the staff file |
| Biometric attendance → payroll | B | device export |
| Multi-computer sync | M | all stores browser-only |
| DB schema + migration + health | V | `schema.ts`, `0000_init.sql`, `/api/health` |
| Nightly backup | I | cron set up on VPS; restore drill not done |
| Restore drill / offsite copy | N | B8 |
| Real data migration from old ERP | B | school files + sign-off (`docs/migration-school-data.md`) |
| Deploy pipeline with rollback | I | `deploy.sh`; succeeded per screenshots |
| Policy sign-off (results, payroll, approvals) | B | school |

## Phases
| Phase | Status |
|---|---|
| B1 schema/migrations/health | Done |
| B2 server staff login | Code done; first DB login via CLI |
| B3 server permissions + all staff in DB + remove demo login | Gate, session check and import tool done; loading staff and removing the demo login wait for the school's list and approval |
| B4 students & guardians on server (login + OTP) | Pending |
| B5 fees + append-only ledger on server | Pending |
| B6 attendance, exams/results | Done (server writes); exam reads refreshed from the server snapshot (`exam-snapshot.server.ts`, not committed) |
| B7 HR/payroll, ops, canteen, rest | In progress: Batch 4 on branch `feat/b7-workflow-settings` (migration 0031, not yet applied): workflow and school settings on the server (`workflow-rules.ts`, `workflow.server.ts`, `workflow.functions.ts`, `settings-rules.ts`, `settings.server.ts`, `settings.functions.ts`). Requests: purchase, leave, discount, warning and incident are routed by `approverFor`; nothing is auto-approved (purchase and leave stay pending until a different approver decides; requester cannot decide own). Tasks: created from a template, started, blocked, submitted only with evidence when the template requires it; the reviewer must not be the assignee (maker ≠ checker). Visibility: `canSeeRequest` — `restricted_hr` (subject, requester, approver, Chairman, Principal), `restricted_finance` (requester, approver, Chairman, Accounts Officer, finance app roles; everyone else refused), `restricted_safety` (accused never; DSL, requester, Chairman), unknown value refused. **Difference from the browser store:** `workflow-store.ts` has no `restricted_finance` rule (it applies only `restricted_hr` and `restricted_safety`, and shows other records to everyone). The server is stricter; the UI still uses the browser store until it is rewired. Settings (`module.settings`): school, sessions (one active session via a partial unique index; overlaps refused), ID prefixes, attendance periods, staff logins (username unique; login change bumps `auth_version`; password min 8 chars and never written to audit; `EMP-000` cannot be disabled or demoted; only super admin may set a super admin login). Every write is idempotent (fingerprint; same key + same payload replays, different payload refused) and writes `audit_log`. Append-only: `wf_evidence`, `wf_audit`, `st_write_keys`. Checks: workflow-rules.test.ts, workflow-settings.server.test.ts (PGlite on all migrations incl. 0031; repeat-submit cases are sequential on one connection, so they prove the replay path, not multi-connection lock contention). Not done in this batch: request edit and task cancel on the server; closed-period checks (no money in workflow); deletes (status flags only); school and session delete. Earlier, Batch 3 on branch `feat/b7-ops-store` (migration 0030, not yet applied): store, deals and procurement on the server (`ops.server.ts`, `ops.functions.ts`, pure rules in `ops-rules.ts`). Sale and purchase bills (`recordDeal`) and part-payments (`recordDealPayment`) run in one transaction: stock rows locked in id order, a sale cannot take stock below zero (also a DB CHECK), a purchase sets the buy price, and any paid amount becomes a Pending money entry only (income for sales, expense for purchases). Procurement chain: requisition (maker ≠ checker on approval) → comparative statement (needs an approved requisition, at least three priced quotes, a chosen supplier among them; rejecting returns the requisition to Approved) → PO (needs an approved CS; requisition becomes Ordered; VAT/tax 0–50%) → receive → FR (total ≤ PO total, non-rejected FRs summed) → SP (needs an approved FR, PO received, total within the FR's remaining amount). Approving an FR moves no money; approving an SP needs `finance.approve`, the school limit (super admin only above it) and posts one Pending expense per line. Every keyed write has an idempotency key with a payload fingerprint: a repeat returns the first result, a changed payload is refused. Every write runs under `module.operations` and writes `audit_log`. Closed months are refused inside the transaction. Rules and tests: ops-rules.test.ts (15), ops.server.test.ts (8, PGlite; repeat-submit cases are sequential on one connection, so they prove the replay path, not multi-connection lock contention). Browser `ops-store.ts` unchanged. Not yet on the server: stock count and adjustments, bill returns, party and product masters, and the UI rewiring of store and procurement pages. Earlier, Batch 2 on branch `feat/b7-canteen` (migration 0029, not yet applied): canteen wallet and stock on the server (`canteen.server.ts`, `canteen.functions.ts`). Every write runs in one transaction with row locks (`FOR UPDATE`, items locked in id order) and an advisory lock on its idempotency key, so a double click or retry returns the first result. Top-up needs `canteen.wallet`; the receipt reference is unique case-insensitively. Checkout needs `canteen.sell`; checks frozen wallet, blocked items, balance, daily limit (refunded sales excluded), closed period, cash tendered and stock. Wallet liability is kept in `canteen_wallets.balance`, never as revenue. Stock receive, waste and count need `canteen.stock` and cannot go negative. Refund: requester asks (`canteen.sell`), another employee decides (`canteen.refund`; maker ≠ checker against requester and sale maker; approval rule via `finance.approve` and the school limit); wallet sales are credited back and stock restored only when asked. DB guards: append-only ledger/stock/sale-line tables, non-negative balance and stock CHECKs, one open refund per sale, refund decider ≠ requester. Rules and tests: canteen-rules.test.ts, canteen.server.test.ts (PGlite; "concurrent" cases run on one connection, so they prove serialised outcomes, not multi-connection lock contention), canteen-store.test.ts (browser store unchanged). Default roles: only `super_admin` holds `canteen.*`, so canteen staff need a role grant before they can sell. Not yet on the server: cash shifts (open/close/difference), cash settlement to finance, cash-refund drawer check, UI rewiring of canteen pages, wallet and checkout reads. Earlier, Batch 1 on branch `feat/b7-payroll-hr` (migration 0028, not yet applied): pay profile gross changes only by an approved salary change (maker ≠ checker, gross set in the same transaction); overtime, festival and adjustment per month; leave request decided by HR (applicant cannot decide, also a DB CHECK); check-in only by the staff member or HR; resignation and exit interview; letters (append-only). Server-side `aitOfPure` and `payslipTotals` in `payroll-maths.ts`, tested against the browser `aitOf`. Rules and tests: hr-payroll-rules.test.ts (8), payroll-maths.test.ts (6), hr-payroll.server.test.ts (11). UI is NOT yet rewired: the screens still use browser stores, and attendance, leave and check-in inputs used by `payslipOf` remain browser-only. Earlier: salary sheet workflow on the server (F30–F31); academic lesson plans, diary and project groups on the server (migration 0027, not yet applied); salary inputs, increments and settlements still browser-only; academic class-section and subject removal/rename now checks lesson plans, diary and project groups on the server (academic-usage.server.ts, 5 tests); tasks, routine, extras, weekly and substitutes still browser-only |
| B8 restore drill + offsite encrypted backup | Pending |


> Verified 10 Nov 2026: 13 tables (schema.ts), 111/111 tests (bunx vitest run); 27 Dec 2026: 347/347. Not production-grade: only staff auth is server-side. Concurrency, browser-storage migration, disaster recovery and unverified claims: see `docs/MIGRATION_SAFETY.md`. Rule precedence: AGENTS.md and src/lib/AGENTS.md win over this file if they ever differ.
