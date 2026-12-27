# CLAUDE.md — ROOH School ERP

Instructions for Claude Code. Read this file first, then `docs/CLAUDE_HANDOVER.md`.
Verified against the code on 10 Nov 2026. Where a doc and the code disagree, **the code wins** — and record the mismatch in `docs/KNOWN_ISSUES.md`.

## 1. What this is
A school ERP for ROOH International School (Uttara, Dhaka; multi-branch). It replaces an old vendor ERP (32 menus / 189 pages).
- Staff panel `/staff/*` — 9 ERP sections + Canteen + Workflow, filtered by permission.
- Guardian/Student portal `/portal/*` — fees, due popup/lock, attendance, results, diary, canteen.
- One login screen `/` — Student ID → portal, Employee ID → staff panel.
- Live: `https://portal.roohschool.edu.bd` on the school's own VPS.

## 2. Stack (do not change)
| Layer | Choice |
|---|---|
| Framework | TanStack Start v1 (React 19, TanStack Router, file routes in `src/routes/`) |
| Build | Vite + Nitro, **preset `node-server`** on the VPS |
| Styling | Tailwind v4 via `src/styles.css` tokens, shadcn/ui in `src/components/ui/` |
| DB | PostgreSQL 17 (Docker on VPS) + Drizzle ORM + postgres.js |
| Tests | Vitest — run `bunx vitest run` (**not** `bun test`; tests use `vi.resetModules`) |
| Runtime | Bun/Node behind Caddy 2, systemd unit `rooh-erp`, port 3000 |

Never introduce: another router (react-router-dom), Next.js/Express, Supabase/Lovable Cloud, any external SaaS backend. The school self-hosts.

## 3. Architecture rules
1. **Student ID is the master key.** Every student record in every store/table is keyed by `studentId` (text, exactly as issued). Each new module must show its data on `src/routes/staff.student.$id.tsx`.
2. **Employee ID** is the key for all staff data.
3. **One store per module** in `src/lib/*-store.ts`. Business rules live only there (see `src/lib/AGENTS.md`). UI files never re-implement maths.
4. React contexts live only in `src/components/app/context.ts`.
5. Nav/page registry is only `src/lib/modules.ts`; access via `RequirePerm` + `permsOf()` from `hr-store.ts`.
6. Server-only code: files ending `.server.ts`; RPCs via `createServerFn` in `*.functions.ts`, which must `await import()` server modules inside handlers.
7. `process.env` only inside server handlers. Never in browser code.
8. Do not edit `src/routeTree.gen.ts` (generated).

## 4. Coding conventions
Full rules with examples: `docs/CODE_STANDARD.md`. Follow it for every line of new code. `bun run check` runs typecheck, lint and tests.
- TypeScript strict; typecheck with `bunx tsc --noEmit`.
- UI text in English. Team communication in Bengali.
- Use `AppShell` + blocks from `src/components/app/ui.tsx`; follow `docs/design-guide.md`.
- Colors only via semantic tokens in `src/styles.css` (brand: orange `#F68949`, teal `#00393C`, slate `#303E3F`, cream `#FFE8D2`). No hard-coded color classes.
- Tables use `PageHeader` + `PageTools.tsx` (search/print/PDF/Excel/CSV; formula-cell neutralised).
- All print/PDF via `src/lib/print-pad.ts`. Dates via `DateField`.

## 5. Database rules
- Schema only in `src/lib/db/schema.ts`; connection only in `src/lib/db/client.server.ts`.
- Change schema → `bun run db:generate` → commit new file in `drizzle/`. **Never edit an applied migration** (`drizzle/0000_init.sql`).
- Money: `numeric(12|14,2)`. Never float columns for money.
- `finance_ledger` and `audit_log` are append-only: no UPDATE/DELETE, corrections are reversal rows.
- Never delete school data. Use status fields.
- Migrations run automatically in `deploy.sh` when `DATABASE_URL` is set.

## 6. Security requirements
- Passwords: salted PBKDF2-SHA256 210k (`src/lib/auth.server.ts`) — never plaintext, never hashed only in the browser for real accounts.
- Sessions: random 32-byte token in HttpOnly cookie `rooh_sid`; only SHA-256 hash stored in `auth_sessions`; invalidated by `employees.auth_version` change.
- Every new server function that reads/writes school data **must** verify the session and permission on the server. Browser `RequirePerm` is UX only.
- Maker ≠ checker for money: collector/maker can never approve their own entry. Never auto-approve.
- No secrets in code or docs. SMS key only as server env `SMS_API_KEY`. `.env` stays on the VPS (chmod 600).
- `/api/*` routes are public: return no private data without verifying the caller.

## 7. Testing requirements
- Run `bunx vitest run` before and after every change (baseline: 34 files / 345 tests pass).
- Any changed rule (price, limit, permission, approval, date) gets a test next to its store with concrete values.
- Server code: add tests in `src/lib/*.server.test.ts` without needing a live DB where possible.

## 8. Deployment restrictions
- Deploy = push to `main` → GitHub Action `.github/workflows/deploy.yml` → SSH → `deploy.sh` (build, verify assets, restart, health check, rollback).
- Do not change `deploy.sh`, the workflow, Caddy, systemd or `vite.config.ts` preset handling without approval. Missing `NITRO_PRESET=node-server` previously broke the live site (unstyled pages).
- Never run destructive commands on the VPS DB. Never expose port 5432/32768.

## 9. Never change without explicit approval
- Router/framework, folder structure, store-per-module pattern, Student ID key.
- Fee maths (`balanceOf`, `studentDues`, `feeSummary` grace lock), result maths (`termResult`, `gradeOf`), salary maths (`payslipOf`, `aitOf`), scoring (`evalScore`, `applicantScore`), canteen wallet/stock rules, workflow no-auto-approve rules.
- Brand tokens, logo, letterhead, Task Navigator layout.
- `deploy.sh`, CI workflow, applied migrations, `.env`.
- Removing the demo login fallback — only after all staff exist in the `employees` table (B3).
- Switching off the old ERP — school sign-off only.


> Verified 10 Nov 2026: 13 tables (schema.ts), 111/111 tests (bunx vitest run); 27 Dec 2026: 345/345. Not production-grade: only staff auth is server-side. Concurrency, browser-storage migration, disaster recovery and unverified claims: see `docs/MIGRATION_SAFETY.md`. Rule precedence: AGENTS.md and src/lib/AGENTS.md win over this file if they ever differ.

## School ERP skill (read first, update last)
The project skill `.claude/skills/school-erp/` holds the design system, role views, rules and progress log. Use it for every task, and finish each code change with its "After every task" steps (`python3 .claude/skills/school-erp/scripts/sync.py --log "..."`; on Windows `python`).
