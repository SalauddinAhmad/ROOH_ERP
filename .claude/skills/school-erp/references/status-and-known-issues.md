# Status and known issues (as of 5 Dec 2026)

## What is true
- Frontend screens exist for all 189 old-ERP pages plus canteen, workflow, guardian portal (246 route files).
- Business rules work **inside one browser** (localStorage). No multi-computer sync.
- Only staff login/session uses PostgreSQL. 111 tests / 14 files passed on 5 Dec 2026 (local copy).
- **Not production-grade.** Never describe it as finished or "100%".

## Critical gaps
- Permissions and data are browser-only and editable by the user.
- Demo login fallback with seeded passwords is still active (removal only with approval, after all staff are in the DB).
- Staff layout does not call `serverMe`.
- Guardian hashing/OTP in browser; no real SMS.
- DB: no CHECK that approver ≠ collector (schema comment claims it); ledger/audit append-only not enforced; `updated_at` not automatic; NULL `session_id` weakens exam marks uniqueness; restore never tested.
- No tests for academic, payroll, talent, calendar, student stores.

## Roadmap
B1 schema ✅ · B2 server staff login ✅ (code) · **B3 next**: `requireStaff(perm)`, verify session in staff layout, load all staff, remove demo login (approval needed) · B4 students and guardians + OTP · B5 fees + append-only ledger · B6 attendance and exams · B7 HR/payroll, ops, canteen, rest · B8 restore drill + encrypted offsite backup → real data → trial → cutover.

Blocked on school: data files, staff list, biometric export, SMS provider, leave policy, Hifz sample, sign-off for result formula, payroll deductions and access policy.
Not built: thermal receipt, staff CSV import, biometric import, fee advance wallet, CSV row error report, full absence-reason tracking.

## Found while preparing this skill (not fixed)
- Fixed on feature/teacher-record-access: teachers open their own class's records; admin dashboard links corrected.
- `students.view` is held by HR and accountant roles but gives no record access (see KNOWN_ISSUES O1).
- `staff.class.tsx` (My Class) uses a demo roster with `RIS-4A-01` style IDs and writes to the HR store, which no portal or student page reads.
- `AdminDashboard.tsx` links to `/staff/admissions/applicant-list` and `/staff/admissions/student-admission` (3 places: attention list, "New student", "Class enrollment" link). No such routes exist; the real ones are `/staff/students/applicants` and `/staff/students/admit`.
- Docs mismatch: `docs/requirements.md` mentions Node API + Nginx + Capacitor (original plan); actual is TanStack Start + Caddy, no Capacitor yet.
- `README.md` is the old Lovable boilerplate (mentions npm).
- `docs/design-guide.md` is shorter than the real UI; where they differ follow the code.
- Accounts helpline number in `portal-data.ts` is a placeholder.

Verify each item still applies before acting on it.
