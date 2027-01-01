# IDs, logins and what each person sees

Checked against code and the running demo on 5 Dec 2026. Demo data; default permissions (Super Admin can change them in Roles & Access).

## Contents
1. IDs · 2. Login · 3. Role matrix · 4. Chairman / Super Admin · 5. HR / Admin · 6. Teacher · 7. Accountants · 8. General staff · 9. Guardian / student · 10. Gaps found

## 1. IDs
| ID | Format | How it is made |
|---|---|---|
| Student ID | `PREFIX-YEAR-NNN`, default `RIS-2026-001` | `nextStudentId(prefix)`: next number for that prefix and calendar year. Prefix editable on the admission page (A–Z/0–9, max 8). Duplicate IDs refused. Locked once admitted. CSV import assigns automatically. Existing IDs from the old ERP must be kept as issued. |
| Employee ID | `EMP-NNN` (`EMP-000` = Managing Director) | `hr.nextEmployeeId()`: highest number + 1 |
| Parent / guardian ID | **There is none.** | The guardian signs in with the **child's Student ID** + a password set by the office. A parent with two children has two logins. Do not add a separate parent account without the owner's decision. |

## 2. Login
- One screen `/` for everybody. Order: server staff account → demo employee (ID or settings username) → guardian.
- Guardian password: set at admission (optional) or in Settings → Guardian App Logins; ≥6 characters; 5 wrong tries = 5-minute lock; SMS code only when an SMS provider is connected; inactive student or closed account cannot sign in.
- Staff → `/staff`; guardian → `/portal`.

## 3. Role matrix (default)
| | Super Admin / Chairman | HR / Admin | Teacher | Sr. Head Accountant | Accountant | Staff |
|---|---|---|---|---|---|---|
| Home | Admin dashboard | Personal home | Personal home | Personal home | Personal home | Personal home |
| Self-service (Checklist, Attendance, Leave, KPI, Documents) | no | yes | yes | yes | yes | yes |
| My Class | no | no | yes | no | no | no |
| Front Office | yes | yes | no | no | no | no |
| Admissions & Students | yes | no | no | no | no | no |
| Academics | yes | no | yes | no | no | no |
| Exams & Results | yes | no | yes | no | no | no |
| Fees | yes | no | no | yes | yes | no |
| Finance & Accounts | yes | no | no | yes | yes | no |
| Store & Operations | yes | no | no | yes | no | no |
| HR & Payroll | yes | yes | no | yes | no | no |
| Canteen | yes | no | no | no | no | no |
| Settings | yes | no | no | no | no | no |
| Staff directory | yes | yes | no | no | no | no |
| Leave Requests | yes | yes | no | no | no | no |
| Roles & Access | yes | no | no | no | no | no |
| Student ID search in header + student record | yes | no | no | no | no | no |

Finer gates inside sections: `finance.close` (cash book, reconciliation, month close), `finance.reports`, `fees.discount`, `canteen.sell/stock/wallet/refund/reports`, `staff.manage`.

## 4. Chairman / Managing Director / Super Admin
Sidebar: **Overview** (Dashboard) · **Sections** (all 10) · **Administration** (Staff, Leave Requests, Roles & Access). Phone tabs: Dashboard, Front, Students, Academics, More.
Dashboard: teal hero (Collected today, period collection, Total dues, branch chips, Collect fee / New student / Add lead / Add expense) · period filter · stats (Students, Staff, Collected, Fees due, Leads, Pending leave) · today's attendance · this month's fees · academic calendar · today's schedule · class enrollment · trends, attention list, recent vouchers, events, workflow panels.
Only this role: decides fee discounts, unlimited finance approval, sets the approval limit, edits role permissions. Still cannot approve their own collection or recommendation.

## 5. HR / Admin (demo `EMP-002`)
Sidebar: My work (Dashboard, Checklist, Attendance, Leave, KPI, Documents) · Sections (Front Office, HR & Payroll) · Administration (Staff, Leave Requests).
Home: greeting hero with today's checklist progress · Checklist today, 10-day average, KPI score, Responsibilities · Job description · Position (designation, department, reports to, joined) · KPI this month.

## 6. Teacher (demo `EMP-001`, class teacher Grade 4-A)
Sidebar: My work (Dashboard, Checklist, Attendance, Leave, **My Class**, KPI, Documents) · Sections (Academics, Exams & Results).
Home: same personal-home layout as above with the teacher's own data.
- My Class: tabs Attendance (roll list, P / L / A per student, counts, mark all) and Homework (subject + details, "posted for guardians").
- Checklist: daily tasks with note/file. Attendance: own in/out. Leave: balances and apply. KPI: score breakdown and last 10 days. Documents: template links.
- Academics: routine, lessons, diary, class work/tests, Hifz and related pages. Exams: marks, results, eligibility pages.
- Not visible: fees, money, other staff's records, settings.

## 7. Accountants
- Accountant (demo `EMP-014`): My work · Sections (Fees, Finance & Accounts). Collects fees and makes entries; **never** approves, deletes or closes a month.
- Senior Head Accountant: adds Store & Operations and HR & Payroll sections; may prepare the salary sheet but not approve it (only the Managing Director does); may approve within the limit (default ৳25,000), close months, view reports, recommend discounts.

## 8. General staff
Only the personal home and self-service. Anything else shows the "No access" card.

## 9. Guardian / student portal (demo `RIS-2026-001`)
Sidebar: Main (Home, Academics, Fees, Calendar) · School (Canteen, ECA & Club, Events & News, About ROOH) · Student (Profile, Results) · Help (Privacy, Terms, Delete account). Phone tabs: Home, Academics, Fees, Calendar, More.

| Page | Shows | Guardian can |
|---|---|---|
| Home | fee reminder, student card (name, class, section, Student ID, due), 11 tiles, daily lesson, events, exam schedule | navigate |
| Profile | basic info, parents, contacts, address | read |
| Attendance | present / absent / late and day list | read |
| eDiary, Class Work, Homework, Class Test, Routine, Daily Lessons | what teachers posted for the class or child | read |
| Results, Exam schedule | published results, subjects, schedule | read |
| Hifz & Arabic, ECA & Clubs | own halaqa progress and clubs | read |
| Fees | total due, paid, overdue, how to pay, history with receipt numbers | read (no online payment) |
| Calendar, Events & News | guardian-visible items only | read |
| Canteen | wallet balance and purchase history | read |
| Delete account | request to close the app login | send one request |

Overdue beyond grace days locks everything except Fees. A guardian sees **only** that one student. Never show staff meetings, other students, or staff data.

## 10. Gaps found (verify before relying; fix only with approval)
- Teachers with `students.view` can open records of their own class only (`studentRecordAccess` in `student-store.ts`); Fees and Canteen tabs are hidden for them. HR and accountant roles hold `students.view` but still get no record (open question O1 in `docs/KNOWN_ISSUES.md`).
- `staff.class.tsx` uses a separate demo roster `CLASS_ROSTER` with IDs like `RIS-4A-01`, which do not match real Student IDs, and saves to the HR store. No portal or student page reads it, so attendance and homework entered in My Class never reach guardians. This breaks the "Student ID is the master key" rule. The Academics section pages use real student records.
- All of the above gating is browser-side only.

## Canteen Cashier (`canteen_cashier`)
Counter work only: own cash shift, POS sales, wallet top-ups (never their own wallet), refund requests, handing their own shift to Accounts as a Pending entry. No approvals, finance, stock or menu changes, wallet controls, reports or role changes. The server takes permissions from this role, not from the browser Roles page.
