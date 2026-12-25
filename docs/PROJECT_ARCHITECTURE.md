# Project Architecture — ROOH School ERP

Verified from source on 10 Nov 2026.

## 1. Runtime picture
```text
Browser (React 19 SPA after SSR hydrate)
  ├─ demo stores in localStorage (src/lib/*-store.ts)   ← ALL module data today
  └─ server RPC (createServerFn)  → staff login/me/logout only
           │
Nitro node-server (.output/server/index.mjs) on 127.0.0.1:3000, systemd "rooh-erp"
           │
Caddy 2 (HTTPS, auto TLS) ← portal.roohschool.edu.bd
           │
PostgreSQL 17 (Docker, host port mapped, firewalled) via Drizzle
           │
Cron 03:00 pg_dump | gzip → /var/backups/rooh (30 days)
```
**Key fact:** the database is connected and migrated, but only staff authentication uses it. Every module still reads/writes browser storage. There is no multi-computer sync yet.

## 2. Folder structure
| Path | Role |
|---|---|
| `src/routes/` | 246 file routes. `index.tsx` = login; `staff.*.tsx` = staff panel; `portal.*.tsx` = guardian portal; `api/health.ts` = only server route |
| `src/routes/__root.tsx` | HTML shell, head, global providers |
| `src/routes/staff.tsx`, `portal.tsx` | Layouts (render `<Outlet />`), session guard, logout |
| `src/lib/*-store.ts` | One store per module: state, validation, maths, permission checks (demo) |
| `src/lib/browser-store.ts` | `createBrowserStore`: the one way a store saves in the browser, shared by all tabs |
| `src/lib/dates.ts`, `record-ids.ts`, `archive.ts`, `csv.ts`, `download.ts` | Dhaka dates, record numbers, hiding records, CSV, file download |
| `src/lib/security-headers.ts` | Security headers that `src/server.ts` adds to every answer |
| `src/lib/db/error-message.server.ts` | Database errors without passwords or addresses |
| `src/lib/test-helpers.ts` | Clean storage for tests |
| `src/lib/*.test.ts` | Vitest tests for stores and auth |
| `src/lib/db/schema.ts` | Drizzle schema (13 tables) |
| `src/lib/db/client.server.ts` | Lazy postgres.js pool from `DATABASE_URL` |
| `src/lib/auth.server.ts` | Server password hashing, login, session lookup, access rule (`checkStaff`) |
| `src/lib/require-staff.ts` | `requireStaff(perm?)`: gate for every server function with school data |
| `src/lib/auth.functions.ts` | `serverStaffLogin`, `serverMe`, `serverLogout` RPCs |
| `src/lib/session.ts` | Browser session (localStorage keys for student/staff id + authVersion) |
| `src/lib/portal-data.ts` | Guardian portal data facade (swap point for server API) |
| `src/lib/modules.ts` | Section/page registry for nav and `module.<id>` gating |
| `src/lib/print-pad.ts` | Letterhead print/PDF, amount in words |
| `src/lib/bill-check.ts` | Offline rule-based purchase-bill checker |
| `src/components/app/` | Shared app UI: `AppShell`, `ui.tsx`, `PageTools`, `TaskNavigator`, `RequirePerm`, `*-ui.tsx` per module, `context.ts` |
| `src/components/ui/` | shadcn primitives |
| `drizzle/` | SQL migrations (`0000_init.sql`) + meta |
| `scripts/staff-login.ts` | VPS CLI: create/reset a staff DB login |
| `scripts/staff-import.ts`, `src/lib/staff-import.server.ts` | VPS CLI: load the staff list from CSV, and its rules |
| `deploy.sh`, `.github/workflows/deploy.yml` | Deployment |
| `docs/` | Requirements, old-ERP scan, guides, this handover set |

## 3. Routing
- File-based TanStack Router. `staff.fees.collect.tsx` → `/staff/fees/collect`.
- `staff.tsx` and `portal.tsx` are layout routes; children render in `<Outlet />`.
- Section landing pages embed the Task Navigator driven by `modules.ts`.
- Access: `RequirePerm` wrapper + `permsOf(role)` from `hr-store.ts` (browser only).

## 4. Data flow (today)
```text
Page component → useXStore() hook → store function (validate, check perm, compute)
             → setState → localStorage (per store key) → re-render
Student record page → reads every store by studentId
Guardian portal → useStudent() builds the student live from student/academic/fee stores
Finance ledger() → approved fee payments + approved finance entries
Ops saveDeal()/canteen settlement → pending Finance entries (maker–checker)
```

## 5. Data flow (target, B3–B7)
```text
Page → server function (requireStaff(perm)) → same rule function from store → Drizzle transaction
     → audit_log insert → response → TanStack Query cache
```
Reuse the pure rule functions; do not rewrite them.

## 6. Module dependencies
| Store | Depends on | Feeds |
|---|---|---|
| `hr-store` | `staff-data` | permissions for all modules, locations, deletionCheck |
| `student-store` | — | everything keyed by studentId |
| `fee-store` | student, hr | finance ledger, guardian portal, discounts |
| `finance-store` | fee, hr | cash book, reconciliation, month close |
| `academic-store` | student, hr | workflow auto-complete, portal |
| `exam-store` | academic, student | report cards, promotion, student record |
| `payroll-store` | hr | finance (salary) |
| `talent-store` | hr | — |
| `ops-store` | hr | finance (pending entries) |
| `canteen-store` | student, hr | finance (cash clearing), portal |
| `spr-store` | student | student record |
| `front-store`, `lead-store` | student | calendar, admissions |
| `calendar-store` | front-store | dashboard, guardian |
| `guardian-store` | student | portal login |
| `workflow-store` | hr, academic | My Day, Review, Chairman |
| `settings-store` | hr | sessions, prefixes, user logins |


> Verified 10 Nov 2026: 13 tables (schema.ts), 111/111 tests (bunx vitest run); 25 Dec 2026: 232/232. Not production-grade: only staff auth is server-side. Concurrency, browser-storage migration, disaster recovery and unverified claims: see `docs/MIGRATION_SAFETY.md`. Rule precedence: AGENTS.md and src/lib/AGENTS.md win over this file if they ever differ.
