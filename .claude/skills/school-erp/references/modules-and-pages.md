# Modules and page registry

Generated from `src/lib/modules.ts` by `scripts/sync.py`. Do not edit by hand.

| id | Label | Permission | Entries | Summary |
|---|---|---|---|---|
| front-office | Front Office | module.front-office | 9 | Visitors, complaints, post, contacts and school events. |
| students | Admissions & Students | module.students | 17 | Admission process, student records, exits, alumni and certificates. |
| academics | Academics | module.academics | 39 | Classes, routines, daily teaching, Hifz & Arabic, clubs and library. |
| exams | Exams & Results | module.exams | 13 | Progress reports, term results, promotion and exam papers. |
| fees | Fees | module.fees | 19 | Fee setup, monthly forwarding, collection, receipts, dues and discounts. |
| finance | Finance & Accounts | module.finance | 22 | Income, expenses, accounts, budget and Karz-e-Hassana. |
| operations | Store & Operations | module.operations | 24 | Store & inventory, procurement and transport routes. |
| hr | HR & Payroll | module.hr | 54 | Staff records, attendance, leave, letters, payroll, evaluation, hiring and tasks. |
| canteen | Canteen & Cafeteria | module.canteen | 7 | Counter sales, ID wallets, food stock, cash shifts and reports. |
| settings | Settings | module.settings | 9 | School profile, branches & buildings, sessions, grading, roles and users. |

Total entries: 213 in 10 sections. Section landing route: /staff/m/<id>.

## Front Office

**Front Office**: Employee Contact `/staff/front/contacts` · Complain Box `/staff/front/complaints` · Postal Dispatch `/staff/front/postal-dispatch` · Postal Receive `/staff/front/postal-receive` · Visitors Book `/staff/front/visitors` · Event News `/staff/front/event-news`

**Admission Leads**: Lead Tracker `/staff/front/leads`

**Events Record**: Events List `/staff/front/events` · Create Events `/staff/front/create-event`


## Admissions & Students

**Admission Process**: Sold Form `/staff/students/sold-form` · Admission Form `/staff/students/admission-form` · Applicant List `/staff/students/applicants` · Admission Test `/staff/students/admission-test` · Eligible Student `/staff/students/eligible`

**Student Information**: Student Details `/staff/students/list` · Student Admission `/staff/students/admit` · Admission Pending `/staff/students/pending` · Student House `/staff/students/houses` · Sibling List `/staff/students/siblings` · Student Exit `/staff/students/exit` · Alumni Student `/staff/students/alumni` · Incident Report `/staff/students/incidents`

**Certifications**: ID Card Generate `/staff/students/id-cards` · TC Application `/staff/students/tc` · Program Certificate `/staff/students/program-certificate` · Certificate Customize `/staff/students/certificate-settings`


## Academics

**Calendar**: Academic Calendar `/staff/academics/calendar`

**Class & Subject**: Class Teacher & Co-Ordinator `/staff/academics/class-staff` · Class & Section `/staff/academics/class-sections` · Class & Subject `/staff/academics/subjects`

**Department Hub**: Weekly Meeting `/staff/academics/meetings` · Lesson Plan `/staff/academics/lesson-plans` · Class Routine `/staff/academics/class-routine` · Teacher Routine `/staff/academics/teacher-routine`

**Academic**: Student Attendance `/staff/academics/attendance` · Student Attendance Device `/staff/academics/attendance-device` · Home Work `/staff/academics/homework` · Class Work `/staff/academics/classwork` · Class Test `/staff/academics/class-test` · Term Project `/staff/academics/term-project` · Group Project `/staff/academics/group-project` · Special & Extra Class `/staff/academics/extra-class` · Extra Class List `/staff/academics/extra-class-list` · Diary `/staff/academics/diary` · Weekly Lesson Schedule `/staff/academics/weekly-schedule` · Substitute Teacher `/staff/academics/substitute`

**Hifz SPR**: Halaqa Assign `/staff/academics/hifz-halaqa-assign` · Halaqa Students `/staff/academics/hifz-halaqa-students` · Hifz Term Target `/staff/academics/hifz-term-target` · Hifz Month Target `/staff/academics/hifz-month-target` · Hifz Daily Progress `/staff/academics/hifz-daily-progress` · Hifz Progress Report `/staff/academics/hifz-progress-report`

**Arabic SPR**: Halaqa Assign `/staff/academics/arabic-halaqa-assign` · Halaqa Students `/staff/academics/arabic-halaqa-students` · Arabic Term Target `/staff/academics/arabic-term-target` · Arabic Month Target `/staff/academics/arabic-month-target` · Arabic Daily Progress `/staff/academics/arabic-daily-progress` · Arabic Progress Report `/staff/academics/arabic-progress-report`

**ECA & Club**: ECA Enrollment `/staff/academics/eca-enrollment` · ECA Members `/staff/academics/eca-members`

**Library**: Library Sell `/staff/academics/library-sell` · Receive From Store `/staff/academics/library-receive` · Library Items `/staff/academics/library-items` · Item Issue `/staff/academics/library-issue` · Item Return `/staff/academics/library-return`


## Exams & Results

**Student Progress Report**: Report Parameter `/staff/exams/report-parameter` · Monthly Report `/staff/exams/monthly-report` · Performance Summary `/staff/exams/performance-summary` · Student Class Performance `/staff/exams/class-performance` · Make Term Result `/staff/exams/make-result` · Term Report `/staff/exams/term-report` · Student Promotion `/staff/exams/promotion` · Promoted Student List `/staff/exams/promoted-list`

**Examination**: Admit Card Generate `/staff/exams/admit-card` · Exam Eligibility `/staff/exams/eligibility` · Temporary Pass `/staff/exams/temporary-pass` · Exam Schedule `/staff/exams/schedule` · Admission Admit Card `/staff/exams/admission-admit-card`


## Fees

**Fees Collection**: Fees Type `/staff/fees/types` · Fees Info `/staff/fees/info` · Extra Facilities Info `/staff/fees/facilities` · Fees Forward `/staff/fees/forward` · Dues Fees Forward `/staff/fees/dues-forward` · Forwarded Fees `/staff/fees/forwarded` · Extra Fees Forward `/staff/fees/extra-forward` · Extra Fee List `/staff/fees/extra-list` · Collect Fees `/staff/fees/collect` · Fees Approval `/staff/fees/approval` · Collected Fees `/staff/fees/collected` · Quick Collection `/staff/fees/quick` · Payment Receipt `/staff/fees/receipt` · Fees Due Report `/staff/fees/due-report` · Fees & SMS Settings `/staff/fees/settings`

**Fees Discount**: Discount Recommendations `/staff/fees/discount-recommendations` · Discount Type `/staff/fees/discount-types` · Discount Assign `/staff/fees/discount-assign` · Financial Aid `/staff/fees/financial-aid`


## Finance & Accounts

**Income**: Student Income `/staff/finance/student-income` · General Income `/staff/finance/general-income` · Income Head `/staff/finance/income-heads` · Approve Income `/staff/finance/approve-income`

**Expenses**: Add Expense `/staff/finance/add-expense` · Expense Head `/staff/finance/expense-heads` · Approve Expense `/staff/finance/approve-expense`

**Closing & Reports**: Cash & Bank Reconciliation `/staff/finance/reconciliation` · Month-end Closing `/staff/finance/month-end` · Accounts Reports `/staff/finance/reports`

**Accounts**: Petty Cash Settlement `/staff/finance/petty-cash` · Purchase Bill `/staff/finance/purchase-bills` · Amount Transfer `/staff/finance/transfer` · Transaction Accounts `/staff/finance/accounts` · Transaction Reports `/staff/finance/transactions` · Transaction Summary Report `/staff/finance/summary` · Daily Transaction Report `/staff/finance/daily`

**Budget**: Budget List `/staff/finance/budgets` · Make Budget `/staff/finance/make-budget`

**Karz e Hassana**: Karz Request `/staff/finance/karz-request` · Karz Approval `/staff/finance/karz-approval` · Karz Management `/staff/finance/karz-management`


## Store & Operations

**Store & Inventory**: Customer `/staff/ops/customers` · Product Info `/staff/ops/products` · Product Sale `/staff/ops/sale` · Product Sale List `/staff/ops/sales` · Invoice `/staff/ops/invoices` · Vendor `/staff/ops/vendors` · Product Purchase `/staff/ops/purchase` · Purchase History `/staff/ops/purchases` · Billing `/staff/ops/billing` · Store Products `/staff/ops/stock`

**Procurement**: Make Requisition `/staff/ops/requisition` · Requisition List `/staff/ops/requisitions` · Suppliers `/staff/ops/suppliers` · CS Generation `/staff/ops/cs-generate` · CS List `/staff/ops/cs-list` · Generate Order `/staff/ops/order` · Order List `/staff/ops/orders` · Make FR `/staff/ops/fr` · FR List `/staff/ops/fr-list` · Make SP `/staff/ops/sp` · SP List `/staff/ops/sp-list` · Audit Trail `/staff/ops/audit`

**Transport**: Make Route `/staff/ops/make-route` · Assign Route `/staff/ops/assign-route`


## HR & Payroll

**HRIS**: Title `/staff/hr/titles` · Designation `/staff/hr/designations` · Employee ID Card `/staff/hr/id-cards` · Department `/staff/hr/departments` · Attendance `/staff/hr/attendance` · Daily Attendance `/staff/hr/daily-attendance` · Attendance Report `/staff/hr/attendance-report` · Late Warning `/staff/hr/late-warning` · Employee Info `/staff/team` · Employee Add `/staff/team` · Resign Request `/staff/hr/resign-request` · Resign Management `/staff/hr/resign-management` · Resign Clearance `/staff/hr/resign-clearance` · Resign C&B `/staff/hr/resign-cb`

**Leave**: Leave Request `/staff/leave` · Leave Management `/staff/leave-requests`

**HRIS Letter**: Letters `/staff/hr/letters` · NOC Letter `/staff/hr/noc` · Experience Certificate `/staff/hr/experience` · Exit Interview `/staff/hr/exit-interview`

**Payroll**: Bank Account Management `/staff/hr/bank-accounts` · AIT Management `/staff/hr/ait` · Allowance Management `/staff/hr/allowances` · Overtime Management `/staff/hr/overtime` · AIT Report `/staff/hr/ait-report` · Salary Management `/staff/hr/salary-management` · Salary Report by HR `/staff/hr/salary-report` · Salary Generate `/staff/hr/salary-generate` · Overtime Payroll `/staff/hr/overtime-payroll` · Adjustment & Overtime `/staff/hr/adjustments` · Salary Comparison `/staff/hr/salary-comparison` · Bank Salary `/staff/hr/bank-salary` · Payslip `/staff/hr/payslip`

**Evaluation**: Teacher by A/HoD `/staff/hr/eval-teacher-hod` · Teacher by AC/Co-Ordinator `/staff/hr/eval-teacher-coord` · A/HoD by Teacher `/staff/hr/eval-hod-teacher` · AC/Co-Ordinator by Teacher `/staff/hr/eval-coord-teacher` · Teacher by Student `/staff/hr/eval-teacher-student` · Admin by HR `/staff/hr/eval-admin-hr`

**Recruitment**: Recruitment Request `/staff/hr/recruit-requests` · Recruitment Applicant List `/staff/hr/recruit-applicants` · Applicant Evaluation `/staff/hr/recruit-evaluation` · CV Bank `/staff/hr/cv-bank`

**Workflow & JD Tasks**: My Day `/staff/workflow/my-day` · Review Queue `/staff/workflow/review` · Requests `/staff/workflow/requests` · Principal Dashboard `/staff/workflow/principal` · Posts & JD Tasks `/staff/workflow/roles` · Safeguarding (DSL) `/staff/workflow/safeguarding` · Audit Log `/staff/workflow/audit`

**Daily Task**: Add Task `/staff/hr/task-add` · Task View `/staff/hr/task-view` · Task Management `/staff/hr/task-management` · Daily Checklist `/staff/checklist`


## Canteen & Cafeteria

**Counter**: Point of Sale `/staff/canteen/pos` · Sales & Refunds `/staff/canteen/sales` · Cash Shifts `/staff/canteen/shifts`

**Management**: Menu Items `/staff/canteen/items` · Stock Movements `/staff/canteen/stock` · ID Wallets `/staff/canteen/wallets` · Canteen Reports `/staff/canteen/reports`


## Settings

**Settings**: School `/staff/settings/school` · Grading Settings `/staff/exams/grading` · Role `/staff/roles` · Session Settings `/staff/settings/session` · Branches & Buildings `/staff/branches` · User Settings `/staff/settings/users` · Guardian App Logins `/staff/settings/guardian-logins` · User Id Prefix `/staff/settings/id-prefix` · Employee Attendance Period `/staff/settings/attendance-period`

## Outside the sections

Staff navigation is in `src/routes/staff.tsx`, guardian navigation in `src/routes/portal.tsx`. See `roles-ids-and-views.md`.
