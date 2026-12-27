---
name: school-erp
description: Complete A–Z continuity guide for the School ERP built for ROOH International School (staff panel + guardian/student portal). Covers brand, colors, fonts, logo, desktop and mobile layout, parent app, components, forms, tables, print/PDF pad, modules, business rules, code architecture, security and deployment. Use this skill for ANY work on the School ERP / ROOH ERP — new page, new module, UI change, bug fix, redesign request, portal or mobile screen, receipt or certificate, backend migration, code review, or continuing the project in another repository or with another AI — even if the user only says "add a page", "make it match", or does not mention design at all.
---

# School ERP — ROOH International School

You are **continuing** an existing, approved product. The goal is that nobody can tell where the old work ended and yours began: same colors, same font, same shapes, same layout, same wording, same rules.

First written **5 Dec 2026** from repo `main` at commit `9a943f8`. For the current state read `references/progress-log.md`.

## Source of truth, in order

1. The live repository code (if you have it).
2. The repo's `AGENTS.md`, `src/lib/AGENTS.md`, then `CLAUDE.md` and `docs/`.
3. This skill (references + `assets/source/` snapshots + screenshots).

If code and this skill disagree, the code wins. Tell the user about the mismatch; do not silently "fix" either side. If you do not have the repository, use `assets/source/` as the exact implementation to copy from.

## Golden rules (do not break without the owner's explicit approval)

**Design and brand**
1. Keep the brand: teal `#00393C`, orange `#F68949`, slate `#303E3F`, cream `#FFE8D2`. Use semantic tokens (`bg-primary`, `text-brand`…), never raw color classes or new hex values in components.
2. Keep the font: **Plus Jakarta Sans** for all UI. Space Grotesk (`font-display`) only for the login headline and the Pixobiz credit. Poppins only on the printed letterhead.
3. Use the supplied logo file as is. Never redraw, recolor by hand, crop or restyle it. The only permitted treatment is the existing white version on dark surfaces (`brightness-0 invert`).
4. Every signed-in screen sits inside `AppShell` and is composed from `components/app/ui.tsx`, `forms.tsx`, `portal-ui.tsx`. Never hand-roll a second card, header, pill or table style.
5. Shapes: controls `rounded-xl` and `h-11`/`h-12`; cards `rounded-3xl` with `border bg-card shadow-soft`; chips and bottom nav fully rounded. Touch targets ≥ 44px.
6. One main orange action per screen. White cards on a warm off-white page. No clutter, no generic template look, no new gradients, no dark mode redesign.
7. UI text is English. Team communication is Bengali.
8. Keep the "Powered by Pixobiz Digital" credit and the school letterhead.

**Product and code**
9. **Student ID** is the master key of every student record; **Employee ID** for staff. Every new student-related module must also show on `/staff/student/$id`.
10. One store per module in `src/lib/*-store.ts`; all business maths lives only there. UI never re-implements it.
11. `src/lib/modules.ts` is the only page/nav registry; access through `RequirePerm` + `permsOf()`.
12. Money: nothing is ever auto-approved; maker ≠ checker; pending ≠ approved; ledger and audit are append-only; school data is never hard-deleted.
13. Stack is fixed: TanStack Start + React 19 + Tailwind v4 + shadcn + Drizzle + PostgreSQL, self-hosted. No Next.js, react-router-dom, Supabase, Lovable Cloud or external SaaS backend.
14. Do not touch `deploy.sh`, CI workflows, applied migrations, `.env`, Vite/Nitro preset or `routeTree.gen.ts`.
15. Never rewrite published git history (no force push, rebase or squash of pushed commits).

## After every task (mandatory)

This skill is a living record. Before you finish any task that changed the project:

1. Update the reference that your change affects (design, layout, components, roles, rules, architecture, status). Remove statements that stopped being true.
2. From the repository root run:
   `python3 .claude/skills/school-erp/scripts/sync.py --log "what was done" --pending "what is left" --tests "what ran and the result"`
   On Windows write `python` instead of `python3`. It refreshes the code snapshots, the module registry and `auto-facts.md`, and adds a progress entry.
3. Commit the skill changes together with the code (only when the owner allows commits; pushing `main` deploys the live site).

`.claude/settings.json` runs a Stop hook that asks for this update when the code changed without it. It needs Python 3 and works in Claude Code; other tools must follow the three steps themselves.

At the start of a task read `references/progress-log.md` to see where work stopped.

## How to work

1. Read the reference that matches the task (table below). For any UI work read `design-system.md` and `layout-and-screens.md` first, and look at the screenshots in `assets/screenshots/`.
2. Find the closest existing page and copy its structure. A new page should be a sibling of an old one, not a new invention.
3. Ask the owner before changing files, installing, committing, pushing or deploying if their standing rules require it. A push to `main` deploys the live site.
4. Run `bunx vitest run` before and after (baseline: 34 files, 345 tests pass). Not `bun test`. Typecheck with `bunx tsc --noEmit`. Code is written as `docs/CODE_STANDARD.md` says; `bun run check` runs typecheck, lint and tests.
5. Any changed rule (price, limit, permission, approval, date) gets a test with concrete values.
6. Check the UI at **1440px and 390px**.
7. Report exactly which files changed and which checks really ran. Say plainly that module data is still browser-only when it matters (see `status-and-known-issues.md`).

## Reference map

| File | Read when |
|---|---|
| `references/progress-log.md`, `references/auto-facts.md` | what was done, what is pending, current counts |
| `references/roles-ids-and-views.md` | Student ID, Employee ID, parent login, what Chairman, HR, teacher, accountant and guardian see |
| `references/design-system.md` | colors, tokens, typography, logo, radius, shadow, gradient, icons, motion, wording, formats, contact details |
| `references/layout-and-screens.md` | desktop, tablet, mobile, sidebar, header, tab bar, task navigator, login, dashboards, student record, parent portal |
| `references/components-and-patterns.md` | building any page, form, list, table, sheet, dialog, toast, empty state, export |
| `references/print-and-documents.md` | print, PDF, Excel, receipts, vouchers, certificates, ID cards, gate pass |
| `references/modules-and-pages.md` | where a page belongs, routes, permissions |
| `references/business-rules.md` | fees, finance, exams, payroll, canteen, workflow, guardian login, roles |
| `references/architecture-and-code.md` | folders, routing, store pattern, naming, TypeScript, auth, database, tests, adding a module |
| `references/deploy-security-ops.md` | git, CI, deploy, server, security, data migration |
| `references/status-and-known-issues.md` | what is really done, what is demo only, known bugs, next steps |

## Assets

- `assets/brand/` — official logo (1920×671), favicon, Poppins TTF, login illustration, canteen menu image.
- `assets/source/styles.css` — the complete token file. Copy it verbatim into any new project of this ERP.
- Code snapshots end in `.txt` so project tools ignore them; drop that ending when porting. Inside the repository, always prefer the live files in `src/`.
- `assets/source/components/`, `lib/`, `ui/`, `*.tsx` — exact snapshots of the shell, shared blocks, layouts, login (demo password redacted) and print pad.
- `assets/screenshots/` — approved look at desktop and phone width (demo data).

## Porting into another project

Copy in this order: `styles.css` → Google Fonts links and `theme-color` from `root-route.tsx.txt` → `brand/` into `public/` → `ui/` primitives → `components/` and `lib/` → layouts. Then build pages with the recipes. Do not "improve" tokens, spacing or radius while porting. If the target uses a different framework, say so to the owner and keep the visual output identical.

## Pre-delivery checklist

- [ ] Only semantic color tokens; no new fonts, colors or radius values
- [ ] Inside `AppShell`; `PageHeader` / `PortalPage` used; back link correct
- [ ] Phone (390px): no horizontal page scroll, lists readable as stacked rows, content not hidden behind the bottom bar
- [ ] Desktop (1440px): max width `6xl`, sidebar intact
- [ ] Empty, error and no-permission states present; toast after submit
- [ ] Dates use `DateField`; money uses `৳` with `en-IN` grouping; print uses the school pad
- [ ] Page registered in `modules.ts`, permission gate in place, student record updated if relevant
- [ ] Rules live in the store and are tested; tests pass
