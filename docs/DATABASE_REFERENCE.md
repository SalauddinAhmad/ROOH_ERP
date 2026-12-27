# Database Reference — ROOH School ERP

Source of truth: `src/lib/db/schema.ts`. Migration: `drizzle/0000_init.sql` (only migration; applied on the VPS). PostgreSQL 17.

All tables except the log tables have `created_at`, `updated_at` (`timestamptz`, default now). `updated_at` is **not** auto-updated by a trigger — application code must set it.

## Tables

### branches
| Column | Type | Notes |
|---|---|---|
| id | text PK | |
| name | text not null | |
| address | text | |
| active | boolean not null default true | |

### academic_sessions
| id text PK · name text NN · starts_on date NN · ends_on date NN · active boolean NN default false |
"One active session" is **not** enforced by a constraint (app rule only).

### employees
| Column | Type | Notes |
|---|---|---|
| employee_id | text PK | master staff key |
| name | text NN | |
| username | text | unique index `employees_username_uq` |
| role | text NN | e.g. super_admin, head_accountant, accountant |
| branch_id | text FK → branches.id | |
| phone, email | text | |
| password_hash | text | `pbkdf2:<salt hex>:<hash hex>` |
| auth_version | integer NN default 1 | bump to kill all sessions |
| login_active | boolean NN default true | |
| status | text NN default 'active' | |
| profile | jsonb NN default {} | |

### students
| student_id text PK · name NN · class_name · section · roll · branch_id FK→branches · session_id FK→academic_sessions · status NN default 'active' · guardian_name · guardian_phone · profile jsonb NN |
Index `students_class_idx (class_name, section)`.

### guardian_logins
| student_id text PK FK→students · password_hash · phone_verified bool NN false · failed_attempts int NN 0 · locked_until timestamptz |
Not used by code yet.

### auth_sessions
| token_hash text PK (SHA-256 of cookie token) · kind text NN (staff/guardian) · subject_id text NN · auth_version int NN · expires_at timestamptz NN · created_at · ip · user_agent |
Index `auth_sessions_subject_idx (kind, subject_id)`. No FK on subject_id (polymorphic). Expired rows are never cleaned up (no job).

### login_attempts
| id bigserial PK · identifier text NN (lower-cased) · ip · ok bool NN · at timestamptz NN |
Index `(identifier, at)`. Grows without cleanup.

### attendance
| id bigserial PK · student_id FK→students NN · day date NN · status text NN (present/absent/late/leave) · reason · marked_by FK→employees |
Unique `attendance_student_day_uq (student_id, day)`. No staff attendance table yet.

### fee_invoices
| id text PK · student_id FK NN · head text NN · month text · amount numeric(12,2) NN · due_on date |
Index on student_id. No discount table yet.

### fee_payments
| id text PK · receipt_no text NN unique · student_id FK NN · amount numeric(12,2) NN · method text NN · status text NN default 'pending' · collected_by FK→employees NN · decided_by FK→employees · decided_at · lines jsonb NN default [] |
**Contradiction:** schema comment says collector ≠ approver is "enforced in server code + check", but there is **no CHECK constraint** in the migration. Add one in a new migration (`decided_by IS NULL OR decided_by <> collected_by`).

### exam_marks
| id bigserial PK · student_id FK NN · session_id FK · term NN · subject NN · marks numeric(6,2) · full_marks numeric(6,2) NN · entered_by FK→employees |
Unique `(student_id, session_id, term, subject)` — note: NULL session_id defeats uniqueness in Postgres.

### finance_ledger (append-only)
| id bigserial PK · day date NN · account NN · head NN · direction NN (in/out) · amount numeric(14,2) NN · source_type NN · source_id NN · reverses_id integer · posted_by FK→employees NN · approved_by FK→employees · created_at |
Index on day. **No DB-level enforcement** of append-only (no trigger/revoke), no FK on `reverses_id`, no CHECK on direction or amount > 0.

### audit_log (append-only)
| id bigserial PK · at · actor_id · action NN · entity NN · entity_id · details jsonb NN · ip |
Index `(entity, entity_id)`. Written by `scripts/staff-login.ts` and `scripts/staff-import.ts` only.

## Relationships
```text
branches 1─* employees, students
academic_sessions 1─* students, exam_marks
students 1─1 guardian_logins; 1─* attendance, fee_invoices, fee_payments, exam_marks
employees 1─* fee_payments(collected_by/decided_by), attendance(marked_by), exam_marks(entered_by), finance_ledger(posted_by/approved_by)
auth_sessions.subject_id → employees.employee_id | students.student_id (logical)
```

## Coverage gap
Browser stores hold far more entities than the DB: classes/sections/subjects/routine, homework, diary, grading scales, behaviour, promotions, HR leave/payroll/salary runs, recruitment, finance heads/entries/petty cash/budgets/Karz, ops products/vendors/procurement/transport, canteen items/wallet entries/sales/shifts, front office, leads, calendar, workflow tasks/requests/audit, settings. Each needs new tables during B4–B7.

## Integrity requirements (to enforce server-side)
1. IDs are text, preserved exactly from the school/old ERP.
2. Money never float; sums in SQL numeric.
3. Fee payment approval and ledger posting in one transaction.
4. Ledger/audit append-only (add trigger or revoke UPDATE/DELETE from app role).
5. No hard deletes of student/staff/finance data.
6. Migrations forward-only; back up before each migration in production.


> Verified 10 Nov 2026: 13 tables (schema.ts), 111/111 tests (bunx vitest run); 27 Dec 2026: 294/294. Not production-grade: only staff auth is server-side. Concurrency, browser-storage migration, disaster recovery and unverified claims: see `docs/MIGRATION_SAFETY.md`. Rule precedence: AGENTS.md and src/lib/AGENTS.md win over this file if they ever differ.
