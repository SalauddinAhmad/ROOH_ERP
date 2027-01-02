<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

> Checked 25 Dec 2026: Lovable works on `academy-anchor-hub`, not on this repository. Commits made here were not in it, and its changes no longer arrive here. The rule against rewriting pushed history still applies.

- Project reference docs (old ERP scan, requirements) live in `docs/`; read them before building any module. Why: single source of truth for scope.
- All portal data is read through `src/lib/portal-data.ts` (demo data now) and the session through `src/lib/session.ts`; swap these for the school's own API later. Why: app is self-hosted with no Lovable backend.
- Fee lock is decided by `feeSummary()` using the admin-set grace days; the real server must enforce the same rule. Why: client-side lock alone can be bypassed.
- All signed-in areas use `AppShell` + blocks from `src/components/app/ui.tsx`; follow `docs/design-guide.md`. Why: one consistent pattern across every section.
- React contexts live in `src/components/app/context.ts`, never in route files. Why: route code-splitting creates duplicate context instances.
- Staff, roles/permissions and class data go through `src/lib/hr-store.ts` (leave and check-ins are saved on the school server through `hr-payroll-client.ts`); route access uses `RequirePerm` and nav is filtered by `permsOf()`. Why: one permission model for every module; the real API must enforce the same checks.
- ERP sections live in `modules.ts`, gated by `module.<id>`; locations live in hr-store. Why: one nav/access registry.
- Old-ERP admission extras (school history, guardian, Yes/No, blood group) live only in `src/components/app/AdmissionExtras.tsx` and every date input uses `DateField`. Why: one form/view shared by Admission Form, Student Admission and Student Details.
- The guardian portal reads the signed-in student's profile, fees and records from guardian-session server functions, never from browser stores; the fee lock keeps the `portalFeeItems()` maths. SMS API key only as server env SMS_API_KEY. Why: a parent's new phone must show the same data as the school; secrets never in the browser.
- Every student record in every store is keyed by `studentId`; the full record page `src/routes/staff.student.$id.tsx` reads all stores by that ID, and `StudentIdLink`/`StudentIdSearch` in `src/components/app/StudentId.tsx` link to it. Why: the Student ID is the single key to a student's full history; each new module must add its data there.
- Student photos use `StudentPhoto` and the student store's optional media URL or resized demo data URL; never fabricate a portrait for an actual student. Why: older metadata-only uploads are not image content, and the school API must eventually supply private media.
- Student record attendance and explicit student memberships are selected by ID across all classes; class-wide schedules are labelled current-class data. Why: class changes must not hide a student's own history or imply a stored enrolment history that does not exist.

- Each module has one `src/lib/` store; read `src/lib/AGENTS.md`. Why: one rule implementation, also enforced by the real server.
- Table Search/Print/PDF/Excel/CSV comes from `PageTools.tsx` via `PageHeader`; exports neutralise formula cells. Why: parity in one place.
- Every print and PDF uses the school pad in `src/lib/print-pad.ts` (`printPad`, `downloadPadPdf`, `amountInWords`); ID cards use `src/components/app/IdCard.tsx`; pages that print their own design add `data-no-pad`. Why: old-ERP parity — paper never copies the screen.
- Shared letterhead layout and palette are defined in global CSS; print frames load that stylesheet and PDFs embed the same font and read its palette tokens. Why: paper and downloaded reports must share the same branding.
- Section navigation uses the shared light Task Navigator in the `AppShell` drawer and embedded on section URLs, with a wrapping group grid and uncapped task/search lists; `modules.ts` remains its only page registry. Why: direct visits and back links offer real task selection instead of an instructional placeholder.

- Reconciliation and month-end snapshots live in finance-store and use ledger totals; discount recommendations reuse fee-store discounts. Why: one source of balances and student fee history, with no duplicate approval data.
- Accounting deletion is checked by hr-store deletionCheck at store mutations and hidden in page actions; these are demo controls, never production authorization. Why: the school API must independently authenticate and enforce all permissions and period locks.
- User Settings updates the HR employee's single credential, role and account-state source; staff sessions carry its credential revision, and changed credentials are salted PBKDF2 demo hashes. Why: disabling/resetting accounts must also invalidate Employee-ID login and existing browser sessions; the school server must replace this demo boundary.
- Fee balances and guardian access count approved collections only; pending collections reserve collectible amounts, and decisions require the collector's Employee ID and an independent permitted approver. Why: fee dues, receipts and finance ledger must agree without duplicate collection or self-approval; the school API must enforce these rules atomically.
- Central data: PostgreSQL via Drizzle; schema only in `src/lib/db/schema.ts`, connection in `src/lib/db/client.server.ts`, migrations in `drizzle/`. Why: one typed schema; stores move to the server module by module.

## School ERP skill (read first, update last)
Before any work read `.claude/skills/school-erp/SKILL.md` and `references/progress-log.md`. Keep branding, colors, fonts and UI as described there. After any code change follow its "After every task" steps.
