# ROOH School ERP — Master Blueprint (A–Z)

> One file to understand the whole project: what it is, how it is built, what is done, what is left and how to start working.
> Last updated: 10 Nov 2026 · Owner: ROOH International School (MD: Munaem Billah) · Built by Pixobiz Digital

---

## 0. Read this first (5-minute onboarding)

| If you are… | Read in this order |
|---|---|
| New developer / AI agent | §1 → §3 → §4 → `AGENTS.md` → `src/lib/AGENTS.md` → §7 → §9 |
| Deploying / server work | §5 → `docs/backend.md` → `deploy.sh` |
| Building a new module | §4.3 rules → `docs/design-guide.md` → copy an existing store + UI pair |
| Importing real school data | `docs/migration-school-data.md` (never into browser demo stores) |

**Golden rules (never break):**
1. **Student ID is the master key.** Every record is stored by `studentId`; every new module must appear on `/staff/student/$id`.
2. **One store per module** in `src/lib/*-store.ts` — business rules live only there.
3. **Self-hosted only.** No Lovable Cloud / external SaaS backend. School VPS + PostgreSQL.
4. **Never auto-approve money.** Maker ≠ checker; pending ≠ approved.
5. **UI in English, team communication in Bengali.** Mobile-app-like UI for guardians.
6. **Never delete school data; never switch off the old ERP** until cutover sign-off (§8).

---

## 1. Vision

Replace the old vendor ERP (32 menus / 189 pages) with a modern, owned, mobile-friendly system for a multi-branch school (House 35, Road 05, Sector 13, Uttara, Dhaka):

- **Staff panel** — 9 ERP sections + Canteen + Workflow, permission-filtered.
- **Guardian/Student portal** — fees, dues popup/lock, attendance, results, diary, canteen history.
- **Chairman/Principal view** — approvals, KPIs, audit, safeguarding.
- **One login screen** — Student ID → portal, Employee ID → staff panel.

---

## 2. Brand & design

| Token | Value |
|---|---|
| Orange (accent) | `#F68949` |
| Deep teal (primary) | `#00393C` |
| Slate (text) | `#303E3F` |
| Cream (surface) | `#FFE8D2` |
| Print font | Poppins, teal-gray letterhead, logo left / contact right |

- All signed-in pages: `AppShell` + blocks from `src/components/app/ui.tsx` (see `docs/design-guide.md`).
- Navigation: light **Task Navigator** (wrapping groups, no horizontal scroll, uncapped lists) driven only by `src/lib/modules.ts`.
- Every table: Search / Print / PDF / Excel / CSV via `PageTools.tsx`.
- Every print: school pad from `src/lib/print-pad.ts`.
- Footer credit: "Powered by Pixobiz Digital" (`PoweredBy` in `Brand.tsx`).

---

## 3. Technology stack

```text
Browser (React 19, Tailwind v4, shadcn)
        │
TanStack Start v1  ── server functions (createServerFn) + /api routes
        │  built by Vite + Nitro (preset: node-server), run with Bun/Node
        │
Caddy 2 (HTTPS, auto SSL) → 127.0.0.1:3000 (systemd: rooh-erp)
        │
PostgreSQL 17 (Docker, host port 32768, firewalled) ← Drizzle ORM
        │
Nightly pg_dump 03:00 → /var/backups/rooh (30-day retention)
```

| Layer | Choice | Where |
|---|---|---|
| Framework | TanStack Start 1.x | `src/routes/` (~246 route files) |
| Styling | Tailwind v4 tokens | `src/styles.css` |
| DB schema | Drizzle | `src/lib/db/schema.ts`, `drizzle/` |
| DB connection | postgres.js, lazy `DATABASE_URL` | `src/lib/db/client.server.ts` |
| Auth (server) | hashed passwords, HttpOnly cookie, rate limit | `src/lib/auth.server.ts`, `auth.functions.ts` |
| Tests | Vitest (~110 tests) | `src/lib/*.test.ts` |
| CI/CD | GitHub Actions → SSH → `deploy.sh` | `.github/workflows/deploy.yml` |

---

## 4. Code map

### 4.1 Folders
```text
src/
  routes/            pages (index = login, staff.* = staff panel, portal.* = guardian)
  components/app/    shared UI: AppShell, ui.tsx, PageTools, IdCard, *-ui.tsx per module
  lib/               one store per module + db/ + auth + print-pad
docs/                requirements, old-ERP scan, design guide, backend, migration
drizzle/             SQL migrations
scripts/             staff-login.ts (create/reset server login), staff-import.ts (staff list CSV)
deploy.sh            atomic build + health check + rollback
```

### 4.2 Module → store → UI

| # | Module | Store (rules) | UI |
|---|---|---|---|
| 1 | Admissions & Students (17) | `student-store.ts`, `lead-store.ts` | `AdmissionExtras.tsx`, `StudentId.tsx` |
| 2 | Fees (17) | `fee-store.ts` (`balanceOf`, `studentDues`) | `fees-ui.tsx` |
| 3 | Academics (19 + SPR/ECA/Library 19) | `academic-store.ts`, `spr-store.ts` | `academics-ui.tsx`, `spr-ui.tsx` |
| 4 | Exams & Results (13) | `exam-store.ts` (`termResult`, `gradeOf`) | `exams-ui.tsx` |
| 5 | HR & Payroll (29) | `hr-store.ts`, `payroll-store.ts` (`payslipOf`, `aitOf`) | `hr-ui.tsx` |
| 5b | Evaluation / Recruitment / Daily Task (13) | `talent-store.ts` | `talent-ui.tsx` |
| 6 | Finance & Accounts (19 + reconciliation/close) | `finance-store.ts` (`ledger`) , `bill-check.ts` | `finance-ui.tsx` |
| 7 | Front Office (8 + Leads) | `front-store.ts` | `front-ui.tsx` (`CrudPage`) |
| 8 | Store & Operations (24) | `ops-store.ts` (`saveDeal`) | `ops-ui.tsx` |
| 9 | Settings | `settings-store.ts` | `settings-ui.tsx` |
| + | Canteen POS & wallet (7 + portal) | `canteen-store.ts` | `canteen-ui.tsx` |
| + | Workflow engine R1 | `workflow-store.ts` | `workflow-ui.tsx` |
| + | Calendar | `calendar-store.ts` | `calendar-ui.tsx` |
| + | Guardian logins | `guardian-store.ts` | `portal.*` routes |

### 4.3 Rules for adding a module
1. Register the page in `modules.ts` (gated by `module.<id>`, permission via `RequirePerm`).
2. Create one store; put every calculation there; write Vitest tests for each money/limit rule.
3. Use `AppShell`, `PageHeader` (gives PageTools), `DateField`, `printPad`.
4. Add the module's data to the student record page if it concerns a student.
5. Add one rule line to `src/lib/AGENTS.md`.

---

## 5. Infrastructure & operations

| Item | Value |
|---|---|
| Live URL | https://portal.roohschool.edu.bd |
| VPS | Hostinger KVM 2, Ubuntu 24.04, `187.77.132.128` |
| App dir | `/var/www/rooh-erp/app` (`.env` chmod 600, holds `DATABASE_URL`) |
| Service | `systemctl restart rooh-erp` · logs `journalctl -u rooh-erp` |
| DB container | `postgresql-p44e-postgresql-1` (postgres:17), user `rooh_admin`, db `rooh_erp` |
| Firewall | UFW: 22/80/443 open; 5432 and 32768 denied |
| Backup | `/etc/cron.d/rooh-backup`, 03:00 daily, 30 days, test dump verified |
| Health | `curl http://127.0.0.1:3000/api/health` → `{"app":"ok","database":"ok"}` ✅ |

**Deploy flow:** push to `main` → GitHub Actions → `deploy.sh`: git pull → migrations → `NITRO_PRESET=node-server` build into fresh output → verify server/CSS/JS/logo → keep old hashed assets → restart → HTTP health check → automatic rollback on failure.

**Known pitfalls (already solved — do not reintroduce):**
- Building without `NITRO_PRESET=node-server` → unstyled page / 404 assets.
- Building in place while the service runs → CSS 404 race. Keep atomic build.
- Low RAM during build → add 2 GB swap (`/swapfile`) — confirm it exists on the VPS.
- Hostinger maps Postgres to host port `32768`, not `5432`.

---

## 6. Security model (current)

| Area | Status |
|---|---|
| Staff login on server (DB-backed, hashed, HttpOnly cookie, 5 tries → 15-min lock) | ✅ Done (falls back to demo login for IDs not in DB) |
| Demo staff credentials (salted PBKDF2 in browser, auth revision) | ⚠️ Demo only |
| Permissions | ⚠️ Checked in browser (`permsOf`, `RequirePerm`) — must move to server |
| Student/guardian login + SMS OTP | ⚠️ Browser demo; real SMS needs provider + `SMS_API_KEY` on server |
| Money approvals (maker–checker, no self-approval, approval limits) | ✅ Rules + tests in stores; ⚠️ server must enforce |
| Audit log | ✅ append-only in store and DB schema |
| Secrets | Only on VPS `.env`; never in code or chat |

---

## 7. Status board

### ✅ Done
- 189/189 old-ERP pages have an equivalent (206+ screens in 9 sections).
- Student master record (full lifecycle, photo, fees, attendance, results, SPR, clubs, library, canteen, TC).
- Fees with pending/approved separation, receipts, dues lock & popup.
- Exams with class-specific grading, report cards, promotion (duplicate blocked).
- HR full staff file, payroll with half-day/joining-date proration, payslips, letters.
- Finance: ledger, 4-signature vouchers, reconciliation, month-end close, Head Accountant / Accountant roles, Chairman approval limit (default ৳25,000).
- Store/procurement chain, transport, Front Office, Leads, Calendar 2026–27.
- Canteen POS: cash + ID wallet, walk-in sale, stock, shifts, refunds, Finance settlement.
- Workflow R1: My Day, Review Queue, Requests, Audit, Chairman/Principal dashboards, safeguarding.
- Prints: school pad, ID cards, admit cards, certificates.
- Infra: VPS, SSL, CI/CD with rollback, PostgreSQL, nightly backup, server staff login.

### 🔄 In progress — backend migration (module by module)
| Step | Scope | State |
|---|---|---|
| B1 | Schema, migrations, health | ✅ |
| B2 | Server staff login | ✅ code; create first login with `scripts/staff-login.ts` on VPS |
| B3 | Server-side permissions + all staff in DB, then disable demo login | ⏳ code done 25 Dec 2026; left: real staff list, then remove the demo login |
| B4 | Students & guardians on server (login + OTP) | ⏳ |
| B5 | Fees + append-only finance ledger on server | ⏳ |
| B6 | Attendance, exams/results | ⏳ |
| B7 | HR/payroll, ops, canteen, remaining stores | ⏳ |
| B8 | Restore drill from backup + offsite encrypted copy | ⏳ |

### ⏳ Remaining / blocked
| Task | Blocked by |
|---|---|
| Real data migration (students, staff, fees, attendance, results) | School-supplied files (see `docs/migration-school-data.md`) |
| Staff CSV import + biometric attendance for payroll | Staff file + device export |
| Real SMS (OTP, due reminders) | SMS provider account + server key |
| Thermal 80/58 mm canteen receipt layout | Not started (no blocker) |
| Attendance absence reason, fee advance wallet, CSV row error report | Not started |
| Result formula, payroll deduction, access policy sign-off | School approval |
| Multi-computer sync | Backend steps B3–B7 |
| Final cutover & old ERP shutdown | All of the above + trial run |

---

## 8. Cutover plan (go-live checklist)
1. All modules read/write PostgreSQL through server functions; demo stores off.
2. Server enforces login, permissions, approvals, period locks.
3. Import school files to staging → duplicate report → reconcile totals with old ERP.
4. Restore drill from a nightly backup succeeds.
5. Limited trial (one branch / two weeks) in parallel with old ERP.
6. School written sign-off → switch → keep old ERP read-only for archive.

---

## 9. How to start working (developer quick start)
```bash
bun install
bun run dev                 # local preview
bunx vitest run             # all tests must pass
bunx tsc --noEmit          # typecheck
# DB (needs DATABASE_URL)
bunx drizzle-kit generate   # after editing src/lib/db/schema.ts
bunx drizzle-kit migrate
```
**Next concrete task for a new contributor:** finish B3 — the `requireStaff(perm)` middleware and `scripts/staff-import.ts` are written (25 Dec 2026). Left: load the school's real staff list into `employees` on the VPS, then remove the demo login fallback with the owner's approval. After that B4, where the first server functions use `requireStaff`.

---

## 10. Related documents
- `AGENTS.md`, `src/lib/AGENTS.md` — architecture rules
- `roadmap.md` — task checklist
- `docs/requirements.md`, `docs/old-erp/` — scope & old-ERP scan
- `docs/design-guide.md` — UI pattern
- `docs/backend.md` — server/DB setup
- `docs/migration-school-data.md` — data import procedure
- `docs/canteen.md` — canteen module
