# Business rules

Rules live in `src/lib/*-store.ts`. Reuse those functions (also on the server). Never restate maths in UI. Several values are school policy still awaiting sign-off; do not change them on your own.

## Roles and permissions (`hr-store.ts`)
Roles: `super_admin` (Super Admin / MD / Chairman; several allowed), `hr_admin`, `teacher`, `head_accountant` (Senior Head Accountant), `accountant`, `staff`.
Default permissions:
- super_admin: all.
- hr_admin: students.view, staff.view, staff.manage, leave.approve, module.hr, module.front-office.
- teacher: class.manage, marks.enter, lesson.plan, students.view, module.academics, module.exams.
- head_accountant: students.view, fees.collect, finance.entry, finance.approve, finance.close, finance.reports, finance.delete, fees.discount, module.fees, module.finance, module.operations, module.hr.
- accountant: students.view, fees.collect, finance.entry, module.fees, module.finance.
- staff: none.
Other keys: roles.manage, canteen.sell/stock/wallet/refund/reports, module.canteen/front-office/students/academics/exams/fees/finance/operations/hr/settings. Super Admin edits role permissions.

Hard limits: accountant can **never** approve or delete or close a month, even if the permission is switched on. Non-super-admin approval limit default **৳25,000** (`financeLimit`, set by Chairman); above it → Chairman. Managing Director cannot be disabled or demoted.

Leave types: Annual, Special, Short, Early (per-employee quota; default new staff 14/5/6/6). Used days are counted per calendar year (the year the leave starts in); approval is refused when too few days are left.

## Admissions and students
Lead (manual / Facebook / CSV, BD phone normalised, deduped, formulas stripped) → call/message timeline → applicant (sold form → admission form → test) → Eligible → Admitted with Student ID. Statuses Active/Alumni. Promotion blocks duplicates. TC and exit keep history. Classes: PG, Nursery, KG, Grade 1–10; sections A/B/C. PG–KG = "Early Years", rest "Primary School". Subjects and routine Sunday–Thursday.

## Fees (`fee-store.ts`)
- Setup → forward (same student + fee type + month is skipped and named on screen, whatever description or kind) → invoices.
- `balanceOf`: net = amount − approved discounts (only bills made on or after the approval day); due = net − **approved** paid; collectible = net − paid − pending.
- Pay modes: Cash, Bank, bKash, Nagad, Other.
- Collection: collector must be a real Employee ID with `fees.collect`; no negative/duplicate lines; cannot exceed collectible; closed periods blocked; status Pending.
- Decision: approver ≠ collector; limit rules apply; decided payment is immutable.
- Invoice with any collected money cannot be deleted.
- Discounts: recommendation needs `fees.discount` and a reason; only Chairman decides; not own recommendation; approved discounts cannot be removed. Workflow policy threshold **20%** (above → Chairman, within → Principal).
- Facility prices need approval; changing the amount of an approved facility sends it back to approval.
- Grace days default **5** (admin setting). `feeSummary()` locks the portal when any due is older than due date + grace.
- SMS providers selectable; API key only as server env `SMS_API_KEY`.

## Finance (`finance-store.ts`)
- Accounts Cash / Bank / Other. Cash book = `ledger()` = approved fee payments + approved finance entries only.
- Maker ≠ checker on income/expense; no overdraw; Karz-e-Hassana approval order HR → Manager → Super Admin.
- Reconciliation keeps differences; month close requires all accounts, saves balances, locks back-dated entries.
- Purchase-bill checker (`bill-check.ts`): offline keyword rules, advisory only, no AI or network.

## Exams (`exam-store.ts`)
- Default weights exam 60, CT 20, CW 10, HW 10 (must total 100). Parts without marks are left out and the rest re-weighted.
- Default grades: A+ ≥80 (5), A ≥70 (4), A- ≥60 (3.5), B ≥50 (3), C ≥40 (2), D ≥33 (1), F (0). Class-specific scales override.
- Subject incomplete without exam mark; any completed F → failed, GPA 0, grade F.
- Sitting an exam needs approved eligibility or a valid temporary pass.

## HR and payroll (`payroll-store.ts`, `talent-store.ts`)
- `payslipOf`: per day = gross ÷ 30; unauthorised absence deducts a day; every **3** lates = 1 day; half day (worked < half shift) = half; days before joining and after the last working day unpaid, and not on the sheet of a month outside that period (`salarySheet`); leave counts only its days in that month; a month that has not started cannot be submitted; basic 60% of gross; overtime rate ৳150/hour.
- Salary sheet: HR or the Senior Head Accountant prepares and sends it (`submitRun`); only the Managing Director (role `super_admin`) approves it (`approveRun`) or returns it with a written reason (`returnRun`), never the person who sent it. While it waits, no amount of that month can change. Only an approved sheet is final and may be paid; "submitted" in the rules below means sent and approved.
- Salary change (first salary, raise, cut): decided once, by another person with HR access, never by the maker or the employee. It counts from its start month (`grossOf`). Months already submitted get the difference once, as arrears with the next submitted salary (`arrearsOf`). A cut only starts after the last submitted month. The gross is never typed in directly.
- Final settlement (`finalPayOf`): the last salary is paid by the salary sheet only. The settlement suggests arrears no sheet will pay and takes back money paid for days after leaving. An absence after the last working day that the sheet already deducted is paid back. After it no salary change is accepted. A new joining date after the last working day needs a later month, the last month submitted, the settlement saved, and no submitted sheet of that month with the old job on it (`joiningDateProblem`).
- `aitOf`: exempt 33%, thresholds ৳350,000 (male) / ৳400,000 (female), rate 5%, monthly.
- Evaluation: Excellent 4 / Good 3 / Fair 2 / Poor 1 → %; bands ≥85 Excellent, ≥70 Good, ≥50 Fair; no self-evaluation; one per person per month. `applicantScore` out of 5 per criterion.

## Store and operations (`ops-store.ts`)
Requisition → CS → PO → FR → SP in order; payment limits by role; stock changes only through `saveDeal()`; never negative; money enters Finance as pending; audit trail; routes with riders cannot be deleted.

## Canteen (`canteen-store.ts`)
Cash or ID wallet (student and employee wallets separate); walk-in = cash; open cash shift required; cash received ≥ total; no oversell (duplicate cart rows counted); waste cannot go negative; recharge references unique; freeze, daily limit (exact) and blocked items apply; deposits are liabilities; full refunds only, requester/cashier cannot approve, wallet reversed once, optional restock; shift expected = opening + cash sales + recharges − cash refunds; settlement goes to Finance as pending cash clearing.

## Workflow engine (`workflow-store.ts`)
Posts: Chairman, Principal, Section Head, Head of Hifz, Residential Supervisor, Admin Officer, Accounts Officer, Parent Service Lead, Class/Subject/Hifz Teacher, Quality Reviewer. Three separate statuses (task, acknowledgement, approval). A safety concern about the safeguarding lead goes only to the Chairman; the accused person cannot see or update it. No auto-approve; required evidence before submit; blocked needs reason and who was told; return/reject need comment; changing an approved payload re-opens approval; leave > 3 days → Chairman; restricted incidents hidden from the accused; only DSL updates safeguarding cases; ending a post keeps history and hands over open tasks; attendance/diary auto-submit tasks but still need review; audit append-only.

## Guardian login (`guardian-store.ts`)
Office sets password (≥6, not one repeated digit). 5 wrong tries → 5-minute lock. SMS code 6 digits, 10 minutes, only when an SMS provider is connected. Delete-account request: one pending at a time; approval closes login only. Demo hashing happens in the browser — the server must replace it.

## Other
Settings: one active session; unique usernames; one login per employee; non-overlapping attendance periods; last school cannot be removed; password reset revokes sessions.
Front office: venue clash blocking; postal reference unique per direction; SMS is only queued, never sent from the browser.
Calendar kinds: Holiday, Exam, Event, Tour, Meeting (own entries + front-office events + weekly meetings). The audience text decides which guardians see an entry: "Playgroup", "Grade 1, 2 and 3", "Grades 1-5" and "Early Years" are understood; text that names no class and no families stays hidden from guardians.
