# Progress log

Newest first. Added by `scripts/sync.py --log`. Keep entries short and true: done is not the same as deployed or verified.

## Where the project stands (baseline, 5 Dec 2026)
- Done: all old-ERP screens (189 pages) plus canteen, workflow and guardian portal; business rules in browser stores; database schema (13 tables) and server staff login; deploy pipeline to the school server.
- Not done: server-side data and permissions for every module (steps B3–B8), real data migration, SMS, restore drill, school sign-off. See `status-and-known-issues.md`.

<!-- entries -->

## 2027-01-02 — Wave 3 pushed on feat/erp-server-wave3; last change was the settings note in src/lib/AGENTS.md
- Pending: owner decisions, importer for old browser data before any merge to main, browser test of the remaining flows
- Checks: vitest 123 files / 1131 tests, tsc, eslint and build passed before the final docs-only commits

## 2027-01-02 — Wave 3 complete on feat/erp-server-wave3 (not merged, not deployed): review fixes committed, browser smoke test on a temporary local database done and that database removed, final checks re-run after an app restart; status and known-issue docs being written
- Pending: docs commit, push of feat/erp-server-wave3, owner decisions, importer for old browser data before any merge to main
- Checks: vitest 123 files / 1131 tests passed, tsc clean, eslint clean, node-server build ok; earlier: real PostgreSQL 17 concurrency and upgrade from main, browser load of 105 staff routes at two widths plus main save flows

## 2027-01-02 — Wave 3 independent review done and confirmed defects fixed in local commits on feat/erp-server-wave3 (not pushed or merged); re-check on real PostgreSQL passed and found three smaller defects, now being fixed
- Pending: three re-check fixes, production build, Wave 3 browser test, docs, push; owner decisions from the review
- Checks: after the review fixes: vitest 1127/1127 passed, tsc and eslint clean; re-check: concurrency scripts and upgrade from main on real PostgreSQL 17; build and browser not run yet

## 2027-01-02 — Wave 3 module build committed on feat/erp-server-wave3 (not pushed, merged or deployed): settings/branches, leads, talent, store and procurement, transport, workflow, HR/payroll, finance heads, library Add Book, fee access and Karz signer rules. Independent review, real PostgreSQL concurrency and upgrade tests now running
- Pending: review findings and fixes, build, Wave 3 browser test, docs, push of the wave3 branch; old browser data is not imported
- Checks: Builder agents reported vitest passing, last 121 files / 1114 tests, tsc and eslint clean (PGlite only); not yet re-run by the main session; no browser or real PostgreSQL test of Wave 3 yet

## 2027-01-02 — Wave 3 started on feat/erp-server-wave3 (not merged, not deployed): audit done; Wave 2 screens smoke-tested in a browser against a temporary local PostgreSQL; module build still in progress
- Pending: Wave 3 module build (in progress), double-click message on saved forms, full checks, migration and concurrency tests, Wave 3 browser test, docs
- Checks: Wave 2 build: browser route sweep and a few flows on synthetic data; no test suite run by this session for Wave 3 yet

## 2027-01-02 — Wave 2 finished on feat/erp-server-wave2: five module groups on PostgreSQL, finance and concurrency fixes, docs updated.
- Pending: Browser check of the new screens; owner decisions in docs/KNOWN_ISSUES.md; next wave (settings, leads, talent, ops, workflow, HR/payroll/finance remainder, data import). Not merged, not deployed.
- Checks: vitest 115 files / 1075 tests; tsc; eslint .; node-server build; PostgreSQL 17 migration scratch and upgrade; concurrency 131/131

## 2027-01-02 — Wave 2 verification started: finance fixes done; tests, tsc, eslint, build and PostgreSQL 17 migration (scratch and upgrade, identical schema) passed.
- Pending: Concurrency and browser flow results, fixes from them, docs, push. Not pushed, merged or deployed.
- Checks: vitest 113 files / 1056 tests; tsc; eslint .; node-server build; migrations 0000-0043 on temp PostgreSQL 17

## 2027-01-02 — Wave 2: academics, exams, guardian portal, SPR/library and front office/calendar moved to the server and reviewed (commits up to bb9e75e). Karz HR step access and finance screen fixes started.
- Pending: Finance fixes; real PostgreSQL migration, upgrade and concurrency checks; build and browser flows; docs; push. Not pushed, merged or deployed.
- Checks: Reported by the module review agent at bb9e75e: 108 files / 1031 tests, tsc clean. No build, browser or real PostgreSQL run yet.

## 2027-01-02 — Wave 2 in progress: commits so far 4 on feat/erp-server-wave2, including academics on the server and the guardian sign-in crash fix (de91a89, checked on a broken temp database: only a generic message reaches the screen).
- Pending: Remaining module steps; then Karz HR step-only access, budget duplicate guard, server load on petty/karz/bill/budget pages; full checks, docs, push. Not pushed, merged or deployed.
- Checks: Targeted guardian/rate-limit tests 29 passed and the masking check above. Full suite not run by me on the work in progress.

## 2027-01-02 — Wave 2 in progress: academics setup moved to the server (4bfddfb); guardian sign-in crash on PostgreSQL fixed (de91a89); finance and guardian screen test done and found finance screen bugs that are not yet fixed.
- Pending: Finish academics review, exams, guardian portal, SPR/library, front office/calendar; fix finance screen bugs (budget double-click, pages not loading server data, bill form reset, stale balance cards; Karz HR access needs the owner's decision); verification, docs, push. Not pushed, merged or deployed.
- Checks: Guardian and rate-limit tests 29 passed; rate limit checked on PostgreSQL 17. Full suite not run on the current work in progress.

## 2027-01-02 — Wave 2 started on feat/erp-server-wave2 (in progress, nothing committed yet): module audit done; academics tables and migrations being written; finance and guardian screen tests running.
- Pending: Finish academics, exams, guardian portal, SPR/library, front office/calendar, verification, docs. Not merged, not deployed.
- Checks: Baseline before the changes: bunx vitest run 100 files / 963 tests and node-server build passed. The work in progress is not yet verified.

## 2027-01-01 — Approval limit is re-read on page change and tab focus; fee approval page redraws when it arrives.
- Pending: Draft PR to main; pre-merge VPS steps. Not merged, not deployed.
- Checks: bunx vitest run 100 files / 963 tests; tsc; eslint; node-server build

## 2027-01-01 — Review follow-up on fix/pg-smoke-bugs: staff panel copies the server approval limit into the browser checks; only the Chairman can edit the limit card; deploy.sh failure message says where to look.
- Pending: Draft PR to main; pre-merge VPS steps. Not merged, not deployed.
- Checks: bunx vitest run 100 files / 963 tests; tsc; eslint; node-server build; temporary PostgreSQL 17 check of the approver browser limit

## 2027-01-01 — Pre-merge fixes on fix/pg-smoke-bugs: Settings → Users redirects to Staff logins; deploy.sh stops when a migration fails; Roles & Access saves the approval limit on the server (first save is always written).
- Pending: Draft PR to main; before merging: VPS backup and migration count, approval limit saved, browser canteen data, sync-from-academy state on GitHub. Not merged, not deployed.
- Checks: bunx vitest run 99 files / 961 tests; tsc; eslint on changed files; node-server build; temporary PostgreSQL 17 browser check

## 2027-01-01 — fix/pg-smoke-bugs: 11 finance pool-deadlock sites pass tx, guard test db-tx-guard; Staff logins row layout; server login replaces stale browser off flag
- Pending: not merged or deployed; Settings > Users actions do not affect server logins; deploy.sh still hides a failed migration
- Checks: vitest 97 files/957 pass, tsc and eslint clean; PostgreSQL 17.12 14x concurrency on 11 functions: old hung, fixed passed; browser check of staff rows and re-enabled login

## 2027-01-01 — Integrated fix/a17-role-escalation (with S9) into int/erp-server-core; canteen_cashier is Super Admin only; HR can no longer switch a protected login back on; committed on int/erp-server-core.
- Pending: Browser check and migration rehearsal before any merge to main; password reset after promotion, sign-in ID collision, ignored role selector, and the any-staff workflow/attendance items.
- Checks: vitest 96 files / 952 tests pass; tsc exit 0; eslint clean on changed files

## 2027-01-01 — Merging fix/a17-role-escalation into int/erp-server-core; canteen_cashier is now Super Admin only; merge not committed yet.
- Pending: Role-path and merge review running; then docs, commit and push int/erp-server-core only.
- Checks: vitest 96 files / 951 tests pass; tsc exit 0; eslint clean on edited files

## 2027-01-01 — Added the canteen_cashier role (canteen.topup, canteen.settle), blocked own-wallet top-up, added the counter customer list; committed on fix/canteen-cashier-perms.
- Pending: Merge with fix/a17-role-escalation (add canteen_cashier to SUPER_ADMIN_ONLY_ROLES) before deploy; owner decision on canteen history visibility; pre-existing any-staff issues listed in IMPLEMENTATION_STATUS; browser check.
- Checks: vitest 93 files / 907 tests pass; tsc exit 0; eslint clean on changed files

## 2027-01-01 — Added canteen_cashier role with narrow canteen.topup and canteen.settle permissions, with server tests; not committed yet.
- Pending: Access and merge review running; then fix findings, IMPLEMENTATION_STATUS, commit and push fix/canteen-cashier-perms.
- Checks: vitest 93 files / 904 tests pass; tsc exit 0; eslint clean on changed files

## 2027-01-01 — Canteen cash shifts on the server (migration 0033, open/close, drawer checks, Pending-only settlement, shift UI), reviewed by agents and fixed; committed on feat/ui-rewire-canteen-shifts.
- Pending: Owner decisions: shift shortage/overage hand-over, negative net after refunds, force-close, canteen cashier role. Before deploy: back up, run 0033, close browser-held shifts. Check screens in a browser and on PostgreSQL 17.
- Checks: vitest 92 files / 896 tests pass; tsc exit 0; eslint clean on changed files; db:generate reported no schema changes

## 2027-01-01 — Fixed confirmed canteen-shift review findings: closed-shift NULL check, stale expected at close, replay of a rejected settlement, unconfirmed write keys; added tests for the gaps. Not committed yet.
- Pending: Recheck of the fixes in progress; then IMPLEMENTATION_STATUS, commit and push feat/ui-rewire-canteen-shifts. Owner decisions: shift shortage/overage, refund-only negative net, force-close, canteen cashier role. Not checked in a browser.
- Checks: vitest 91 files / 893 tests pass; tsc exit 0; eslint clean on changed files; db:generate reports no schema changes

## 2027-01-01 — Canteen cash shifts moved to the server (migration 0033, open/close, drawer checks, Pending-only settlement, shift UI) on feat/ui-rewire-canteen-shifts; not committed yet.
- Pending: Multi-agent review in progress; fix confirmed findings, update IMPLEMENTATION_STATUS, commit and push the branch. Screens not checked in a browser.
- Checks: vitest 91 files / 891 tests pass; tsc exit 0; eslint clean on changed files

## 2027-01-01 — Canteen screens rewired to the server (menu item, stock, top-up, wallet controls, checkout, refunds), fail closed; added saveMenuItem, loadCanteen and refund replay on the server. Legacy browser canteen data is not shown or migrated; guardian portal canteen shows an unavailable notice.
- Pending: Server cash shifts and settlement; server-side shift and drawer checks; guardian canteen read; browser check of the canteen screens; add menu items on the server before use.
- Checks: vitest 90 files / 884 tests pass; tsc exit 0; eslint clean on changed files

## 2027-01-01 — Summary and Transaction Reports read from the server (finance_ledger range and approved fee lines joined to charge type); summaryByHead pure helper with concrete totals; Accounts Reports was already server (monthEndView). Browser finance.reconcile and closeMonth kept and marked deprecated: test-only callers remain.
- Pending: monthSummary and browser closeMonth are deprecated and test-only; remove them with the browser closing tests in a later change; reports not checked in a browser.
- Checks: vitest 89 files / 878 tests pass; tsc exit 0; eslint clean on changed files

## 2027-01-01 — Reconciliation save now goes to the server (saveReconciliationFn had no caller before, so reconciliations never reached month-end). Book balance, difference helper and saved history read from the server; fail-closed notice. Transfer balance cards read server cash book rows. Tests: saved reconciliation list, difference values.
- Pending: Summary, Transactions, Reports and monthSummary still use browser ledger; reconciliation and transfer screens not checked in a browser; browser finance.reconcile/closeMonth code unused but still in the store.
- Checks: vitest 89 files / 875 tests pass; tsc exit 0; eslint clean on changed files

## 2027-01-01 — Finance cash book, Daily report and month-end read from the server: loadCashBookFn (finance_ledger rows) and loadMonthEndFn (monthEndView, same checks as closeMonth via monthEndFacts). Fail-closed notices replace old numbers. Pure monthRollup and cashSourceLabel with tests; PGlite test for cash book and month close.
- Pending: ReconciliationPage, Summary, Transactions, Reports and BalanceCards on other pages still use browser ledger(); browser check of error states not done.
- Checks: vitest 89 files / 873 tests pass; tsc exit 0; eslint clean on changed files

## 2027-01-01 — Fee refresh surfaces server errors (refreshFees returns the problem, FeeSyncNotice shown on collected and approval pages; collected page loads from the server on open and hides stale totals; approval blocks decisions while not loaded). checkApproval now runs inside the decision transaction (tx passed in); idempotency test runs the real approval-limit path without the mock.
- Pending: Fee cache still read between refreshes; balanceOf/studentDues and finance ledger run on the browser cache; no client idempotency key on decisions; concession decisions and charge void have no key; no UI test for the error state.
- Checks: vitest 88 files / 865 tests pass; tsc exit 0; eslint clean on changed files

## 2027-01-01 — Fees collect and approval: server replay for a repeat receipt decision by the same approver (no second ledger line); approval page ignores a second click while a decision is in flight; tests for decision replay, refused different decision, and maker-checker on own collection; checkApproval mocked in the idempotency test (PGlite single connection).
- Pending: Fee cache (fee-store.ts) and balanceOf/studentDues still browser-side; finance-store ledger built from browser cache; collected view browser-only; decisions have no client idempotency key (replay is state-based); concession decisions and charge void have no key.
- Checks: vitest 88 files / 864 tests pass; tsc exit 0; eslint clean on changed files

## 2027-01-01 — A17 role escalation: HR can no longer give or change Super Admin-only roles (super_admin, head_accountant, hr_admin, accountant) in changeStaffRole, createStaffAccount, resetStaffAccountPassword, createStaffDirectory and saveStaffLogin. Role selector in staff.team.tsx now built from the same rule (assignableRolesFor). Commit efc09fe; selector change committed on the same branch.
- Pending: Server-level DB tests for the write paths not written; staff.team.tsx still shows the current role of a protected holder only if it is in the list; S9 and A17 not merged or deployed; B4 students and guardians on server still to do; UI rewiring step 1 (Fees collect and approval) next on a fresh branch.
- Checks: bunx vitest run: 90 files, 901 tests, all pass. bunx tsc --noEmit: exit 0. eslint on changed files: exit 0.

## 2027-01-01 — S9 verified: bun install, vitest 89 files / 867 tests pass, tsc exit 0, eslint clean on changed files. Formatting fixed with eslint --fix on the two new files. IMPLEMENTATION_STATUS baseline corrected.
- Pending: Commit to branch fix/s9-staff-login-fail-closed (not main) and push that branch; deploy not done; A17 role escalation fix next; B4 students and guardians on server still to do.
- Checks: bunx vitest run: 89 files, 867 tests, all pass. bunx tsc --noEmit: exit 0. eslint on changed files: exit 0.

## 2027-01-01 — S9 fix in login: a server error or database outage on staff sign-in now shows an error and no longer falls through to guardian login. New pure module src/lib/staff-login-outcome.ts (routing rule + unavailable answer), test file staff-login-outcome.test.ts (6 cases), auth.functions.ts catch returns error, index.tsx stops unless no-account.
- Pending: Run bun install, bunx vitest run, bunx tsc --noEmit; commit when owner allows; dead browser staff login code (findEmployee plaintext branch, saveStaffSession without password) still present; no-DB dev path still goes to guardian login.
- Checks: NOT RUN: no node_modules, so vitest and tsc were not executed. Change verified by reading the diff only.

## 2027-01-01 — Batch 5 review fixes: lost-race refusals on lead moves, activities, evaluation decisions and visitor check-outs; venue clash lock and trim; Admitted keeps Form No; invalid calendar date refused
- Pending: Multi-connection race tests (needs a second DB connection); student and recruit feedback; request edit and cancel; task edit and delete
- Checks: vitest 88 files / 861 tests pass; tsc exit 0; eslint clean on changed files

## 2027-01-01 — B7 Batch 5: HR talent, front office and admission leads on the server (migration 0032, shared idempotent write guard, rules and PGlite tests)
- Pending: Batch 6 final audit; UI rewiring of talent, front and lead pages; student and recruit feedback; request edit/cancel; task edit/delete; migration 0032 not yet applied to the live DB
- Checks: bunx vitest run: 88 files, 858 tests pass; bunx tsc --noEmit exit 0; eslint on Batch 5 files clean (after --fix)

## 2027-01-01 — B7 batch 4 on feat/b7-workflow-settings: workflow and school settings on the server (migration 0031 with wf_*/st_* tables and triggers; workflow and settings server modules and wrappers; canSeeRequest restricted_finance rule fixed and tested; PGlite tests for approvals, evidence, maker-checker, visibility, idempotency, settings constraints); IMPLEMENTATION_STATUS updated with the browser-store restricted_finance difference
- Pending: Batch 4 not on the server: request edit, task cancel, closed-period checks, deletes; UI still on browser stores; migrations 0019-0031 not applied to any database; Batch 5 (talent, front, lead, spr, calendar) and Batch 6 (final audit) not started
- Checks: bunx vitest run: 84 files, 797 tests pass; bunx tsc --noEmit exit 0; bunx eslint on changed files exit 0 (after eslint --fix autoformat)

## 2026-12-31 — B7 batch 4 (workflow and settings), partial: added pure rules src/lib/workflow-rules.ts and src/lib/settings-rules.ts, and server module src/lib/workflow.server.ts (requests, approvals, acknowledgements, tasks, evidence-before-submit, reviews, templates, role assignments; audit rows on every write). Not committed. schema.ts edit was blocked by the auto-mode classifier, so the wf_* and st_* tables are not yet defined and workflow.server.ts does not typecheck.
- Pending: Add Batch 4 tables to src/lib/db/schema.ts (blocked, needs approval); generate migration 0031 and hand-fix breakpoints and triggers; write settings.server.ts and settings.functions.ts; write workflow.functions.ts; PGlite tests; run vitest, tsc, eslint; update docs/IMPLEMENTATION_STATUS.md; commit and push feat/b7-workflow-settings only.
- Checks: None run in this batch. Read-only checks only: confirmed dates.ts exports today and addDays, and ops.server.ts exports fingerprintOf.

## 2026-12-31 — B7 batch 3: store, deals and procurement chain on the server (ops.server.ts, ops.functions.ts, migration 0030, ops-rules.ts), with idempotency, maker-checker, step order, closed-period and SP limit rules
- Pending: B7 batch 3 UI rewiring; stock count and adjustments, returns, masters on the server; apply migrations 0019-0030 on the live DB after backup
- Checks: vitest 82 files / 773 tests pass; tsc exit 0; eslint clean on changed files

## 2026-12-31 — B7 batch 2: canteen wallet and stock on the server (top-up, checkout, stock moves, refunds, DB guards, tests)
- Pending: Batch 3 ops-store; canteen cash shifts, settlement, UI rewiring
- Checks: vitest 80 files / 750 tests pass; tsc clean; eslint clean on changed files

## 2026-12-31 — B7 batch 1 HR and payroll inputs on the server (branch feat/b7-payroll-hr, commit f282e75): migration 0028 with 8 tables, hr-payroll.server.ts and functions, payroll-maths.ts (aitOf and payslip totals), hr-payroll-rules.ts; UI not rewired yet
- Pending: Batch 2 canteen wallet and stock on the server; UI rewiring for HR/payroll; payslipOf attendance inputs still browser-only; apply migrations 0019-0028 on live only with owner approval; PR #10 merge is owner's action
- Checks: vitest run: 78 files / 724 tests pass; tsc --noEmit clean; eslint clean on changed files

## 2026-12-31 — B7 Batch 0: academic class-section and subject removal/rename now check lesson plans, diary and project groups on the server (academic-usage.server.ts, functions, client); commit 25e01ef
- Pending: Subject/section tasks, routine, extras, weekly, substitutes still browser-only; exam fresh-read on reopen not separately verified; Batches 1-6 not started
- Checks: bunx vitest run: 75 files, 699 tests pass; tsc --noEmit clean; eslint clean on changed files

## 2026-12-31 — Exams & Results: server snapshot (staff: module.exams or module.students; guardian: own child's class, rows and timetable) hydrates the browser copy on every exam page open; result maths unchanged; 15 route loaders; tests exam-snapshot.server.test.ts (9) and exam-store-hydrate.test.ts (5)
- Pending: Writes still mirror to the browser copy; result maths still runs in the browser; monthly report and admit-card pages still read the copy; migrations 0019-0027 not applied; nothing committed
- Checks: vitest 74 files / 694 tests pass; tsc exit 0; eslint exit 0 on changed files

## 2026-12-31 — B7 academics: lesson plans, diary and project groups moved to the server (migration 0027, not applied); guardian and student-record readers use server reads
- Pending: Remove browser lessons/diary/groups arrays after subjectUse/removeSection move to server; remaining Academics extras, weekly plans, routine; then modules 4-12
- Checks: vitest 72 files / 680 tests pass; tsc clean; eslint clean on changed files

## 2026-12-31 — B7 started: salary sheet workflow (send, approve, return) enforced on the server with pay_runs table; F30 no future month; maker≠checker in DB
- Pending: B7: salary inputs (attendance, leave), increments, resignations, settlements, AIT/overtime/adjustment writes to the server; sheet list read from server; apply migrations 0019–0026 later
- Checks: vitest: 70 files, 659 tests pass; tsc clean; eslint clean on changed files

## 2026-12-31 — B6 rest: coursework readers (diary, term report, promotion, student record, portal results and tasks) moved to server; termResult takes tasks as input; guardian coursework read added
- Pending: B7 HR/payroll, ops, canteen, rest; apply migrations 0019-0025 on deploy; VALIDATE NOT VALID checks; push branch to main (blocked earlier)
- Checks: vitest 68 files / 641 tests pass; tsc clean; eslint clean on changed files

## 2026-12-31 — B6 completed in code: coursework, monthly reports, promotion, publish flag, routine file and eligibility moved to server; UI rewired
- Pending: B7 HR/payroll, ops, canteen, rest; B8; apply migrations 0019-0025 only via deploy with approval; switch coursework readers off browser cache
- Checks: vitest 68 files / 639 tests pass; tsc clean; eslint clean on changed files

## 2026-12-30 — B6: exam config UI (weights, grading, class performance, behaviour, publish, eligibility, passes, schedule) now saves through exam-config server functions; passes and schedules and eligibility read from the server
- Pending: Monthly report, promotion, admit card, term report data, attendance-device flow, schedule routine file storage, publish state read from server (no load fn yet)
- Checks: vitest 67 files / 625 passed; tsc clean; eslint clean

## 2026-12-30 — B6 part 2: exam configuration moved to server (weights, grade scales, class performance, behaviour, publication, term eligibility, temporary passes with maker≠checker, timetable). Migrations 0023 (new exam tables) and 0024 (archived_at). Browser UI not yet rewired to these server calls.
- Pending: B6 still open: rewire exam UI to exam-config.functions.ts; monthly report, promotion, admit card, term report, report parameters, performance summary, attendance-device flow; B7 for promotion student-record writes.
- Checks: bunx vitest run: 67 files / 623 tests pass; tsc clean; eslint clean on changed files; exam-config tests 17 pass

## 2026-12-30 — B6 part 1: attendance register and term exam marks moved to the server (requireStaff, module.academics / module.exams, audited, transactional). Migration 0022: NULL-safe exam_marks uniqueness (coalesce session), value checks on attendance status and marks range. Pure academic rules moved to academic-rules.ts.
- Pending: B6 rest: class performance, behaviour, monthly report, promotion, eligibility, temporary pass, schedules, grading/weights config, admit card, term report. Behaviour, monthly and promotion are still browser-only. Migrations 0019-0022 not applied to any DB.
- Checks: bunx tsc --noEmit clean; bunx vitest run 66 files / 606 tests pass (new academic-records.server.test.ts 12 pass); eslint clean on changed files; NITRO_PRESET=node-server bun run build exit 0

## 2026-12-30 — B5 (first slice): fee_payments maker≠checker check; finance_ledger direction and amount checks; updated_at set by the database on 35 tables (migration 0021, NOT VALID checks)
- Pending: B5 left: VALIDATE CONSTRAINT on live data after checks; ledger/fee writers already append-only (0008); remaining B5 decisions with school
- Checks: vitest 65 files / 594 tests pass; tsc clean; build node-server ok; new finance-db-guards test 7 pass

## 2026-12-30 — B4: student desk (exits, TC, incidents, houses, sold forms, certificate wording) moved to server tables 0020 with permission and maker-checker checks; UI rewired
- Pending: Apply migrations 0019 and 0020 on deploy; SMS provider and SMS_API_KEY from school/IT; promotion and exam moves still cache-only until B7
- Checks: vitest 64 files / 587 tests pass; tsc clean; build node-server ok

## 2026-12-30 — Fee facilities, members, discount types, fee settings, discount removal and invoice removal kept on the server (migration 0019)
- Pending: Academic, exam, SPR, calendar, HR, payroll, talent, ops, canteen, front, lead, workflow and settings stores still browser-only
- Checks: vitest 63 files / 573 tests pass; tsc clean; build node-server ok

## 2026-12-30 — Fee types and fee amounts moved to the server (migration 0018, fee-config.server.ts, fee-config.functions.ts); maker != checker for fee type approval
- Pending: Fee facilities, members, discount types, fee settings and invoice removal still browser-only; then academic, exam, SPR, calendar, HR, payroll, talent, ops, canteen, front, lead, workflow, settings
- Checks: bunx vitest run 62 files / 568 tests pass; tsc clean; build node-server ok

## 2026-12-30 — Guardian account-delete requests moved to the server (guardian_delete_requests, migration 0017): guardian session files the request, one pending per student, office decides with module.settings, approval closes login and ends portal sessions with audit row
- Pending: 14 browser-only modules: fee, academic, exam, SPR, calendar, HR, payroll, talent, ops, canteen, front, lead, workflow, settings
- Checks: bunx vitest run: 61 files, 559 tests passed; bunx tsc --noEmit clean; eslint clean on changed files

## 2026-12-30 — Guardian sign-in IP limit kept in the database (ip_attempts, migration 0016) so it is shared across processes and survives restarts.
- Pending: Migration 0016 runs on the next deploy (deploy.sh applies it). Old rows are pruned now and then.
- Checks: vitest: 60 files, 555 tests pass; tsc clean; eslint clean; production build passes

## 2026-12-30 — Admitted applications: server accepts Admitted only when a student record already points at the form (profile.fromForm). Browser upload sends admitted applications after their students.
- Pending: Three test files time out in beforeAll under full parallel load (guardian-session, sms-otp, petty-karz); pass alone. Raise hook timeout or serialize. Deploy of this change needs approval.
- Checks: vitest: applicant + planner tests pass; full suite 57/60 files under load, failures are hook timeouts that pass alone; tsc clean; eslint clean; production build passes

## 2026-12-30 — Browser-only students and applications can be sent to the server from Students > Student Details. Records the server already holds are skipped; Admitted applications are kept aside (server refuses that status on a new save). Each record goes through the existing server save checks.
- Pending: Admitted applications need a server rule to be uploaded; deploy and migrations 0014-0015 still need approval.
- Checks: vitest 60 files / 552 tests pass; tsc clean; eslint clean; production build passes

## 2026-12-30 — Due reminder SMS now sent from the server (Fees > Due report > Send SMS): amount and months from fee charges, phone from student record, gateway must be chosen, module.fees required, audited with counts only, max 200 per call.
- Pending: Real provider API format; SMS_API_KEY on VPS; migrations 0014-0015 and deploy need approval; legacy portal logins sign in again once; earlier overwritten draft files unrecoverable.
- Checks: vitest 59 files / 549 tests pass; tsc clean; eslint clean on changed files; production build passes

## 2026-12-29 — Dashboard: SMS gateways can be added from Fees > Guardian login code (SMS) (name, sender ID, https API URL); gateway chosen from the list; table sms_gateways (migration 0015); API key still only SMS_API_KEY on server.
- Pending: Real provider API format; SMS_API_KEY on VPS; migration 0014 and 0015 + deploy need approval; legacy portal logins sign in again once; earlier overwritten draft files unrecoverable.
- Checks: vitest 59 files / 548 tests pass; tsc clean; eslint clean on changed files

## 2026-12-29 — Per-IP limit (60 per 10 min) on guardian sign-in and code check; SMS status shown from server; browser SMS provider fields replaced by pointer to server card; due report reads server provider.
- Pending: Real SMS provider API format; SMS_API_KEY on VPS; migration 0014 + deploy; legacy portal logins sign in again once; draft files overwritten earlier are unrecoverable.
- Checks: vitest full suite; tsc clean; eslint clean on changed files

## 2026-12-29 — Guardian login codes (SMS) moved to the server; dashboard card in Fees & SMS Settings saves code on/off, provider, sender, API URL, validity, tries, resend wait and message. API key stays in SMS_API_KEY.
- Pending: Real SMS provider request format not verified; set SMS_API_KEY on VPS; deploy and apply migration 0014; consolidate browser due-reminder SMS card with server card; IP rate limit on guardian sign-in and OTP sends.
- Checks: vitest 58 files / 544 tests pass; tsc clean; eslint clean on changed files

## 2026-12-29 — Guardian portal sessions: server cookie rooh_gid, checked on every portal load; ended by sign-out, password reset, login closed, student not Active or expiry
- Pending: Guardian OTP still browser-only; the cookie is issued at password success before the SMS step; legacy browser-only portal logins must sign in again
- Checks: tsc clean; eslint clean; vitest 57 files / 533 tests pass

## 2026-12-29 — Students, admissions, applicants and guardian logins now save through server functions (step 1 and step 2 of the server move)
- Pending: Migrate legacy local student and applicant records to the server; guardian portal session cookie; SMS OTP service; promotion in exam-store still local
- Checks: bunx tsc --noEmit clean; eslint clean; bunx vitest run 56 files / 525 tests pass

## 2026-12-29 — Students on the server: student master record save/list with students.manage / students.view checks, audit rows, profile hidden from non-managers
- Pending: Guardian and applicant data, attendance, exams, HR, canteen still browser-only
- Checks: vitest 54 files / 511 tests pass; tsc clean

## 2026-12-29 — Fee forward, collect and approval now go through the server (addChargesFn, collectFeeFn, decideFeeReceiptFn); fee list hydrates from loadFeeStateFn on staff sign-in
- Pending: Browser-tested fee screens against live DB; PGlite test for loadFeeState; migrations 0008-0012 live check
- Checks: bunx vitest run: 53 files, 506 tests pass; bunx tsc --noEmit clean; eslint clean on changed files

## 2026-12-29 — Fee charges: addCharges returns the server rows (id, inserted flag) so the browser can key its invoices to server ids
- Pending: Browser fees.forward to call addChargesFn; collect and approve via server; load fee lists from server
- Checks: vitest 53 files / 506 tests pass; tsc clean; eslint clean

## 2026-12-29 — Income and expense submits reuse one key per identical pending request (was a new random key per call, so a retry wrote a duplicate row); tests for retry and for freeing the key
- Pending: Fee collection still browser-only (no UI caller of collectFee); fee/income/expense keys reset on reload; migration 0008-0012 live check; VALIDATE CONSTRAINT 0008; canteen and guardian OTP need owner decisions
- Checks: vitest 53 files 506 pass; tsc clean; eslint clean on changed files

## 2026-12-29 — Review fixes: replay refuses reused key with different details or another user; opening balance needs confirm; store drops key after any server answer
- Pending: Fee/income/expense idempotency not added; migration 0008-0012 live check; VALIDATE CONSTRAINT 0008
- Checks: tsc clean; eslint clean; vitest 53 files 504 tests pass incl. replay mismatch and opening tests

## 2026-12-29 — Chairman-only opening balance card on Transaction Accounts; store wrapper setOpeningBalance calls server fn
- Pending: Opening UI not browser-tested (needs DB); migration 0008-0012 live check; VALIDATE CONSTRAINT 0008
- Checks: tsc clean; eslint clean; vitest 53 files 502 tests pass

## 2026-12-29 — Store sends idempotency keys for petty assign, petty line and karz repay; key kept on failure, freed on success, fingerprint-bound
- Pending: Keys reset on page reload (in-memory); migration 0008-0012 live apply not verified; VALIDATE CONSTRAINT 0008; opening balance UI
- Checks: tsc clean; eslint clean; vitest 53 files 502 tests pass incl. finance-keys.test.ts

## 2026-12-29 — Idempotency keys added for petty advance, petty line and karz repayment (migration 0012, optional key on server functions, replay returns first result)
- Pending: UI does not send idempotency keys yet; migration 0008-0012 live apply not verified; VALIDATE CONSTRAINT 0008; opening balance UI
- Checks: tsc clean; vitest 52 files 499 tests pass incl. finance-replay.server.test.ts

## 2026-12-29 — Petty cash, karz and finance state server tests added (PGlite, real migrations and server writes); committed to feat/finance-server-tests as 0e88fd8, not pushed
- Pending: Migration 0008-0011 live apply not verified; idempotency keys for petty assign, petty line, karz repay; VALIDATE CONSTRAINT for 0008; opening balance UI
- Checks: bunx tsc --noEmit clean; eslint on new test files clean; bunx vitest run 51 files, 498 tests pass

## 2026-12-29 — Step 7: petty cash, bills, budgets, karz and opening balances moved to the server (migration 0011 budgets table; server budget module, state read model, server functions; store actions are server-first and reload state; UI awaits them)
- Pending: Not applied to live DB: migrations 0008-0011. Idempotency keys missing for petty assign/line and karz repay. Opening balance has no UI setter. No PGlite test yet for loadFinanceState or petty/karz server rules. Nothing committed or pushed.
- Checks: tsc clean; eslint clean on changed files; vitest 49 files / 494 tests pass

## 2026-12-29 — Step 6: ops sales, purchases, payments, FR approvals and canteen settlement now post to the server first. Local state changes only after Finance accepts. Stable idempotency keys (settlement:shift, pay:deal:n, fr:id:line, deal key from UI) and in-flight locks.
- Pending: Step 6 gaps: FR partial-failure test not written yet (needs a PO and approved FR fixture); saveDeal key is per form, not per sale in server replay; transfer has no idempotency key; budget, petty cash, bills, karz and opening balance still browser-only (step 7).
- Checks: bunx tsc --noEmit: 0; eslint on changed files: 0; bunx vitest run: 48 files, 491 tests pass

## 2026-12-29 — Finance UI: income, expense, transfer and approve now call the server; finance list pages load from the server on open
- Pending: Canteen and ops postings (step 6); petty cash, bills, karz, budget, opening balance (step 7); transfer idempotency key; apply migrations 0008-0010 on live DB (owner approval)
- Checks: vitest full suite; tsc ok; eslint ok on finance-ui

## 2026-12-29 — Finance store: server-backed load and submit for income, expense, transfer and decide; browser add functions kept until UI step
- Pending: Finance UI call sites switch to submit*/decideServerEntry; then canteen and ops; petty, bills, karz, opening still browser-only
- Checks: vitest 47 files 488 pass; tsc ok; eslint ok on changed files

## 2026-12-29 — Finance: migration 0010 adds detail columns to money_entries; server input and list reads for income, expense and transfers
- Pending: Finance store hydrate from server; Finance UI wired to async server calls; canteen and ops postings via server; petty, bills, karz, opening balance still browser-only
- Checks: vitest 46 files 478 pass; tsc ok; eslint ok on changed files

## 2026-12-29 — Server-side safety: append-only DB triggers for finance_ledger/audit_log (migration 0008), maker-not-checker constraints, idempotency keys for money entries and fee receipts (migration 0009), IP-level login throttle (50 fails/15 min), pruning of expired sessions and 30-day-old login attempts
- Pending: UI still uses browser stores for these calls; VALIDATE CONSTRAINT after live data check; demo login removal (needs owner approval); backup restore drill; guardian login move
- Checks: vitest 45 files / 474 tests pass; tsc clean; eslint clean on changed files

## 2026-12-28 — Month-end close button now calls closeMonthFn (server) instead of browser closeMonth; browser store is not updated after a server close, so the page shows the month as ready until reload.
- Pending: Browser closeMonth still exists in finance-store; race between posting and close not locked; no live DB test; browser store and server closed_periods can disagree until the store is switched
- Checks: tsc clean; eslint clean; vitest 42 files / 458 tests pass; no live DB run

## 2026-12-28 — Month close moved to server: finance-month-close-rules.ts (6 tests), finance-month-close.server.ts (advisory lock, date rule, pending money entries and fee receipts, month-end reconciliation per account, closed_periods row, audit finance.month_closed), finance-month-close.functions.ts wrapper.
- Pending: Race between a posting and month close not yet locked; no live DB test; browser closeMonth still in use until UI switch; push not done
- Checks: tsc clean; eslint clean; vitest 42 files / 458 tests pass; month-close rule 6 pass; no live DB run

## 2026-12-28 — Month close moved to server: pure rule finance-month-close-rules.ts (6 tests pass), finance-month-close.server.ts (advisory lock, date rule, pending Money entries and Fee receipts, month-end reconciliation per account, closed_periods row, audit finance.month_closed), finance-month-close.functions.ts wrapper. Opening balance server committed 59c7a2d.
- Pending: Full tsc, eslint and vitest run for month close not yet read (background run b5axkw0bk); commit not yet made; no live DB test; race between a posting and month close not yet locked
- Checks: month-close rule vitest: 6 pass. Full tsc/eslint/vitest: started in background, result not yet read

## 2026-12-28 — Opening balance per account moved to server as one ledger row (sourceType opening), Chairman only, once per account, before first activity
- Pending: Month close endpoint (step 3); browser opening UI and existing browser opening values still to move; opening is set by one person (open decision)
- Checks: tsc clean; eslint clean; vitest 41 files / 452 tests pass; no live DB run

## 2026-12-28 — Fee charges, concessions and receipts moved to the server (migration 0007, finance-fees.server.ts, maker-checker approval, ledger posting)
- Pending: Browser fee UI still uses fee-store; opening balances and month-close endpoint not yet on server; legacy fee_invoices/fee_payments tables from 0000 left unused
- Checks: tsc clean; eslint clean; vitest 40 files / 446 tests pass; no live DB run

## 2026-12-28 — Karz-e-Hassana loans moved to the server: karz_loans, karz_approvals, karz_repayments (migration 0006); three-step approval, Chairman payout, repayments capped at the remaining balance; server functions in finance-karz.functions.ts
- Pending: Fee payments and opening balances still browser-only; month close endpoint not started
- Checks: tsc --noEmit pass; eslint pass; vitest 39 files / 428 tests pass (karz rules: 8 new)

## 2026-12-28 — Petty cash advances, spending lines and purchase bills on server (migration 0005). Advances post cash out once and settle once; settling returns leftover cash or reimburses overspend from Cash; bills post one ledger row on payment. Maker is not checker for settling and paying; approval limit applies to bill payment.
- Pending: Step 2 remaining: karz, fee payments, opening balances. Step 3 month close endpoint after those.
- Checks: tsc exit 0; eslint exit 0; vitest 39 files 420 tests pass

## 2026-12-28 — Income, expense and transfer entries on server: money_entries and transfer_entries tables (migration 0004); pending entries post to finance_ledger only on approval, with maker not checker, approval limit and overdraw check inside a locked transaction; transfers post both legs at once; audit row per action.
- Pending: Step 2: petty cash, bills, karz, fee payments and opening balances still browser-only. Step 3 month close endpoint blocked until they are on server.
- Checks: tsc exit 0; eslint exit 0; vitest run; new rule tests for entry, decision and transfer

## 2026-12-28 — Ledger and reconciliation foundation on server: reconciliations table (migration 0003), pure ledger balance and reconciliation rules, server accountBalance and saveReconciliation with finance.close check, closed-period refusal, one-per-day unique index, audit row. Not yet on server: income, expense, transfer, petty cash, bills, karz, fee payments, opening balances, so month close endpoint is still not added.
- Pending: Move remaining ledger sources to server (incomes, expenses, transfers, petty, bills, karz, fee payments, opening balances); then month close endpoint; then browser switch.
- Checks: tsc exit 0; eslint exit 0; vitest 39 files, 406 tests pass

## 2026-12-28 — Phase 1a part 2: closed_periods table (migration 0002), pure month-close and locked-date rules, server posting-date check. No close write endpoint yet: closing needs the ledger and reconciliation checks on the server first.
- Pending: Phase 1a: server ledger + reconciliation check before close endpoint; browser switch to server limit and locks; live DB test after deploy.
- Checks: tsc exit 0; eslint exit 0; vitest 38 files, 396 tests pass

## 2026-12-28 — Phase 1a: finance approval limit moved to the server (finance_settings table, migration 0001, pure approval rules, Super Admin-only setter with audit row). Browser UI not switched yet.
- Pending: Phase 1a: closed periods on server (needs ledger on server first, browser close checks reconciliations); UI switch; DB test of setApprovalLimit against a real database; Phase 1b invoices.
- Checks: tsc exit 0; eslint exit 0 on changed files; vitest 38 files, 393 tests pass

## 2026-12-28 — Team page sync now also takes loginActive from the server when a person has a login; without a login the browser value stays. Password is still never taken from the server.
- Pending: Browser-to-server migration (section 4, owner decisions); remove dead findEmployee plaintext compare and tests (approval); live Team page and Staff logins check with owner login.
- Checks: bunx tsc --noEmit exit 0; eslint on changed files exit 0; bunx vitest run full suite pass (see result).

## 2026-12-28 — Checked the leftover legacy password writes: blank() already writes an empty password, server paths never store one. Updated the design doc to match. Live health ok after the cache-sync deploy.
- Pending: Browser-to-server migration (section 4, needs owner decisions); remove dead findEmployee plaintext compare and its tests (needs approval); browser loginActive sync; live Team page check with the owner's login.
- Checks: No code changed in this step; last full run bunx vitest run 37 files / 383 tests pass.

## 2026-12-28 — Team page merges the server staff directory into the browser cache on open. The server list returns only held values (no defaults); mergeServerStaff applies held fields and keeps browser values for missing fields; login fields are never taken from the server. Batch write via hr.upsertEmployees.
- Pending: Migration of old browser records (section 4); browser loginActive not synced from server; remove legacy plaintext password writes (blank() password 123456, hr-store syncServerStaff); live check of the Team page sync.
- Checks: bunx tsc --noEmit exit 0; eslint on changed files exit 0; bunx vitest run 37 files / 383 tests pass.

## 2026-12-28 — New staff are created on the server (createStaffDirectory, staff.manage, duplicate ID refused, audit employee.directory_create). Team page sends new and existing staff to the server before updating the browser cache.
- Pending: Team page directory cache sync (presence-aware merge); remove legacy plaintext password writes; browser-to-server migration (section 4 of STAFF_SOURCE_OF_TRUTH); live check of Staff logins panel.
- Checks: bunx tsc --noEmit exit 0; eslint on changed files 0 errors; bunx vitest run 37 files / 380 tests pass.

## 2026-12-28 — Step 2b: staff directory stores the full HR record on the server (photo, checklist, KPI, history); Team page saves existing staff through updateStaffProfileFn before the browser cache; role and login controls in the Staff logins panel use server functions.
- Pending: New-staff server create; Team page directory cache sync (presence-aware merge); remove legacy plaintext password writes; browser-to-server migration (section 4 of STAFF_SOURCE_OF_TRUTH).
- Checks: bunx tsc --noEmit exit 0; eslint on changed files 0 errors; bunx vitest run 37 files / 378 tests pass.

## 2026-12-28 — Staff logins panel: change role and turn login on/off through the server functions; plaintext 123456 default removed from new staff form
- Pending: Profile save and directory cache sync from server (needs decision on profile shape and size limit: checklist objects, KPI, photo base64 vs 20000-char cap)
- Checks: bunx vitest run 37 files 373 pass; bunx tsc --noEmit exit 0; eslint clean on staff.team.tsx

## 2026-12-28 — Step 2b: server staff directory (list, profile, role change, login on/off) with rules and 13 tests; directory-only staff allowed
- Pending: Browser cache and UI wiring to the new server functions; migration of old browser staff records (export, import, reconcile)
- Checks: bunx vitest run 37 files 373 pass; bunx tsc --noEmit exit 0; eslint on changed files clean

## 2026-12-28 — Staff logins on the server: server functions list, create and reset staff logins (requireStaff staff.manage, Super Admin only for Super Admin logins, audit lines employee.account_create / employee.password_reset). Staff page panel 'Staff logins' creates a login and shows the password once. Browser Add staff no longer says default password 123456.
- Pending: Module data is still browser-only (18 stores); plan for moving it to the database is not built. Forgot password still only says contact office. Not committed or pushed.
- Checks: bunx tsc --noEmit: exit 0. bunx eslint .: 0 errors on changed files. bunx vitest run: 36 files, 360 tests passed. Not run against the live database.

## 2026-12-28 — Lint fix: ran eslint --fix; 12 prettier formatting errors across 8 files (scripts/import-employees.ts, src/lib/employee-csv.ts, payroll-store.ts, academic/finance/ops/workflow test files, src/routes/index.tsx). No logic changed. Audit of KNOWN_ISSUES: S2 and A21 already fixed in code (demo login removed; unknown ID and wrong password give the same message).
- Pending: Not committed. Open owner decisions: A1-A3 deploy.sh and CI; A15 exam marks session key; A17 HR role escalation; D1/D2 DB constraints; D7 restore test; permission and server persistence (S1, S4, B4-B8); fee and payroll rules awaiting approval.
- Checks: bunx tsc --noEmit: exit 0. bunx eslint .: 0 errors (was 12). bunx vitest run: 35 files, 351 tests passed. vite build: success.

## 2026-12-28 — Browser demo data removed from every store seed (config kept, records cleared). All 15 test files that depended on demo data were rewritten with concrete fixtures (src/lib/test-fixtures.ts, staffFixture/seedStaff, store APIs). Full suite green.
- Pending: Store gaps found by tests: spr-store has no add-library-item API; finance-store has no opening-balance setter (tests write storage). Browsers with saved localStorage keep old data (needs clear/version step, undecided). Staff list empty in browser until server sync. Real staff CSV import at the end after --check and owner approval. Commit and PR not yet made.
- Checks: bunx vitest run: 35 files, 351 tests passed. bunx tsc --noEmit: exit 0.

## 2026-12-28 — Test fixes: payroll-store.test.ts 80/80 and fee-store, lead-store, guardian-store, talent-store tests 28/28 now pass (test files only, using src/lib/test-fixtures.ts). Canteen, finance-closing, ops, spr, workflow, student-decisions, settings and session test fixes still in progress.
- Pending: Finish the remaining failing test files (canteen, finance-closing, ops, spr, workflow, student-decisions, settings, session); fix the TS6198 unused destructuring in settings-store.test.ts; then full vitest run and tsc, skill log, commit, push, PR; browser localStorage clear/version step not decided; real staff CSV import at the end.
- Checks: bunx vitest run on payroll (80/80) and fee/lead/guardian/talent (28/28): passing per agent reports. Full suite not run yet. bunx tsc --noEmit: one error reported in settings-store.test.ts (TS6198), not yet fixed.

## 2026-12-28 — Test fixes in progress: payroll-store.test.ts now passes 80/80 using src/lib/test-fixtures.ts (test file only). Other failing test files still being fixed by agents.
- Pending: Finish fixing the remaining failing test files (canteen, finance-closing, ops, spr, fee, lead, guardian, talent, workflow, student-decisions, settings, session); then full vitest run, skill log, commit, push, PR; browser localStorage clear/version step not decided; real staff CSV import at the end.
- Checks: bunx tsc --noEmit: passed at last check. bunx vitest run/payroll-store.test.ts: 80/80 passing (agent report). Full suite NOT green yet; remaining files still in progress.

## 2026-12-28 — Removed browser demo data from module stores (students, applicants, invoices/payments, payroll salaries, staff seed, demo browser logins, leads, complaints, requests, canteen stock); kept school config; roster in staff.class built from students; attendanceLog returns real check-ins only; added test-only src/lib/test-fixtures.ts; stale demo-login comments updated.
- Pending: Fix 15 test files that still assume demo data (126 tests failing at last run; four fix agents in progress); then commit, push, open PR; browser localStorage clear/version step not decided; real staff CSV import at the end.
- Checks: bunx tsc --noEmit: passes. bunx vitest run: NOT green yet, 35 files, 126 tests failing in 15 files (last run before test fixes).

## 2026-12-28 — Added resetEmployeePassword() to src/lib/employee-import.server.ts and scripts/reset-employee-password.ts (PR #6, branch feat/reset-employee-password). Gives one existing employee a new random password, bumps auth_version and writes an audit row; the password is printed once.
- Pending: Merge PR #6; then on the VPS run the reset script for EMP000 and test login on the live site.
- Checks: bunx tsc --noEmit passed; bunx vitest run 35 files / 351 tests passed (before the sync)

## 2026-12-28 — Removed the browser-only staff login fallback from src/routes/index.tsx (commit 76f2731 on fix/remove-browser-staff-login). Staff now sign in only through the server; the demo password had still worked on live after PR #4.
- Pending: Push the fix branch and merge it to deploy; add the real admin EMP000 on the VPS; remove browser demo data in the store files; no password reset path yet.
- Checks: bunx tsc --noEmit passed; bunx vitest run 35 files / 351 tests passed (before the sync)

## 2026-12-28 — Added a staff CSV import: parser with checks (src/lib/employee-csv.ts), a DB write that never overwrites an existing Employee ID and writes an audit line (src/lib/employee-import.server.ts), a run script (scripts/import-employees.ts, --check dry run), and a header-only template
- Pending: Run the import on the VPS with the real staff CSV (not yet run against a database); remove browser demo data; decide the admin login for the first person
- Checks: bunx tsc --noEmit clean; bunx vitest run 35 files / 351 tests pass (4 new CSV tests). Import script not run against a database.

## 2026-12-28 — Removed the demo staff login buttons and demo account list from the login page (src/routes/index.tsx)
- Pending: Server admin path to create the first employee; remove browser demo data; real staff import from CSV; demo login code in session/auth comments still to clean
- Checks: bunx tsc --noEmit clean; bunx vitest run 34 files / 347 tests pass

## 2026-12-27 — Discounts apply only to bills made on or after the day the Chairman approved them; older bills keep their amount (was A10, F33).
- Pending: Next owner decision A11 (bills, transfers, petty cash and karz need no second person).
- Checks: 347 tests in 34 files pass, tsc, eslint and prettier clean

## 2026-12-27 — Fee forward duplicate rule and skipped-student list (F32), with the 346 tests
- Pending: Next owner decision A10 (a new discount changes old paid invoices), then A11 and the other open items.
- Checks: 346 tests in 34 files pass, tsc and eslint clean; browser check of the skipped list not done

## 2026-12-27 — Fee forward: a student billed twice for the same fee type and month is skipped whatever the description or kind (was A9, F32); the forward form lists who was skipped.
- Pending: Next owner decision A10 (a new discount changes old paid invoices), then A11 and the other open items.
- Checks: 346 tests in 34 files pass, tsc and eslint clean; browser check of the skipped list not done

## 2026-12-27 — Salary sheet approval (F31, was A22): HR prepares and sends the month's salary, only the Managing Director approves it or returns it with a reason; amounts are frozen while it waits; every payroll write checks permission in the store.
- Pending: Next owner decision A9 (same fee billed twice), then A10 and the other open items.
- Checks: 346 tests in 34 files pass, tsc and eslint clean, node-server build ok; send, return, resend and approve checked in the browser at 390px

## 2026-12-27 — Finished the review of F30 (salary between joining and leaving) and fixed its four findings: an absence after the last working day in a 31-day month is paid back in the settlement; a new joining date cannot be in a month submitted with the old job on the sheet; Resign C&B says when the last month was submitted without the person; Late Warning uses the late rule of the submitted sheet.
- Pending: A22 is next: a second person for the salary sheet (owner decides). Then A9, A10 and the other open items.
- Checks: 336 tests in 34 files pass, tsc and eslint clean, node-server build ok, settlement and late warning checked in the browser at 390px

## 2026-12-27 — Salary period (F30), second round: one shared calculation of what is still owed for a submitted month; the sheet keeps the attendance, leave and late rule it was made with; a new joining date after the last working day is refused until the old job is settled; overtime payroll, late warning, comparison and month inputs follow the salary sheet; Resign C&B says when nothing can be suggested
- Pending: Independent review of this round is still running, its findings are not in yet; then final checks, commit and push to chore/dev-setup; next owner decision A22
- Checks: vitest 34 files, 332 tests pass (before a last change of one message text; the 67 payroll tests pass after it); tsc and eslint 0 before that change; node-server build 0; pay pages looked at in the browser at desktop width with demo data

## 2026-12-27 — Salary period (was A7 and A23): no salary before joining or after the last working day, leave counted per month, a month that has not started cannot be submitted, last salary paid by the salary sheet only and the settlement suggests what is left over (finalPayOf).
- Pending: Independent review of this change is still running; its findings, the commit and the push follow. Then owner decision A22 (one person enters and submits payroll).
- Checks: vitest 34 files, 318 tests pass; tsc --noEmit exit 0; eslint exit 0; node-server build exit 0; salary pages checked in a local browser with test data

## 2026-12-27 — A6: a salary change counts from its start month, months already submitted are paid once as arrears with the next salary, and every change of the gross salary (first salary, raise, cut) needs a second person. Settlement and bank list read the submitted sheet. Old salaries that nobody approved are listed
- Pending: Owner decisions, next A7 with A23 (joining and leaving dates in the salary), then A22 (one person enters and submits payroll). Real staff list on the VPS, then remove the demo login
- Checks: vitest 34 files, 294 tests pass; tsc --noEmit exit 0; eslint exit 0; node-server build exit 0 (before the last label class change); browser with demo data: salary, payslip, bank list, 390 px without sideways scroll

## 2026-12-27 — Waiting items, jobs 1 and 2: number boxes in payroll keep decimals (F25), a salary increment needs another person to decide and saves who made and decided it (F26), and saved times show the Dhaka date after midnight, which also fixes the canteen daily limit (F27). Leading zeros are dropped in number boxes; the real password tests got more time on slow PCs.
- Pending: Owner answers on A1-A7 and A9-A21, one by one; O9 exam weight and grade boxes drop decimals; merge of chore/dev-setup into main (deploys the live site); real staff list and VPS access for B3.
- Checks: vitest 34 files, 271 tests pass; tsc --noEmit exit 0; eslint exit 0; node-server build exit 0; browser at 390 px: salary, allowances, canteen sales, reports and shifts, month-end, dashboard. Canteen and closing pages had no records, resign settlement had no approved case, so their date and amount cells were not seen in a browser.

## 2026-12-25 — Second review of the change, five faults fixed: calendar archive kept on save, audience text with class lists and ranges, clear message for a closed month in fee forward, true safety-report message, a section of another session can be deleted; a try without a server login is no longer counted
- Pending: Owner's decisions A1-A21 in docs/KNOWN_ISSUES.md; try staff login and import on a real PostgreSQL; real staff list, then remove the demo login; B4-B8 move module data to the server
- Checks: 33 files, 247 tests passed; tsc and lint clean; production build ok; touched pages opened at 1440 and 390 px

## 2026-12-25 — Full code check: 17 stores share one save tool; Dhaka dates, record numbers, CSV and downloads in shared files; decisions cannot be made twice or by the asker; login limit and security headers; facility amount change needs approval again; Front Office lists fit a phone; coding rules in docs/CODE_STANDARD.md, enforced by lint and 'bun run check'
- Pending: Owner's decisions A1-A21 in docs/KNOWN_ISSUES.md; try staff login and import on a real PostgreSQL; real staff list, then remove the demo login; B4-B8 move module data to the server
- Checks: 33 files, 232 tests passed; tsc and lint clean; production build ok; 217 staff and 22 portal pages opened at 1440 and 390 px

## 2026-12-25 — Mac setup guide corrected. B3 code: requireStaff(perm) middleware, server logins re-checked on open and focus, tabs follow the current login, staff list import command, safer staff-login command, no NaN for new staff.
- Pending: B3: load the real staff list on the VPS, then remove the demo login with approval. Login and import not yet tried on a real PostgreSQL; the Mac guide not yet tried on a Mac. Merge chore/dev-setup to main (deploys) needs approval.
- Checks: vitest 18 files / 143 tests pass; tsc clean; production build ok; browser check of guardian login, demo login, two tabs, server down.

## 2026-12-25 — Setup guide corrected after a test from GitHub: clone chore/dev-setup directly, because switching from main leaves CRLF files on Windows.
- Pending: Owner decision on merging chore/dev-setup into main (this deploys the live site); VPS access over SSH, read-only look first; B3 server login and permissions; about 6,400 Prettier formatting differences.
- Checks: Fresh clone from GitHub on the same PC: bun install, vitest 15 files / 117 tests, tsc and the node-server build all pass, home page 200. A clean Windows PC was not tested.

## 2026-12-25 — Repository made self-sufficient for a new PC or a new Claude account: docs/NEW_PC_SETUP.md, new README and docs index, CLAUDE_HANDOVER section 0, .env ignored, skill scripts write LF and name the right python command on Windows. Dev-setup work committed on chore/dev-setup.
- Pending: Owner decision on merging chore/dev-setup into main (this deploys the live site); VPS access over SSH, read-only look first; B3 server login and permissions; about 6,400 Prettier formatting differences.
- Checks: vitest 15 files, 117 tests pass; tsc --noEmit exit 0; docs checked by three independent agents (cold start, facts, secrets); dashboard success color checked in a browser.

## 2026-12-25 — Upstream auto-sync from academy-anchor-hub disabled in GitHub Actions; ROOH_ERP is the master repository.
- Pending: VPS access from this PC; B3 server login and permissions; about 6,400 Prettier formatting differences; dev-setup changes not committed.
- Checks: gh workflow list shows disabled_manually; no code changed in this step.

## 2026-12-25 — Dev setup on chore/dev-setup: LF line endings, Stop hook falls back to python, two dashboard colors use the success token, test baseline and typecheck command corrected. Owner chose ROOH_ERP as the repository to work in.
- Pending: Upstream auto-sync still active; B3 server login and permissions; about 6,400 Prettier formatting differences; nothing committed.
- Checks: vitest 15 files, 117 tests pass; tsc --noEmit exit 0; vite build node-server exit 0; eslint still exits 1 on formatting; dashboard colors not checked in a browser.

## 2026-12-05 — Teachers open their own class's student records; money tabs hidden for them; admin dashboard links fixed.
- Pending: My Class demo roster IDs (O2); students.view for HR and accountants (O1); server-side record check (O3).
- Checks: vitest 15 files, 117 tests pass (baseline 14/111); tsc --noEmit exit 0; vite build node-server exit 0; browser check as EMP-001 and EMP-000.

## 2026-12-05 — Fixed module registry generation to work without installed packages.
- Checks: sync.py run, --check and stop hook tried locally.

## 2026-12-05 — Created the School ERP skill: design, layout, roles and IDs, rules, code, progress log and auto-update. No application code changed.
- Pending: Fix three broken Admin Dashboard links; My Class demo roster IDs; unused students.view permission; decide master repository because of the 15-minute upstream sync; backend step B3.
- Checks: bunx vitest run on an identical copy earlier today: 14 files, 111 tests passed; role navigation checked in the local demo.
