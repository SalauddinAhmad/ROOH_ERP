# Status and known issues (as of 25 Dec 2026)

## Owner goal (25 Dec 2026)
The ERP runs on the school's Hostinger VPS, every module is connected to the others, and all data and permissions are handled securely on the server. Steps B3–B8 below lead there. Work continues in `ROOH_ERP`, not in a new repository.

## What is true
- Frontend screens exist for all 189 old-ERP pages plus canteen, workflow, guardian portal (246 route files).
- Business rules work **inside one browser** (localStorage). No multi-computer sync.
- Only staff login/session uses PostgreSQL. 347 tests / 34 files passed on 27 Dec 2026 (local copy).
- **Not production-grade.** Never describe it as finished or "100%".

## Critical gaps
- Permissions and data are browser-only and editable by the user.
- Demo login fallback with seeded passwords is still active (removal only with approval, after all staff are in the DB).
- The staff layout asks `serverMe` on opening. Only a server login is ended by the answer; a demo login stays signed in.
- `requireStaff(perm)` is ready, but no module data is on the server yet, so it protects nothing so far.
- Guardian passwords, lockout, login codes and account-delete requests are on the server (`guardian_delete_requests`, migration 0017); the browser keeps only copies. Real SMS provider and `SMS_API_KEY` on the VPS are still pending.
- Fee types and fee amounts (price list) are on the server (migration 0018, `fee-config.server.ts`; approval is maker ≠ checker). Fee facilities, members, discount types, fee settings and invoice removal are still browser-only.
- Browser-only modules still pending on the server: fee (remaining parts above), academic, exam, SPR, calendar, HR, payroll, talent, ops, canteen, front, lead, workflow, settings.
- DB: no CHECK that approver ≠ collector (schema comment claims it); ledger/audit append-only not enforced; `updated_at` not automatic; NULL `session_id` weakens exam marks uniqueness; restore never tested.
- Rules that wait for the owner's decision: section "Waiting for the owner's decision" in `docs/KNOWN_ISSUES.md`.

## Roadmap
B1 schema ✅ · B2 server staff login ✅ (code) · **B3 in code ✅, live DB check pending**: `requireStaff(perm)`, session check and staff import CLI done; left: try them on the real database, load all staff, staff create page, remove demo login (approval needed) · B4 students and guardians ✅ (code; migrations 0019–0020 not applied) · B5 fees + append-only ledger ✅ (code; migration 0021 not applied; NOT VALID checks still need VALIDATE on live data) · **B6 attendance and exams ✅ (code)**: attendance, term marks, exam settings, grading, eligibility, temporary passes, class performance, behaviour, publishing, schedules with routine file (PDF/PNG/JPG ≤ 2 MB), coursework (`academic_tasks`), monthly reports (`exam_monthly_reports`), promotion (`exam_promotions`) all on the server; migrations 0022–0025 generated, NOT applied · **B7 in progress**: salary sheet workflow on the server (F30–F31): `pay_runs` table (migration 0026, NOT applied), HR sends a month, only the Managing Director approves or returns it with a reason, no self-decision, rows frozen while waiting, no future month, maker≠checker also enforced by a DB check (`payroll-run.server.ts`, `payroll-run-rules.ts`, 18 tests). NOT yet on the server: salary maths inputs (attendance, leave, check-ins live in the browser), increments, resignations and settlements, AIT/overtime/festival/adjustment writes (need the permission check on the server), the browser-side approval check is still duplicated, and the sheet list is read from the browser cache, so another device does not see the server status yet · ops, canteen, rest (not started) · B8 restore drill + encrypted offsite backup → real data → trial → cutover (not started). Coursework is read from the server everywhere: `termResult` takes the class tasks as an argument (maths unchanged), diary, term report, promotion, student record, portal results and portal homework/classwork/test lists (guardian read `guardianCourseworkFn`, own marks only). The browser cache still mirrors saves for pages not yet on the server; removed in B7.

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
