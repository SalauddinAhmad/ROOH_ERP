# Known Issues — verified 10 Nov 2026

Severity: **C** critical before real data · **H** high · **M** medium · **L** low.

## Security
| # | Sev | Issue | Evidence |
|---|---|---|---|
| S1 | C | All permissions are browser-only; any user can edit localStorage to change role/data | `hr-store.ts permsOf`, `RequirePerm.tsx`, `session.ts` |
| S2 | C | Demo staff login fallback still active, with a weak seeded password in source | `src/routes/index.tsx` (fallback after `serverStaffLogin`), `src/lib/staff-data.ts` (~line 76) |
| S3 | C | Partly fixed (F8): server logins are verified, demo logins still are not. Closes when the demo login is removed | `src/routes/staff.tsx` |
| S4 | C | Fees, ledger, vouchers, receipts, audit log live in browser storage → tamperable, lost on cache clear | all `*-store.ts` |
| S5 | H | Guardian password hashing and OTP generated in the browser; no real SMS | `guardian-store.ts` |
| S6 | H | Browser rate-limits reset on refresh (guardian) | `guardian-store.ts` |
| S7 | M | `auth_sessions` / `login_attempts` never cleaned; login rate limit per identifier only (no IP throttle) | `auth.server.ts` |
| S8 | M | Cookie `Secure` depends on `x-forwarded-proto` from Caddy | `auth.functions.ts` |
| S9 | M | Login errors mapped to `no-account` → silently fall back to demo login if DB fails | `auth.functions.ts` |
| S10 | L | Dependency advisories reported in earlier scan; re-run audit | `package.json` |

## Database
| # | Sev | Issue |
|---|---|---|
| D1 | H | No CHECK `decided_by <> collected_by` on `fee_payments` despite schema comment claiming it |
| D2 | H | `finance_ledger`/`audit_log` append-only not enforced at DB level; `reverses_id` has no FK |
| D3 | M | `exam_marks` unique index ineffective when `session_id` is NULL |
| D4 | M | `updated_at` never auto-updated |
| D5 | M | One-active-session rule not constrained |
| D6 | H | Schema covers ~13 entities; most module data has no table yet |
| D7 | H | Restore from backup never tested; no offsite copy |

## Fixed on feature/teacher-record-access (5 Dec 2026)
| # | Was | Now |
|---|---|---|
| F1 | Teachers could not open any student record; `students.view` was granted but never checked | A teacher with `students.view` opens records of their own class only (`studentRecordAccess` in `student-store.ts`). Fees and Canteen tabs are hidden for this access. Money amounts shown as "—". |
| F2 | Admin dashboard links pointed to `/staff/admissions/*`, which do not exist | Now `/staff/students/applicants` and `/staff/students/admit`. |

## Fixed on chore/dev-setup (25 Dec 2026)
| # | Was | Now |
|---|---|---|
| F3 | Windows checkouts got CRLF files, giving about 19,000 lint errors | `.gitattributes` keeps LF when this branch is cloned directly. A clone of `main` that is switched later keeps CRLF until the branch is merged |
| F4 | The skill's Stop hook called `python3` only and never ran on a Windows PC without it | Falls back to `python` |
| F5 | `AdminDashboard.tsx` used `emerald-500` in two places | Uses the `success` token |
| F6 | `CLAUDE.md` and `SKILL.md` gave an old test baseline and a typecheck command that is not installed | 15 files / 117 tests, `bunx tsc --noEmit` |
| F7 | `.gitignore` did not cover `.env`; `README.md` was Lovable boilerplate; a new PC or account had no guide | `.env` ignored, `README.md` rewritten, `docs/NEW_PC_SETUP.md` added |
| F8 | Staff layout never asked the server whether a login was still valid | Server logins are checked on opening and on window focus. A password reset, a turned-off login or a changed role now takes effect in the browser |
| F9 | Staff found only in the server database could not get in: the browser did not know them | They are added to the browser's staff list at login with the server's name and role; an unknown role is treated as Staff |
| F10 | A staff cookie stayed when someone else used the demo or guardian login in the same browser | The old server session is ended first, and a guardian login also ends the staff login |
| F11 | Signing out or changing user in one tab left the old person's staff panel open in other tabs | Every staff tab follows the login stored in the browser; an old tab can no longer end a newer login |
| F12 | `staff-login.ts` reset the role to Staff when it was not typed, and `emp-050` made a second person beside `EMP-050` | A password reset keeps name and role; IDs and usernames are matched without regard to capitals |
| F13 | A new staff member with no checklist or work history saw "NaN%" on the home page | Empty lists show 0% or a dash |

## Open (O1–O3 found 5 Dec 2026, O7–O8 found 25 Dec 2026)
- O1 | M | `students.view` is also held by HR and accountant roles, but they still get no record. Decide whether they should. Today only Super Admin (`module.students`) and teachers (own class) can open a record.
- O2 | H | My Class (`staff.class.tsx`) uses `CLASS_ROSTER` with IDs like `RIS-4A-01`, saves to the HR store, and no portal or student page reads it. Attendance and homework entered there never reach guardians. Needs a fix that uses real Student IDs and the academic store.
- O3 | M | The record access check runs in the browser only (same as S1). The school server must check the same rule.
- O7 | L | ESLint still reports Prettier formatting differences in `src` (about 6,400 on 25 Dec 2026). The Windows line-ending errors are gone (see F3). No other rule reports an error.
- O8 | L | A staff member with no KPIs yet is rated "Unsatisfactory" (`kpiRating(0)`). HR should decide what to show before the first KPI is set; scoring rules need approval.

## Functionality gaps
Thermal receipt layout; staff CSV import page (the command `scripts/staff-import.ts` exists); biometric attendance; real SMS; multi-computer sync; real data migration; absence reason tracker (partial); fee advance wallet; CSV row-level error report; policy sign-offs.

## Technical debt
- `bun test` fails (Vitest-only APIs like `vi.resetModules`); use `bunx vitest run`. Make `package.json test` the only documented command.
- No tests for academic, payroll, talent, calendar, student stores.
- Large stores (`workflow-store.ts` 34 KB) mix state, rules and permissions; extract pure rule functions when moving to server.
- Attachments/photos stored as data URLs in localStorage → quota limits (~5 MB).

## Performance
- All data held in memory/localStorage; will not scale to full school history. Server pagination needed.
- VPS build needs swap (2 GB recommended); OOM previously suspected.

## Deployment
- `deploy.sh` does `git reset --hard origin/main` on the VPS — local server edits are lost.
- Brief window during build/restart can serve stale or missing assets (mitigated by keeping previous assets).
- DB container is mapped to a random host port; `.env` must match it after container recreation.

## Doc vs code contradictions
- Blueprint says "~110 tests" → actual 143 in 18 files (25 Dec 2026).
- Blueprint/roadmap mark sections "done" — true for UI and browser logic, **not** for server persistence.
- Schema comment on `fee_payments` claims a DB check that does not exist (D1).


> Verified 10 Nov 2026: 13 tables (schema.ts), 111/111 tests (bunx vitest run); 25 Dec 2026: 143/143. Not production-grade: only staff auth is server-side. Concurrency, browser-storage migration, disaster recovery and unverified claims: see `docs/MIGRATION_SAFETY.md`. Rule precedence: AGENTS.md and src/lib/AGENTS.md win over this file if they ever differ.
