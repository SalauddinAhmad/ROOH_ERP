# Architecture and code

## Stack (fixed)
TanStack Start 1.x (React 19, TanStack Router file routes, TanStack Query) · Vite 8 + Nitro **node-server** · Tailwind v4 + `tw-animate-css` · shadcn/ui (new-york) + Radix · lucide-react · sonner · zod 3 · date-fns / react-day-picker · jsPDF + autotable · PostgreSQL 17 + Drizzle + postgres.js · Vitest · Bun. Exact versions: `assets/source/package.json.txt`. `vite.config.ts` uses `@lovable.dev/vite-tanstack-config` which already includes the plugins — do not add them again. `bunfig.toml` blocks packages younger than 24h; do not add exclusions without asking.

## Folders
```
src/routes/            file routes: index (login), staff*.tsx, portal*.tsx, api/health.ts, __root.tsx
src/components/app/    app UI and module UIs; context.ts holds all React contexts
src/components/ui/     shadcn primitives
src/lib/               one store per module, db/, auth.*, session.ts, portal-data.ts, modules.ts, print-pad.ts
src/styles.css         tokens
drizzle/  scripts/  docs/  public/  deploy.sh  .github/workflows/
```
`src/routeTree.gen.ts` is generated — never edit. `staff.fees.collect.tsx` → `/staff/fees/collect`; `staff.tsx` and `portal.tsx` are layouts with `<Outlet />` and session guards.

## TypeScript and style
Strict, plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitReturns`, `noPropertyAccessFromIndexSignature` (`process.env["X"]`). Prettier: width 100, double quotes, semicolons, trailing commas. Alias `@/`. Existing files are compact (dense one-line JSX is common); match the file you edit.

## Rules
- Business logic only in the module store. UI only renders and calls.
- Contexts only in `components/app/context.ts` (route splitting duplicates them otherwise).
- Server code in `*.server.ts`; RPCs via `createServerFn` in `*.functions.ts` with `await import()` of server modules inside handlers. `process.env` only inside handlers.
- Student data read by guardians goes through `useStudent()` (`session.ts`) and `portal-data.ts` — swap points for the server API.

## Store pattern (copy exactly)
```ts
const KEY = "rooh-<module>-store-v1";
let state: State | null = null; const listeners = new Set<() => void>();
function load(): State {
  if (state) return state;
  if (typeof window === "undefined") return seed();           // cache a SERVER copy for SSR snapshots
  try { const raw = localStorage.getItem(KEY); state = raw ? { ...seed(), ...JSON.parse(raw) } : seed(); }
  catch { state = seed(); }
  return state;
}
function set(fn: (s: State) => State) { state = fn(load()); try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} listeners.forEach((l) => l()); }
export function useX<T>(select: (s: State) => T): T { return select(useSyncExternalStore(subscribe, load, () => SERVER)); }
export const getX = () => load();
export const x = { action(...): string | null { /* validate, permission, closed period, then set() */ } };
export function __resetX() { /* for tests */ }
```
- Actions return `null` on success or an error sentence (newer stores return `{ok}`/`{error}`); follow the file's convention.
- State is immutable; new fields must survive old saved data (merge over seed, migrate in `load`).
- IDs: `uid("PREFIX-")`.

Stores: academic, calendar, canteen, exam, fee, finance, front, guardian, hr, lead, ops, payroll, settings, spr, student, talent, workflow (+ bill-check, staff-data, portal-data).

Dependencies: hr → permissions for all; student → everything by studentId; fee → finance ledger + portal; academic → exams, workflow, portal; ops and canteen → pending finance entries.

## Shared tools
Stores save only through `createBrowserStore` (`browser-store.ts`). Dates: `dates.ts`. Record numbers: `record-ids.ts`. Hiding records: `archive.ts`. CSV and downloads: `csv.ts`, `download.ts`. All code rules: `docs/CODE_STANDARD.md`.

## Adding a module or page
1. Add the page to `modules.ts` (`{ name, built: "/staff/..." }`).
2. Create route file; use the section wrapper; set `head` title + noindex.
3. Put rules in the store; permission + closed-period checks in mutations.
4. Use `PageHeader`, `forms.tsx`, `DateField`, `printPad`.
5. Student data → add to `staff.student.$id.tsx`. Guardian view → portal page.
6. Add a Vitest test with concrete values; add one rule line to `src/lib/AGENTS.md` for a new store.

## Auth
Server (staff only): PBKDF2-SHA256 210k (`auth.server.ts`), cookie `rooh_sid` HttpOnly SameSite=Lax, 7 days, SHA-256 token hash in `auth_sessions`, `authVersion` invalidation, 5 fails/15 min. RPCs: `serverStaffLogin`, `serverMe`, `serverLogout`. Every new server function with school data uses `.middleware([requireStaff(perm)])` from `src/lib/require-staff.ts`. CSRF middleware in `start.ts`. Only server route: `GET /api/health`.
Browser: `session.ts` keys `rooh-portal-student`, `rooh-staff-employee`, `rooh-staff-session-version`, `rooh-staff-server-login` (login made by the server; checked with `serverMe` on opening and focus).
CLI: `bun scripts/staff-login.ts EMP-ID "Name" role` (ID alone = password reset); staff list: `bun scripts/staff-import.ts staff.csv [--apply]`.

## Database (`src/lib/db/schema.ts`, 13 tables)
branches, academic_sessions, employees, students, guardian_logins, auth_sessions, login_attempts, attendance, fee_invoices, fee_payments, exam_marks, finance_ledger, audit_log.
Text IDs; money `numeric`; forward-only migrations (`bun run db:generate`); never edit `drizzle/0000_init.sql`.

## Server migration recipe (module by module)
Extract pure rule functions → new migration → server functions with `requireStaff(perm)` + zod + transaction + audit row → switch hook to TanStack Query → keep browser store until verified. Money: `db.transaction`, `SELECT … FOR UPDATE` in fixed order, idempotency key, conditional `UPDATE … WHERE status='pending'`, DB CHECK collector ≠ approver, append-only triggers.

## Testing
`bunx vitest run` (node environment, `src/**/*.test.ts`). Stores are tested with an in-memory `localStorage` stub and `__reset*()` helpers; import modules dynamically after stubbing. Typecheck `bunx tsc --noEmit`. Files are LF everywhere (`.gitattributes`), also on Windows. Build check `NITRO_PRESET=node-server bunx vite build`.
