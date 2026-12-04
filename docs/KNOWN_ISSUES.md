# Known Issues — verified 10 Nov 2026

Severity: **C** critical before real data · **H** high · **M** medium · **L** low.

## Security
| # | Sev | Issue | Evidence |
|---|---|---|---|
| S1 | C | All permissions are browser-only; any user can edit localStorage to change role/data | `hr-store.ts permsOf`, `RequirePerm.tsx`, `session.ts` |
| S2 | C | Demo staff login fallback still active, with a weak seeded password in source | `src/routes/index.tsx` (fallback after `serverStaffLogin`), `src/lib/staff-data.ts` (~line 76) |
| S3 | C | Staff layout does not verify the server session (`serverMe` unused) | `src/routes/staff.tsx` |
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

## Open (found in the same review)
- O1 | M | `students.view` is also held by HR and accountant roles, but they still get no record. Decide whether they should. Today only Super Admin (`module.students`) and teachers (own class) can open a record.
- O2 | H | My Class (`staff.class.tsx`) uses `CLASS_ROSTER` with IDs like `RIS-4A-01`, saves to the HR store, and no portal or student page reads it. Attendance and homework entered there never reach guardians. Needs a fix that uses real Student IDs and the academic store.
- O3 | M | The record access check runs in the browser only (same as S1). The school server must check the same rule.

## Functionality gaps
Thermal receipt layout; staff CSV import; biometric attendance; real SMS; multi-computer sync; real data migration; absence reason tracker (partial); fee advance wallet; CSV row-level error report; policy sign-offs.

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
- Blueprint says "~110 tests" → actual 111.
- Blueprint/roadmap mark sections "done" — true for UI and browser logic, **not** for server persistence.
- Schema comment on `fee_payments` claims a DB check that does not exist (D1).


> Verified 10 Nov 2026: 13 tables (schema.ts), 111/111 tests (bunx vitest run). Not production-grade: only staff auth is server-side. Concurrency, browser-storage migration, disaster recovery and unverified claims: see `docs/MIGRATION_SAFETY.md`. Rule precedence: AGENTS.md and src/lib/AGENTS.md win over this file if they ever differ.
