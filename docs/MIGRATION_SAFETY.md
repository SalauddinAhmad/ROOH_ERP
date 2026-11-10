# Migration Safety, Financial Concurrency & Disaster Recovery

Verified 10 Nov 2026 against code. Companion to `CLAUDE_HANDOVER.md`, `BUSINESS_LOGIC.md`, `KNOWN_ISSUES.md`.

## 0. Verification evidence (re-run before trusting)
| Fact | Evidence | Result |
|---|---|---|
| DB tables | `rg "pgTable\(" src/lib/db/schema.ts` | **13**: branches, academic_sessions, employees, students, guardian_logins, auth_sessions, login_attempts, attendance, fee_invoices, fee_payments, exam_marks, finance_ledger, audit_log |
| Tests | `bunx vitest run` (10 Nov 2026 04:30 UTC) | **14 files / 111 tests passed, 0 failed** |
| "114 tests" | `rg 114 docs src` | No document claims 114; the figure was an error in conversation only. **111 is correct.** |
| Browser store keys | `rg "const KEY" src/lib` | 18 keys (table §2) |

## 1. Status tiers (never call the ERP "100% production-grade")
- **Tier A — Frontend complete:** screens for all old-ERP pages exist and work in one browser.
- **Tier B — Rules verified:** only the calculations covered by the 111 tests (fees, finance approval/closing, canteen, workflow, settings, exams, guardian, leads, front office, SPR, ops, bill check, password hash). Academic, payroll, talent, calendar, student stores have **no tests**.
- **Tier C — Server persistence:** only staff login/session/rate-limit uses PostgreSQL. All module data below is browser-only.

## 2. Browser-storage risks per module
Common risks for every key: lost on cache clear / other browser; not shared between computers; editable by the user (tampering); ~5 MB quota (photos/attachments as data URLs); seeded demo rows mixed with real entries; schema version bumps (`-v1`→`-v2`) may discard old data.

| Key | Store | Specific risk | Target table(s) |
|---|---|---|---|
| rooh-hr-store-v2 | hr-store | roles/permissions editable → privilege escalation | employees (exists) + roles, leave, checkins |
| rooh-student-store-v1 | student-store | ID duplicates across computers | students (exists) |
| rooh-guardian-store-v1 | guardian-store | hashes/OTP in browser | guardian_logins (exists) |
| rooh-fee-store-v1 | fee-store | duplicate collection, edited receipts | fee_invoices, fee_payments (exist) + discounts |
| rooh-finance-store-v1 | finance-store | ledger editable, overdraw | finance_ledger (exists) + heads, bills, budgets, karz |
| rooh-canteen-store-v1 | canteen-store | wallet balance double spend | new: wallet_entries, sales, stock_moves, shifts |
| rooh-payroll-store-v1 | payroll-store | salary runs editable | new tables |
| rooh-exam-store-v1 | exam-store | published results changeable | exam_marks (exists) + publish/promotion |
| rooh-academic-store-v1 | academic-store | attendance overwritten | attendance (exists) + routine, tasks |
| rooh-ops-store-v1 | ops-store | negative stock across counters | new tables |
| rooh-workflow-v1 | workflow-store | audit is not append-only | audit_log (exists) + tasks/requests |
| rooh-settings-store-v1, -talent-, -front-, -lead-, -spr-, -calendar-v2 | various | low money risk; data loss | new tables |
| rooh-portal-student | session.ts | portal session in localStorage | auth_sessions-style guardian session |

## 3. Transition recipe (no data loss)
1. **Freeze rules:** extract pure rule functions; keep existing tests green.
2. **Schema:** new Drizzle migration (never edit `0000_init.sql`).
3. **Server functions:** verify session + permission, zod input, one transaction, audit row.
4. **Export before switch:** add a staff-only "export my browser data" JSON per key; keep the file + SHA-256 checksum. Do **not** clear localStorage automatically.
5. **Import on server:** idempotent by natural key (Student ID, Employee ID, receipt/voucher no.); reject conflicts into a report, never overwrite silently; demo seed rows excluded.
6. **Reconcile:** counts and money totals browser vs server must match; sign-off.
7. **Switch read path** to the server; keep the browser key read-only for 30 days, then remove.
8. Real school data migrates only per `docs/migration-school-data.md`, after B8.

## 4. Financial concurrency requirements (to implement in B5/B7)
- **Atomic:** approve payment = one `db.transaction`: payment status + ledger rows + audit row; any failure rolls back all.
- **Locking:** `SELECT … FOR UPDATE` on the invoice/student balance (fees), wallet account (canteen), cash account (no-overdraw), stock item (ops/canteen). Lock in a fixed order (student → invoice → account) to avoid deadlocks.
- **Isolation:** at least READ COMMITTED with row locks; retry on serialization/deadlock errors (max 3).
- **Idempotency:** every money-creating request carries a client `idempotency_key`; unique index `(idempotency_key)`; a repeat returns the first result.
- **Duplicate payment prevention:** unique receipt number; DB CHECK `decided_by <> collected_by`; status transition only `pending→approved|rejected` via conditional `UPDATE … WHERE status='pending'` (0 rows = already decided); amount ≤ outstanding re-checked inside the lock.
- **Append-only:** trigger blocking UPDATE/DELETE on `finance_ledger`, `audit_log`; corrections are reversal rows with FK `reverses_id`.
- **Money type:** `numeric`, never float; round once at the rule function.
- Tests required: two parallel approvals → one succeeds; repeated idempotency key → one row; self-approval → rejected.

## 5. Backup restore & disaster recovery
Current (unverified by me — reported via screenshots only): manual `pg_dump | gzip` produced `/var/backups/rooh/test.sql.gz`; nightly cron installation **not confirmed**; no offsite copy; no restore drill.

Requirements before real data (B8):
- Nightly `pg_dump -Fc` + 30-day retention; verify cron with `crontab -l` and a dated file each day.
- Encrypted offsite copy (different provider/location), weekly at minimum.
- **Monthly restore drill:** restore into a separate empty DB/container, run migrations check, compare row counts + fee/ledger totals with production, run `/api/health` against it; record date, duration, result in `docs/RESTORE_LOG.md`.
- Targets (propose to school for sign-off): RPO ≤ 24 h, RTO ≤ 4 h.
- Runbook: new VPS → Docker Postgres → restore latest dump → `.env` → `deploy.sh` → DNS if IP changes.
- Backup alerts: failed/zero-size dump must notify an admin.

## 6. Unverified claims (do not treat as fact)
Live VPS state; cron execution; offsite backup; GitHub sync of latest commits; any staff row in `employees`; Caddy/UFW config; port 32768 firewalled; dependency advisory status; live server login with DB account; SMS provider.
