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

- Project reference docs (old ERP scan, requirements) live in `docs/`; read them before building any module. Why: single source of truth for scope.
- All portal data is read through `src/lib/portal-data.ts` (demo data now) and the session through `src/lib/session.ts`; swap these for the school's own API later. Why: app is self-hosted with no Lovable backend.
- Fee lock is decided by `feeSummary()` using the admin-set grace days; the real server must enforce the same rule. Why: client-side lock alone can be bypassed.
- All signed-in areas use `AppShell` + blocks from `src/components/app/ui.tsx`; follow `docs/design-guide.md`. Why: one consistent pattern across every section.
- React contexts live in `src/components/app/context.ts`, never in route files. Why: route code-splitting creates duplicate context instances.
- Staff, roles/permissions, leave, check-ins and class data go through `src/lib/hr-store.ts`; route access uses `RequirePerm` and nav is filtered by `permsOf()`. Why: one permission model for every module; the real API must enforce the same checks.
- ERP sections (old 32 menus grouped into 9) are defined only in `src/lib/modules.ts`; each section is gated by a `module.<id>` permission and branches/buildings live in `hr-store`. Why: one registry drives nav, dashboard and access.
- Old-ERP admission extras (school history, guardian, Yes/No, blood group) live only in `src/components/app/AdmissionExtras.tsx` and every date input uses `DateField`. Why: one form/view shared by Admission Form, Student Admission and Student Details.
- Fee setup, forwarded fees (invoices), payments, discounts live in `src/lib/fee-store.ts`; dues/discount maths only in its `balanceOf()`/`studentDues()`; shared fee UI in `src/components/app/fees-ui.tsx`. Why: one money rule for every fee page; the real server must apply the same maths and approvals.
- Guardian portal fees come from `fee-store` via `portalFeeItems()` merged in `useStudent()`; lock grace days and SMS settings live in fee-store `settings` (SMS API key only as server env SMS_API_KEY). Why: staff and guardian see the same money data; secrets never in the browser.
- Academics data (classes/sections, subjects, routine, attendance, HW/CW/CT/projects, diary, lesson plans, substitutes) lives only in `src/lib/academic-store.ts`; shared Academics UI (class picker, TaskPage, mark sheet) in `src/components/app/academics-ui.tsx`. Why: one rule set for teacher clashes, marks and attendance; the real server must enforce the same checks.
- Hifz/Arabic SPR (halaqas, targets, daily progress), ECA clubs and Library (items, store receipts, sales, issue/return, late fine) live only in `src/lib/spr-store.ts`; both programs share one UI in `src/components/app/spr-ui.tsx`. Why: one implementation per rule; the real server must enforce stock, one-halaqa-per-student and fine rules.
- Every student record in every store is keyed by `studentId`; the full record page `src/routes/staff.student.$id.tsx` reads all stores by that ID, and `StudentIdLink`/`StudentIdSearch` in `src/components/app/StudentId.tsx` link to it. Why: the Student ID is the single key to a student's full history; each new module must add its data there.
- Student photos use `StudentPhoto` and the student store's optional media URL or resized demo data URL; never fabricate a portrait for an actual student. Why: older metadata-only uploads are not image content, and the school API must eventually supply private media.
- Student record attendance and explicit student memberships are selected by ID across all classes; class-wide schedules are labelled current-class data. Why: class changes must not hide a student's own history or imply a stored enrolment history that does not exist.
- Exams & Results data (report weights, grading, term marks, behaviour, publishing, promotions, eligibility, temporary passes, schedules) lives only in `src/lib/exam-store.ts`; result maths only in its `termResult()`/`gradeOf()`, shared UI (ReportCard, MarkEntry) in `src/components/app/exams-ui.tsx`. Why: one result rule for report cards, promotion and the student record; the real server must compute and publish the same way.
- HR & Payroll extras (titles, designations, departments, HR attendance corrections, resignation flow, letters, exit interviews, pay profiles, AIT/overtime rules, increments, adjustments, salary runs) live only in `src/lib/payroll-store.ts`, keyed by Employee ID; salary maths only in its `payslipOf()`/`aitOf()`; shared UI in `src/components/app/hr-ui.tsx` (+ hr-letters, hr-profile, hr-month-input). Why: one pay rule for salary sheet, payslip, bank list and settlement; the real server must apply the same maths before paying.
- HR Evaluation (360° forms, student feedback), Recruitment (requests, applicants, CV bank, interview score) and Daily Task live only in `src/lib/talent-store.ts`, keyed by Employee ID; scoring only in its `evalScore()`/`applicantScore()`; UI in `src/components/app/talent-ui.tsx`. Why: one scoring rule; the real server must enforce the same no-self-evaluation and one-per-month checks.
- Finance & Accounts (income/expense heads and entries, transfers, petty cash, purchase bills, budgets, Karz-e-Hassana) live only in `src/lib/finance-store.ts`; the cash book is only its `ledger()` (approved fee payments + approved finance entries); UI in `src/components/app/finance-ui.tsx`. Why: one money trail; the real server must enforce the same maker–checker, no-overdraw and Karz approval-order rules.
