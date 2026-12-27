# Business Logic — ROOH School ERP

Rules as implemented in the browser stores (verified by reading code and the 111 Vitest tests). The real server must apply the **same** rules — reuse the functions, do not rewrite them.

## 1. Student admission & lifecycle — `student-store.ts`, `lead-store.ts`, `AdmissionExtras.tsx`
- Lead (Facebook/CSV/manual, deduped) → call/message timeline → Applicant → Student ID.
- Admission captures school history, guardian, blood group, Yes/No extras; admission-test image/PDF attached (metadata/data URL only).
- Draft autosave on admission form.
- Lifecycle: active → promotion (duplicate promotion blocked) → TC/exit; history kept, never deleted.
- Full record page `staff.student.$id.tsx` aggregates every store by Student ID.

## 2. Fees and dues — `fee-store.ts`
- Fee setup (heads, class amounts) → **forward** creates invoices per student/month.
- Facility prices need approval. Changing the amount of an approved facility sends it back to approval.
- Discounts apply inside `balanceOf()`, and only to bills made on or after the day the Chairman approved them; older bills keep their amount. Recommendations ≥20% need Principal/Chairman.
- `balanceOf()` / `studentDues()` are the only dues maths. **Only approved payments reduce due.**
- Pending payments **reserve** the collectible amount: a second collection cannot exceed `due − pending`.
- Guardian lock: `feeSummary()` locks the portal when dues are older than admin-set grace days (settings).
- Invoice with pending money cannot be deleted. A student billed twice for the same fee type in the same month is skipped and named on screen, whatever the description or kind. Non-finite amounts rejected.

## 3. Payment collection & maker–checker — `fee-store.ts`
- Collector must be an identified Employee ID with collect permission (display names ignored).
- Status pending → approved | rejected; a decided payment is immutable.
- Approver must differ from collector (Chairman included). Accountant can never approve.
- Senior Head Accountant approves up to the Chairman-set limit (default ৳25,000); above → Chairman. Super Admin no limit.
- Rejection restores availability; the invoice stays unpaid.

## 4. Financial ledger — `finance-store.ts`
- Cash book = `ledger()` = approved fee payments + approved finance entries. Nothing else.
- Income/expense heads, transfers, petty cash, purchase bills, budgets, Karz-e-Hassana (approval order enforced).
- No overdraw of an account. 4-signature vouchers for expense/income/purchase/petty cash.
- Reconciliation keeps discrepancies; month-end snapshot uses ledger totals; Accountant cannot close the month or delete (`hr-store.deletionCheck`).
- Ops purchases and canteen settlements enter as **pending** entries (canteen as cash clearing).
- Purchase-bill checker (`bill-check.ts`) is advisory, offline keywords only.

## 5. Exams & grading — `exam-store.ts`
- `termResult()` applies report weights; `gradeOf()` uses the class's own scale else the global default.
- Grade bands: upper limit derived from next band; duplicate names and inverted points rejected.
- Behaviour, publishing, promotion eligibility, temporary passes, schedules, admit cards.
- **Pending:** school sign-off on result formula.

## 6. Attendance — `academic-store.ts`, `hr-store.ts`, `payroll-store.ts`
- Student attendance per class/period; weekend override; "Mark rest present".
- Absence reason tracking is partial. Staff check-ins in hr-store; HR corrections in payroll-store.
- Biometric device import **not implemented** (blocked on device export).

## 7. HR & payroll — `hr-store.ts`, `payroll-store.ts`, `talent-store.ts`
- Roles: super_admin (MD, multiple), head_accountant, accountant, HR/admin, teacher, staff. `permsOf()` drives access.
- Employee ID auto-generated (next EMP-nnn), editable only on create, unique.
- `payslipOf()` = pay profile + allowances − deductions, half-day/pay proration, overtime; `aitOf()` tax.
- Salary sheet: HR or the Senior Head Accountant prepares and sends it (`submitRun`); only the Managing Director (role `super_admin`) approves it (`approveRun`) or returns it with a written reason (`returnRun`), never the person who sent it. While it waits, no amount of that month can change. Only an approved sheet is final and may be paid; "submitted" in the rules below means sent and approved.
- Salary run → salary sheet, payslip, bank list, settlement. Resignation flow, letters, increments.
- Salary change (first salary, raise or cut): another person with HR access must decide it, never the maker or the employee (`decideIncrement`). It counts from its start month (`grossOf`), not before the joining month.
- Arrears: when that month is already submitted, the difference is paid once with the next submitted salary, with its income tax and without unpaid days (`arrearsOf`). Deductions that a month's pay was too small for are taken from it. A cut can only start after the last submitted month; paid salary is never taken back.
- Salary period: from the joining date to the last working day of an approved resignation, at gross ÷ 30 a day (`salarySheet`, `payslipOf`). Nobody is on the sheet of a month outside it. Leave and absence count only inside the month and the period. A month that has not started cannot be submitted.
- Final settlement: the last salary is paid by the salary sheet, never by the settlement. The settlement suggests only arrears that no sheet will pay and money already paid for days after leaving (`finalPayOf`). An absence after the last working day that the sheet already deducted is paid back there too. After it no salary change is accepted.
- Employed again: a joining date after the last working day must be in a later month, and only once the last month is submitted and the settlement is saved (`joiningDateProblem`). It cannot be in a month that was submitted with the old job on the sheet.
- A salary change of 0 approves an old salary as it is, or pays an approved salary for a submitted month that the person was missing from. It needs a second person like any other. For a leaver it must be approved before the settlement is saved; Resign C&B says so when the last month was submitted without the person.
- Leave left = yearly quota − approved days of the calendar year the leave starts in (`leaveLeft`); approval is refused when too few days are left.
- Evaluation: no self-evaluation, one per month (`evalScore`); recruitment `applicantScore`.
- **Pending:** school sign-off on deductions.

## 8. Store & procurement — `ops-store.ts`
- Requisition → CS → PO → FR → SP strict order; payment limits by role.
- Stock changes only via `saveDeal()`; no negative stock; audit trail; transport routes/assignments.

## 9. Canteen POS & wallet — `canteen-store.ts`
- Hybrid: cash or ID wallet (Student ID or Employee ID wallets separate). Walk-in = cash with blank ID.
- Cash shift must be open to sell; cash received ≥ total; change returned.
- Wallet: balance derives from entries; frozen wallet blocks spend; daily limit exact; blocked items apply.
- Deposits are **liabilities**, not revenue. Sales snapshot price/cost.
- Stock: no oversell (duplicate cart rows counted), waste cannot go negative, physical counts.
- Refund: collector cannot approve own; approval reverses wallet once and optionally restocks.
- Shift reconciliation separates float, deposits and sales.

## 10. Guardian portal — `guardian-store.ts`, `portal-data.ts`
- Login: office-set password (hashed in browser) + SMS code (6-digit, 10 min); 5 fails → 5-minute lock.
- Without an SMS provider, codes go to an in-browser outbox only — **not real verification**.
- Fees from `portalFeeItems()`; calendar via `forGuardian()` (class names, lists and ranges in the audience text limit an entry to those classes); canteen history; delete-account requests.

## 11. Workflow engine — `workflow-store.ts`
- Roles/assignments, JD task templates; tasks carry separate task/ack/approval status.
- Never auto-approve; evidence before submit; `is_overdue` flag; restricted incidents.
- A safety concern about the safeguarding lead goes to the Chairman, not to the lead.
- Attendance/diary saves auto-complete My Day tasks but still require review.
- Append-only audit (in browser storage — tamperable).


> Verified 10 Nov 2026: 13 tables (schema.ts), 111/111 tests (bunx vitest run); 27 Dec 2026: 347/347. Not production-grade: only staff auth is server-side. Concurrency, browser-storage migration, disaster recovery and unverified claims: see `docs/MIGRATION_SAFETY.md`. Rule precedence: AGENTS.md and src/lib/AGENTS.md win over this file if they ever differ.
