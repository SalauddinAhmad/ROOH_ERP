# API Reference — ROOH School ERP

Verified 10 Nov 2026. The server surface is deliberately small: **3 server functions + 1 server route**. All other features run in the browser against demo stores.

## Server functions (`src/lib/auth.functions.ts`)

### serverStaffLogin — POST
- **Purpose:** staff login against `employees`.
- **Auth:** none (public by design). **Authorization:** n/a.
- **Input (zod):** `{ id: string ≤100, password: string ≤200 }` — id = Employee ID or username (case-insensitive).
- **Logic (`staffLogin` in `auth.server.ts`):**
  1. If `DATABASE_URL` unset → `{status:"no-account"}`.
  2. Count failed `login_attempts` for identifier in last 15 min; ≥5 → error "Too many attempts".
  3. Find employee; no row or no hash → `no-account` (no attempt recorded).
  4. Verify `login_active`, `status='active'`, PBKDF2 password; insert attempt row.
  5. On success insert `auth_sessions` (SHA-256 of 32-byte token, 7 days) and set cookie `rooh_sid` (HttpOnly, SameSite=Lax, Secure when `x-forwarded-proto` https).
- **Response:** `{status:"ok", employee:{employeeId,name,role}}` | `{status:"no-account"}` | `{status:"error", message}`.
- **Errors:** any exception is logged and returned as `no-account` → the login page then **falls back to browser demo login** (`src/routes/index.tsx` ~line 61).

### serverMe — GET
- Returns `StaffIdentity | null` from the cookie via `staffFromToken` (checks expiry, kind=staff, authVersion match, active). **Not called by any page yet** — staff layout still trusts `src/lib/session.ts` (localStorage).

### serverLogout — POST
- Deletes the session row (if DB configured) and the cookie. Called from `src/routes/staff.tsx` logout.

## Server route

### GET /api/health (`src/routes/api/health.ts`)
- Public, no private data. `cache-control: no-store`.
- Response: `{ app:"ok", database:"ok"|"down"|"not-configured" }`. Used by `deploy.sh` checks and uptime.

## CLI
`scripts/staff-login.ts <EmployeeID> "<Name>" <role>` — run on the VPS with `.env` loaded; prompts for a password (≥8 chars) and upserts the employee with a PBKDF2 hash.

## Not implemented (expected next)
| Needed | Phase |
|---|---|
| `requireStaff(perm)` middleware for all server functions | B3 |
| Staff CRUD / bulk import server functions | B3 |
| Guardian login + OTP + SMS (server) | B4 |
| Student CRUD, fee invoice/payment/approve, ledger read | B4–B5 |
| Attendance, marks, results publish | B6 |
| HR/payroll, ops, canteen, remaining stores | B7 |
| Backup download / restore tooling | B8 |
Rules for new endpoints: zod-validate input, verify session + permission server-side, run money writes in `db.transaction`, write `audit_log`, return no secrets.


> Verified 10 Nov 2026: 13 tables (schema.ts), 111/111 tests (bunx vitest run); 25 Dec 2026: 117/117. Not production-grade: only staff auth is server-side. Concurrency, browser-storage migration, disaster recovery and unverified claims: see `docs/MIGRATION_SAFETY.md`. Rule precedence: AGENTS.md and src/lib/AGENTS.md win over this file if they ever differ.
