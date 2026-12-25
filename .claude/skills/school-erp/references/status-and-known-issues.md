# Status and known issues (as of 25 Dec 2026)

## Owner goal (25 Dec 2026)
The ERP runs on the school's Hostinger VPS, every module is connected to the others, and all data and permissions are handled securely on the server. Steps B3–B8 below lead there. Work continues in `ROOH_ERP`, not in a new repository.

## What is true
- Frontend screens exist for all 189 old-ERP pages plus canteen, workflow, guardian portal (246 route files).
- Business rules work **inside one browser** (localStorage). No multi-computer sync.
- Only staff login/session uses PostgreSQL. 143 tests / 18 files passed on 25 Dec 2026 (local copy).
- **Not production-grade.** Never describe it as finished or "100%".

## Critical gaps
- Permissions and data are browser-only and editable by the user.
- Demo login fallback with seeded passwords is still active (removal only with approval, after all staff are in the DB).
- The staff layout checks server logins with `serverMe`; demo logins are not checked.
- `requireStaff(perm)` is ready, but no module data is on the server yet, so it protects nothing so far.
- Guardian hashing/OTP in browser; no real SMS.
- DB: no CHECK that approver ≠ collector (schema comment claims it); ledger/audit append-only not enforced; `updated_at` not automatic; NULL `session_id` weakens exam marks uniqueness; restore never tested.
- No tests for academic, payroll, talent, calendar, student stores.

## Roadmap
B1 schema ✅ · B2 server staff login ✅ (code) · **B3 in progress**: `requireStaff(perm)`, session check and staff import CLI done; left: try them on the real database, load all staff, staff create page, remove demo login (approval needed) · B4 students and guardians + OTP · B5 fees + append-only ledger · B6 attendance and exams · B7 HR/payroll, ops, canteen, rest · B8 restore drill + encrypted offsite backup → real data → trial → cutover.

Blocked on school: data files, staff list, biometric export, SMS provider, leave policy, Hifz sample, sign-off for result formula, payroll deductions and access policy.
Not built: thermal receipt, biometric import, fee advance wallet, CSV row error report, full absence-reason tracking.

## Found while preparing this skill (not fixed)
- Fixed on feature/teacher-record-access: teachers open their own class's records; admin dashboard links corrected.
- `students.view` is held by HR and accountant roles but gives no record access (see KNOWN_ISSUES O1).
- `staff.class.tsx` (My Class) uses a demo roster with `RIS-4A-01` style IDs and writes to the HR store, which no portal or student page reads.
- Docs mismatch: `docs/requirements.md` mentions Node API + Nginx + Capacitor (original plan); actual is TanStack Start + Caddy, no Capacitor yet.
- `docs/design-guide.md` is shorter than the real UI; where they differ follow the code.
- Accounts helpline number in `portal-data.ts` is a placeholder.

Verify each item still applies before acting on it.
