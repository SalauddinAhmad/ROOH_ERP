# Staff source of truth (plan step 2)

Verified against the code on 28 Dec 2026 (`main` at `734a32e`). This is a design. No behaviour changes until the owner approves the decisions in section 5.

## 1. Current state (verified)

| Data | Where it lives now | Who reads it for decisions |
|---|---|---|
| Employee ID, name, role, login (`passwordHash`, `authVersion`, `loginActive`, `username`), status | DB `employees` (server) | Login (`auth.server.ts`), server permission check (`checkStaff`) |
| Staff directory profile: designation, department, reportsTo, joined, workingHours, leaveQuota, employeeType, assignedClass, jobSummary, responsibilities, checklist, kpis, history, full HR file | Browser `hr-store` (`employees`) | All UI, leave and attendance maths, payroll maths |
| Role permissions (`rolePerms`) | Browser `hr-store` | UI only. Server uses `DEFAULT_ROLE_PERMS` through `serverPermsOf(role)`, so a browser change does not grant server access |
| Legacy plaintext `password` field | Browser `hr-store` | Only `findEmployee()`, which the login page no longer calls (tests still call it) |

Facts that matter:

- The login page calls `serverStaffLogin` and does not fall back to the browser. So a browser `password` cannot sign anyone in.
- `staff.team.tsx` `blank()` now writes `password: ""`. The old `"123456"` leftover is gone. Server logins never read a browser password.
- `syncServerStaff()` copies the server's name and role into the browser after each login. So the server is already the authority for name and role, but only after someone logs in.
- A staff member added in the directory has no login. A login created on the server has no directory entry until that person signs in once.
- `employees.profile` (jsonb, default `{}`) already exists in the schema. The profile fields can move there with no new migration.

## 2. Target model

**Server (DB) is the single source of truth for every staff record.**

- `employees` (existing columns): identity, role, login, status, branch, phone, email.
- `employees.profile` (existing jsonb column): the directory fields. The shape is validated with zod on every write. This keeps the schema unchanged for step 2a.
- `rolePerms` moves to the server later (step 3). Until then the browser copy is display-only, and the UI must say so.

**The browser keeps a cache only.** `hr-store.employees` is filled from a server function `listStaffDirectory` (permission `staff.view`). The UI reads the cache. Every write goes to a server function (`staff.manage`) and then refreshes the cache. No UI code writes `employees` directly.

Server functions for step 2:

- `listStaffDirectory` (GET, `staff.view`): returns each employee without `passwordHash`.
- `updateStaffProfile` (POST, `staff.manage`): saves the full record (the whole HR file, photo and checklists included) except login fields. `name`, `phone` and `email` are also kept in their own columns.
- `setStaffRole` (POST, `staff.manage`): the existing `accountRoleProblem` rule applies. Only Super Admin may grant or change `super_admin`. HR may not grant any role above its own (A17).
- `setStaffLoginActive` (POST, `staff.manage`): toggles `loginActive` and bumps `authVersion`, which ends existing sessions.
- Login changes stay in `staff-accounts.functions.ts` (already done).

Each write writes one `audit_log` row (`employee.profile_update`, `employee.role_change`, `employee.login_toggle`). Rules live in a pure module `src/lib/staff-directory-rules.ts` with tests that use concrete values.

### Implemented in step 2b (28 Dec 2026, not yet committed)

- Rules: `src/lib/staff-directory-rules.ts`, 18 tests in `staff-directory-rules.test.ts` (concrete values).
- Server: `src/lib/staff-directory.server.ts`. Functions: `listStaffDirectory`, `createStaffDirectory`, `updateStaffProfile`, `changeStaffRole`, `setStaffLoginActive`. Each write adds one `audit_log` row. Role or login changes bump `authVersion`.
- Server functions: `src/lib/staff-directory.functions.ts`. `listStaffDirectoryFn` needs `staff.view`; the other three need `staff.manage`.
- **Full profile (decided by the owner, 28 Dec 2026):** the server stores the whole HR record (`StaffRecord`: identity, HR fields, checklist, KPIs, history, and the full `profile` including the photo). Login fields (`password`, `passwordHash`, `loginActive`, `authVersion`) never go into the record; `toStaffRecord()` strips them before sending. `staffRecordProblem()` checks shape and a size cap of 262144 characters, which fits a 240 px JPEG photo as base64.
- UI: `EmployeeDialog` in `staff.team.tsx` saves existing staff through `updateStaffProfileFn` first. The browser cache is updated only after the server accepts the record. "Staff logins" panel: role select and login on/off through the server functions.
- Team page sync: on open, `listStaffDirectoryFn` returns only the values the server actually holds (no defaults; a null phone or email column is omitted). `mergeServerStaff` applies them to the browser cache: a held field replaces the browser value, a missing field keeps it, and `loginActive` comes from the server only when the person has a login; the password is never taken from the server. The merge is written in one batch with `hr.upsertEmployees`. If the server cannot be reached, the browser keeps its cache and shows an error.
- Not yet done: migration of old browser records (section 4).

## 3. Directory-only staff

A person can exist in `employees` with `passwordHash = null`. The server returns `no-account` for that ID, so they cannot sign in. This allows guards, drivers, or retired staff to appear in the directory without a login. This needs your decision (section 5, question 1).

## 4. Migration of existing browser staff (step 2b, after approval)

Use the export tool from step 5 of `DB_MIGRATION_INVENTORY.md`.

1. Export `hr-store.employees` as JSON with SHA-256 checksum. Do not clear `localStorage`.
2. Drop these fields during import: `password`, `passwordHash`, `authVersion`, `loginActive`. The server owns them.
3. For an ID that exists on the server, the server wins for name and role. Browser profile fields fill empty server `profile` fields only. Any other difference goes into a conflict report.
4. For an ID that exists only in the browser, create a directory-only row (`passwordHash` null). Never create a login from browser data.
5. Reconcile: the count of employees and the count of profile fields filled, browser against server, must match. Sign-off is by the HR / Admin head, who does not enter the data they check. See `DATA_MIGRATION_DECISIONS.md`.
6. Keep every record with its original ID and origin (device, export file, import time). Nothing is merged away. Export files are archived with checksums.

## 5. Decisions needed from you

1. **Directory-only staff:** **Decided (28 Dec 2026): allowed.** A person may exist in the directory without a login (guards, drivers, retired staff).
2. **Who may change roles:** only Super Admin, or HR Admin as well (except Super Admin roles)?
3. **Branch:** is every staff member tied to one branch, or can someone work across branches?

## 6. Not in this step

- `students` and their guardian data: separate step (the student store is the largest browser store).
- Moving `rolePerms` to the server: step 3, together with the money modules.
- Payroll salary figures: they stay in `payroll-store` until the payroll migration (CLAUDE.md §9 applies).
