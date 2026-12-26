# API Reference — ROOH School ERP

Verified 10 Nov 2026. The server surface is deliberately small: **3 server functions + 1 server route**. All other features run in the browser against demo stores.

## Server functions (`src/lib/auth.functions.ts`)

### serverStaffLogin — POST
- **Purpose:** staff login against `employees`.
- **Auth:** none (public by design). **Authorization:** n/a.
- **Input (zod):** `{ id: string ≤100, password: string ≤200 }` — id = Employee ID or username (case-insensitive).
- **Logic (`staffLogin` in `auth.server.ts`):**
  1. If `DATABASE_URL` unset → `{status:"no-account"}`.
  2. Find employee; no row or no hash → `no-account` (no attempt recorded).
  3. Under a database lock per person: the last 5 `login_attempts` within 15 min all failed → error "Too many attempts"; otherwise insert this attempt as failed.
  4. Verify PBKDF2 password, `login_active` and `status='active'`; on success mark the attempt as ok.
  5. On success insert `auth_sessions` (SHA-256 of 32-byte token, 7 days) and set cookie `rooh_sid` (HttpOnly, SameSite=Lax, Secure when `x-forwarded-proto` https).
- **Response:** `{status:"ok", employee:{employeeId,name,role}}` | `{status:"no-account"}` | `{status:"error", message}`.
- **Errors:** any exception is logged and returned as `no-account` → the login page then **falls back to browser demo login** (the submit handler in `src/routes/index.tsx`).

### serverMe — GET
- Checks the cookie via `staffFromToken` (expiry, kind=staff, authVersion match, active).
- Returns `{status:"ok", employee}` | `{status:"signed-out"}` | `{status:"no-db"}` | `{status:"error"}`. An outage (`error`) is not a sign-out.
- Called by the staff layout (`src/routes/staff.tsx`) once on opening for every login, and again on window focus for logins made by the server. **Only a server login is ended by the answer.** A demo login has no server session and stays signed in; that ends when the demo login is removed.

### serverLogout — POST
- Deletes the session row (if DB configured) and the cookie. Called on staff logout, and before a demo or guardian login so an earlier staff cookie does not stay.

## Gate for new server functions: `requireStaff(perm?)` (`src/lib/require-staff.ts`)
- Use `createServerFn(...).middleware([requireStaff("staff.view")])`; the handler gets `context.staff`.
- No valid session → 401. Role without the permission → 403. Database missing or failing → 503. The real error goes to the server log only.
- Permission = the role in `employees` with the standard role permissions (`serverPermsOf` in `hr-store.ts`). Changes made on the Roles page stay in one browser and do not reach the server until that table exists.
- **No server function uses it yet**; module data moves to the server in B4–B7.

## Server route

### GET /api/health (`src/routes/api/health.ts`)
- Public, no private data. `cache-control: no-store`.
- Response: `{ app:"ok", database:"ok"|"down"|"not-configured" }`. Status 503 when the database is down. For uptime checks; `deploy.sh` does not call it.

## CLI
`scripts/staff-login.ts <EmployeeID> ["<Name>" <role> [username]]` — run on the VPS with `.env` loaded; prompts for a password (≥8 chars). New person: name and role are required. Existing person: the ID alone resets the password, name and role change only when typed, and old sessions end. `--enable` turns a login on again after it was turned off. Each run adds a row to `audit_log`. IDs match without regard to capitals; an unknown role or a name belonging to someone else is refused.

`scripts/staff-import.ts staff.csv [--apply]` — adds the staff list to `employees`. Without `--apply` it only checks and shows the result. Columns: `employee_id`, `name`, `role`, and optionally `username`, `phone`, `email`. It skips people who are already there, refuses password columns and Super Admins, and adds nobody if one row is wrong. Take a backup first and keep the CSV outside the Git folder. Not run against a real database yet.

## Not implemented (expected next)
| Needed | Phase |
|---|---|
| Staff create/edit server functions and page (bulk load exists as a CLI) | B3 |
| Role permissions table, so Roles page changes reach the server | B3 |
| Guardian login + OTP + SMS (server) | B4 |
| Student CRUD, fee invoice/payment/approve, ledger read | B4–B5 |
| Attendance, marks, results publish | B6 |
| HR/payroll, ops, canteen, remaining stores | B7 |
| Backup download / restore tooling | B8 |
Rules for new endpoints: zod-validate input, verify session + permission server-side, run money writes in `db.transaction`, write `audit_log`, return no secrets.


> Verified 10 Nov 2026: 13 tables (schema.ts), 111/111 tests (bunx vitest run); 27 Dec 2026: 271/271. Not production-grade: only staff auth is server-side. Concurrency, browser-storage migration, disaster recovery and unverified claims: see `docs/MIGRATION_SAFETY.md`. Rule precedence: AGENTS.md and src/lib/AGENTS.md win over this file if they ever differ.
