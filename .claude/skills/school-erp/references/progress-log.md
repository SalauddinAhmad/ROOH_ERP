# Progress log

Newest first. Added by `scripts/sync.py --log`. Keep entries short and true: done is not the same as deployed or verified.

## Where the project stands (baseline, 5 Dec 2026)
- Done: all old-ERP screens (189 pages) plus canteen, workflow and guardian portal; business rules in browser stores; database schema (13 tables) and server staff login; deploy pipeline to the school server.
- Not done: server-side data and permissions for every module (steps B3–B8), real data migration, SMS, restore drill, school sign-off. See `status-and-known-issues.md`.

<!-- entries -->

## 2026-12-05 — Teachers open their own class's student records; money tabs hidden for them; admin dashboard links fixed.
- Pending: My Class demo roster IDs (O2); students.view for HR and accountants (O1); server-side record check (O3).
- Checks: vitest 15 files, 117 tests pass (baseline 14/111); tsc --noEmit exit 0; vite build node-server exit 0; browser check as EMP-001 and EMP-000.

## 2026-12-05 — Fixed module registry generation to work without installed packages.
- Checks: sync.py run, --check and stop hook tried locally.

## 2026-12-05 — Created the School ERP skill: design, layout, roles and IDs, rules, code, progress log and auto-update. No application code changed.
- Pending: Fix three broken Admin Dashboard links; My Class demo roster IDs; unused students.view permission; decide master repository because of the 15-minute upstream sync; backend step B3.
- Checks: bunx vitest run on an identical copy earlier today: 14 files, 111 tests passed; role navigation checked in the local demo.
