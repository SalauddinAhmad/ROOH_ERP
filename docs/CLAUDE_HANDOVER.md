# Claude Handover — ROOH School ERP

From: Lovable agent (senior architect role) · To: Claude Code · Date: 10 Nov 2026
Read with: `CLAUDE.md`, `AGENTS.md`, `src/lib/AGENTS.md`, `docs/PROJECT_MASTER_BLUEPRINT.md`, and the other files in `docs/`.

## 1. What the project does
A full school ERP for ROOH International School replacing an old vendor ERP: admissions, fees, academics, exams, HR/payroll, finance, store/procurement, front office, canteen POS, workflow engine, and a mobile-like guardian portal. Student ID is the master key for everything.

## 2. What is built
- 246 routes: every one of the 189 old-ERP pages has an equivalent, plus canteen, workflow, guardian portal, purchase-bill checker.
- Business rules in 17 module stores, 111 passing Vitest tests on the most sensitive maths (fees, finance, canteen, workflow, settings).
- PostgreSQL 17 on the VPS, Drizzle schema + first migration, health route, nightly backups.
- Server-side staff login (hashed passwords, HttpOnly session, DB rate limit).
- Safe deploy pipeline with build verification and rollback.

## 3. What actually works today
- UI and rules work end-to-end **inside one browser**. Data does not sync between computers.
- Live site serves correctly; DB connection `ok`.
- Staff whose accounts exist in the DB log in via the server; everyone else via demo login.

## 4. What is incomplete
Server-side permissions and session enforcement; all module data on the server; guardian server login + SMS; restore drill; real data import; thermal receipts; biometric attendance; staff CSV import. See `IMPLEMENTATION_STATUS.md` and `KNOWN_ISSUES.md`.

## 5. Recommended sequence
1. **B3 — Server authority for staff** (first task, below).
2. **B4 — Students & guardians:** student tables + CRUD; guardian password hash + OTP on server; SMS adapter behind `SMS_API_KEY` (stub until provider).
3. **B5 — Fees + ledger:** invoices/payments/discounts tables; approve = one transaction (payment status + ledger rows + audit); add CHECK constraint and append-only trigger; reuse `balanceOf()`.
4. **B6 — Attendance, exams/results:** reuse `termResult()`/`gradeOf()`; publish on server.
5. **B7 — HR/payroll, ops, canteen, remaining stores:** one module at a time, payroll and canteen wallet last-but-careful.
6. **B8 — Backup restore drill + encrypted offsite copy.** Must pass before real data import.
7. Then real data migration per `docs/migration-school-data.md`, trial run, school sign-off, cutover.

Per-module migration recipe: extract pure rule functions from the store → add tables (new migration) → server functions with `requireStaff(perm)` + zod + transaction + audit → switch the store hook to TanStack Query against the server → keep tests green and add server tests → click-test the page.

## 6. First task for Claude Code (B3)
1. Create `requireStaff(perm?)` middleware: read `rooh_sid`, `staffFromToken`, check `permsOf(role)` on the server; reject otherwise.
2. Make `staff.tsx` verify `serverMe` (when DB configured) and redirect to `/` if null.
3. Add staff import/create server functions + `scripts/` CLI for bulk load (passwords set by reset, never imported plaintext).
4. When all staff exist in `employees`, remove the demo fallback in `src/routes/index.tsx` and the seeded passwords — **with user approval**.
5. Tests for: no session → rejected; wrong role → rejected; authVersion bump → session invalid.

## 7. Decisions to preserve
TanStack Start + node-server; self-hosted Postgres; store-per-module rules; Student ID key; maker ≠ checker, never auto-approve; deposits are liabilities; append-only ledger/audit; letterhead/print pad; Task Navigator from `modules.ts`; English UI; brand tokens.

## 8. Sensitive areas
`fee-store.ts`, `finance-store.ts`, `canteen-store.ts`, `payroll-store.ts`, `workflow-store.ts`, `hr-store.ts` (permissions), `auth.*`, `db/schema.ts`, `drizzle/`, `deploy.sh`, `.github/workflows/deploy.yml`.

## 9. Run and test
```bash
bun install
bun run dev                 # local dev (vite)
bunx vitest run             # all tests (do not use `bun test`)
bunx tsgo --noEmit          # typecheck
bun run db:generate         # after schema edits (needs DATABASE_URL for migrate)
NITRO_PRESET=node-server bunx vite build   # production-like build → .output/
```
Deploy happens only by pushing to `main`; never run `deploy.sh` manually without approval.

## 10. Validate safely / avoid breaking modules
- Run tests before and after; never reduce test count.
- Change one module per PR; keep browser store working until its server version is verified.
- Never edit applied migrations; back up before production migrations.
- Click-test the changed pages and the student record page.
- Keep `/api/health` returning no private data.

## 11. Independent assessment
1. **Suitable for production?** The framework, structure and rule layer are suitable. Persistence and authorization are not yet — production readiness depends on B3–B8.
2. **Biggest risks:** browser-only authority (S1–S4); dual browser/server state during migration; concurrent money operations without transactions; untested restore; SMS dependency for guardians.
3. **Before real data:** B3, B5 (fees+ledger with transactions and DB constraints), B8 restore drill, audit log writes, import scripts with checksums and reconciliation.
4. **Most careful migrations:** fees, finance ledger, canteen wallet, payroll, workflow approvals.
5. **Security first:** server permission middleware, session enforcement, removing demo login and seeded passwords, DB constraints for maker–checker and append-only.
6. **Do not rewrite:** framework/router, UI/design system, store rule functions, deploy pipeline, schema conventions.
7. **Before cutover:** transactions + row locks on approvals, server pagination, file storage on disk instead of data URLs, log cleanup jobs, monitoring of `/api/health`, encrypted offsite backups, a limited parallel run beside the old ERP.

## 12. Could not verify in this review
Live VPS state (DB contents, cron run results, firewall), GitHub sync status, whether any staff DB login exists, dependency advisories, and old-ERP fields not captured by the scan.


> Verified 10 Nov 2026: 13 tables (schema.ts), 111/111 tests (bunx vitest run). Not production-grade: only staff auth is server-side. Concurrency, browser-storage migration, disaster recovery and unverified claims: see `docs/MIGRATION_SAFETY.md`. Rule precedence: AGENTS.md and src/lib/AGENTS.md win over this file if they ever differ.
