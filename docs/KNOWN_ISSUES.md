# Known Issues — verified 10 Nov 2026

Severity: **C** critical before real data · **H** high · **M** medium · **L** low.

## Security
| # | Sev | Issue | Evidence |
|---|---|---|---|
| S1 | C | All permissions are browser-only; any user can edit localStorage to change role/data | `hr-store.ts permsOf`, `RequirePerm.tsx`, `session.ts` |
| S2 | C | Demo staff login fallback still active, with a weak seeded password in source | `src/routes/index.tsx` (fallback after `serverStaffLogin`), `src/lib/staff-data.ts` (~line 76) |
| S3 | C | Partly fixed (F8): server logins are verified, demo logins still are not. Closes when the demo login is removed | `src/routes/staff.tsx` |
| S4 | C | Fees, ledger, vouchers, receipts, audit log live in browser storage → tamperable, lost on cache clear | all `*-store.ts` |
| S5 | H | Guardian password hashing and OTP generated in the browser; no real SMS | `guardian-store.ts` |
| S6 | H | Browser rate-limits reset on refresh (guardian) | `guardian-store.ts` |
| S7 | M | `auth_sessions` / `login_attempts` never cleaned; login rate limit per identifier only (no IP throttle) | `auth.server.ts` |
| S8 | M | Cookie `Secure` depends on `x-forwarded-proto` from Caddy | `auth.functions.ts` |
| S9 | M | Login errors mapped to `no-account` → silently fall back to demo login if DB fails **Fixed on `int/erp-server-core` (not merged to `main`, not deployed).** | `auth.functions.ts` |
| S10 | L | Dependency advisories reported in earlier scan; re-run audit | `package.json` |

## Database
| # | Sev | Issue |
|---|---|---|
| D1 | H | No CHECK `decided_by <> collected_by` on `fee_payments` despite schema comment claiming it |
| D2 | H | `finance_ledger`/`audit_log` append-only not enforced at DB level; `reverses_id` has no FK |
| D3 | M | `exam_marks` unique index ineffective when `session_id` is NULL |
| D4 | M | `updated_at` never auto-updated |
| D5 | M | One-active-session rule not constrained |
| D6 | H | Schema covers ~13 entities; most module data has no table yet |
| D7 | H | Restore from backup never tested; no offsite copy |

## Fixed on feature/teacher-record-access (5 Dec 2026)
| # | Was | Now |
|---|---|---|
| F1 | Teachers could not open any student record; `students.view` was granted but never checked | A teacher with `students.view` opens records of their own class only (`studentRecordAccess` in `student-store.ts`). Fees and Canteen tabs are hidden for this access. Money amounts shown as "—". |
| F2 | Admin dashboard links pointed to `/staff/admissions/*`, which do not exist | Now `/staff/students/applicants` and `/staff/students/admit`. |

## Fixed on chore/dev-setup (25 Dec 2026)
| # | Was | Now |
|---|---|---|
| F3 | Windows checkouts got CRLF files, giving about 19,000 lint errors | `.gitattributes` keeps LF when this branch is cloned directly. A clone of `main` that is switched later keeps CRLF until the branch is merged |
| F4 | The skill's Stop hook called `python3` only and never ran on a Windows PC without it | Falls back to `python` |
| F5 | `AdminDashboard.tsx` used `emerald-500` in two places | Uses the `success` token |
| F6 | `CLAUDE.md` and `SKILL.md` gave an old test baseline and a typecheck command that is not installed | 15 files / 117 tests, `bunx tsc --noEmit` |
| F7 | `.gitignore` did not cover `.env`; `README.md` was Lovable boilerplate; a new PC or account had no guide | `.env` ignored, `README.md` rewritten, `docs/NEW_PC_SETUP.md` added |
| F8 | Staff layout never asked the server whether a login was still valid | Server logins are checked on opening and on window focus. A password reset, a turned-off login or a changed role now takes effect in the browser |
| F9 | Staff found only in the server database could not get in: the browser did not know them | They are added to the browser's staff list at login with the server's name and role; an unknown role is treated as Staff |
| F10 | A staff cookie stayed when someone else used the demo or guardian login in the same browser | The old server session is ended first, and a guardian login also ends the staff login |
| F11 | Signing out or changing user in one tab left the old person's staff panel open in other tabs | Every staff tab follows the login stored in the browser; an old tab can no longer end a newer login |
| F12 | `staff-login.ts` reset the role to Staff when it was not typed, and `emp-050` made a second person beside `EMP-050` | A password reset keeps name and role; IDs and usernames are matched without regard to capitals |
| F13 | A new staff member with no checklist or work history saw "NaN%" on the home page | Empty lists show 0% or a dash |
| F14 | 17 stores each had their own copy of the save code; a full browser storage lost data without a word | One `browser-store.ts` for all, with a message when saving fails and live updates between tabs |
| F15 | Dates came from UTC, so before 6 a.m. in Dhaka a record got yesterday's date | `dates.ts` uses Dhaka time everywhere |
| F16 | Record numbers came from the list length and could repeat | `record-ids.ts` |
| F17 | Leave, exit, transfer certificate, lesson plan, pass, evaluation and resignation could be decided twice, or by the person who asked | Refused in the store, with tests |
| F18 | Leave left was not counted per year, so an employee could get more than the yearly days | Counted per year and refused when used up |
| F19 | A safety report about the safeguarding lead went to that same person | Goes to the Chairman, and the lead is not told |
| F20 | Changing the amount of an approved facility kept the approval | A new amount waits for approval again |
| F21 | Bills and purchases could be added to a month that was already closed | Refused |
| F22 | The guardian calendar matched class names loosely and showed other classes' events | Exact match, meetings never shown |
| F23 | Wrong passwords sent at the same moment could pass the limit of 5 | Counted under a database lock. Not yet tried on a real PostgreSQL |
| F24 | The server sent no security headers; database errors could show connection details | `security-headers.ts` and `safeDbMessage` |
| F25 | Payroll number boxes dropped the decimal point: 1500.50 became 150050 and 7.5% became 75% (was A8) | `amount.ts` and `AmountInput` keep up to two decimals. `amount.test.ts` |
| F26 | HR could approve the salary increment they had made, or their own, and more than once | Another person with HR access must decide. The store checks it and saves who made and who decided it. An increment made before this change has no maker, so only the employee is stopped there |
| F27 | Between midnight and 6 a.m. the canteen daily limit did not count that day's purchases, and lists showed the day before. The limit fault came with the date change of F15 on this branch and never reached the live site | Saved times are read as Dhaka dates with `dateOf` in `dates.ts`, with a test |
| F28 | Salary increment (was A6): the start month was ignored, and the gross salary could be typed in without any approval | Decided by the owner on 27 Dec 2026. A change counts from its start month (`grossOf`). For months already submitted the difference is paid once, as arrears with the next salary (`arrearsOf`), with its income tax. The gross can only change in Salary Management, and a second person approves it, also for the first salary and for a cut |
| F29 | The settlement page suggested a newly calculated salary for a month that was already submitted, and the bank list of a submitted month followed today's payment type | Both read the submitted sheet |
| F30 | Salary period (was A7 and A23): full salary for months before joining and after leaving, leave over two months counted wholly in one of them, and a month that has not started could be submitted | Decided by the owner on 27 Dec 2026. Nobody is on the salary sheet before the joining month or after the last working day of an approved resignation (`salarySheet`), and the last month is paid up to that day (`exitDeduction`): last day 10 March, ৳30,000 a month → ৳10,000. Attendance and leave count only the employed days of that month. `submitRun` refuses a month that has not started. The last salary is paid by the salary sheet only; the settlement suggests what the sheets leave over: arrears no sheet will pay, and money already paid for days after leaving (`finalPayOf`). The sheet keeps the attendance, leave and late rule it was made with (`record`), so a last day approved later counts the same days. A new joining date after the last working day is refused until the last month is submitted and the settlement is saved (`joiningDateProblem`) |
| F31 | One person alone could enter and submit the month's salary (was A22), and the payroll writes did not check permission in the store | Decided by the owner on 27 Dec 2026: HR prepares, only the Managing Director approves. `submitRun` sends the sheet, `approveRun` makes it final, `returnRun` sends it back with a written reason so HR can correct it and send it again. Nobody decides a sheet they sent. The amounts are frozen while the sheet waits, and a sheet that no longer matches the rules, salaries, leaves or staff list must be returned. `saveAit`, `setManual`, `setOvertime`, `setFestival`, `setAdjustment` and `settle` check permission. Months submitted before this rule stay final. This is still a browser check: the server must repeat it (B4–B8) |
| F32 | The same fee could be billed twice to a student in one month when the description was different (was A9) | Decided by the owner on 27 Dec 2026. `fees.forward` skips a student who already has the same fee type for the month, whatever the description or kind (`dupKey`), and the forward form lists the students it skipped. The check is in the browser store; the server must repeat it (B4–B8) |
| F33 | A new discount also changed old, paid invoices (was A10) | Decided by the owner on 27 Dec 2026. An approved discount applies only to bills made on or after the day the Chairman approved it (`decidedOn`, `discountOn`). Older bills keep their amount, paid or not; a correction is a separate adjustment entry, not built yet. Same-day bills count as new, because bill dates are days only. The check is in the browser store; the server must repeat it (B4–B8) |

## Found by the PostgreSQL smoke test, fixed on `fix/pg-smoke-bugs` (1 Jan 2027, not merged to `main`, not deployed)
| # | Was | Now |
|---|---|---|
| F34 | Ten finance writes at the same moment (fee collection or approval, entry, transfer, petty cash, bill, Karz, opening balance, fee removal) stopped the whole server until restart. Also on `main` | Reads inside a transaction use that transaction. `db-tx-guard.server.test.ts` |
| F35 | Staff logins rows showed no name or ID. Also on `main` | The name has its own space; on phones and small screens the controls sit under it |
| F36 | A login turned off and on again stayed "turned off" in a browser that had seen it off. Also on `main` | The server's answer wins. The browser-only user list (Settings) no longer blocks or ends a server login; switch a server login off from Staff logins |
| F37 | Settings → Users offered Disable, Remove, Create and password reset that changed only this browser, and reported success | The address now opens Staff → Staff logins, the one place that changes server logins. A username cannot be edited and a password cannot be typed there |
| F38 | A failed database migration was hidden and the deploy went on (was A2) | Approved by the owner on 1 Jan 2027. `deploy.sh` stops before the build and restart. `deploy-script.server.test.ts` |
| F39 | The server approval limit had no screen, so canteen refunds failed on a server without a saved limit; saving ৳25,000 as the first figure wrote nothing | Roles & Access saves it on the server (Super Admin). The first save is always written |

## Waiting for the owner's decision (found 25 Dec 2026)
The code was left as it is, because `CLAUDE.md` asks for approval for these rules and files.

**Deploy files**
| # | Sev | Issue |
|---|---|---|
| A1 | H | `deploy.sh`: when the build fails, the old version is not put back |
| A3 | H | The deploy workflow does not run tests, typecheck or lint first |
| A4 | M | The retired sync workflow still has its 15-minute schedule in the file. It is switched off on GitHub only |
| A5 | L | Old asset files pile up on the server; the health check ignores `PORT` from `.env` |

**Money**
| # | Sev | Issue |
|---|---|---|
| A24 | M | Gross salaries typed in before F28 were never approved. They still count. Salary Generate lists these people, and an amount of 0 in Salary Management sends such a salary for approval as it is. To be cleared before real salaries are paid |
| A25 | L | Salary, small open points after F30: approved leave days are set against absences by their number, not by date. Someone who joins on day 31 gets ৳0 for that month, because a month's salary is for 30 days. Allowance, lunch, loan and tax are not reduced in a partial month. A settlement saved before F30 may already contain the last salary, so compare it with the salary sheet. Joining dates moved after a last working day before this check existed must also be looked at by hand: Resign C&B then suggests nothing and says so |
| A11 | H | Bills, transfers, petty cash and karz payments need no second person |
| A12 | M | A canteen shift with a cash difference can never be settled; a rejected settlement gets stuck; the daily limit depends on the order of entries |
| A13 | M | The due report leaves out students who left the school with dues |
| A14 | M | Fee targets in the manual form ignore the campus |

**Exams, HR and approvals**
| # | Sev | Issue |
|---|---|---|
| A15 | H | Exam marks have no session in their key, so next year's marks would replace this year's |
| A16 | M | The result treats a class without subjects, or an exam weight of zero, as a normal result |
| A17 | H | An HR admin can give themselves the head accountant role; a principal can decide their own warning. An HR admin can also add a second HR admin on the Staff page, sign in as that person and approve their own salary change **Role-grant part fixed on `int/erp-server-core`; nobody can decide a warning about themselves since `feat/erp-server-wave3` (neither merged nor deployed). The second-HR-admin part was not rechecked.** |
| A18 | M | When two people hold a role, only the first gets the tasks; some tasks are submitted automatically; a returned request cannot be corrected |
| A19 | M | Decide who approves exits, transfer certificates, lesson plans and exam passes, and whether class teachers may change photos |
| A20 | M | Student IDs typed in small letters are not recognised everywhere |
| A21 | M | After the demo login is removed, an unknown ID must get the same answer as a wrong password |

## Open (O1–O3 found 5 Dec 2026, O8 found 25 Dec 2026)
- O1 | M | `students.view` is also held by HR and accountant roles, but they still get no record. Decide whether they should. Today only Super Admin (`module.students`) and teachers (own class) can open a record.
- O2 | H | My Class (`staff.class.tsx`) uses `CLASS_ROSTER` with IDs like `RIS-4A-01`, saves to the HR store, and no portal or student page reads it. Attendance and homework entered there never reach guardians. Needs a fix that uses real Student IDs and the academic store.
- O3 | M | The record access check runs in the browser only (same as S1). The school server must check the same rule.
- O8 | L | A staff member with no KPIs yet is rated "Unsatisfactory" (`kpiRating(0)`). HR should decide what to show before the first KPI is set; scoring rules need approval.
- O9 | L | The number boxes for exam weights and grade marks also drop the decimal point (12.5 becomes 125). Decide whether decimals are wanted there; if so use `AmountInput`.

- Settings → Staff Logins opens the Staff page, whose back button reads "HR & Payroll". | L

## Check before merging `int/erp-server-core` work to `main` (found 1 Jan 2027)
- Canteen data kept in browsers (menu, stock, wallet balances, sales, shifts) is not shown by the server screens and has no import. A wallet balance entered again as a top-up counts as new cash in the drawer.
- Until a limit is saved, finance, fee and store approvals use the built-in ৳25,000, but canteen refunds are refused.
- `.github/workflows/sync-from-academy.yml` can push to `main` (every 15 minutes, upstream changes win). Whether it is switched off on GitHub must be checked there.

## Wave 2, `feat/erp-server-wave2` (2 Jan 2027; not merged, not deployed)
Some of the open points below were closed by Wave 3; those are marked.
Fixed on this branch:
- **Guardian sign-in crashed on PostgreSQL and showed the SQL error.** `main` has the same code, so the live site is expected to be affected (not tested on live). Commit `de91a89`.
- Simultaneous requests could open several Karz loans or petty advances for one person, overdraw Cash or Bank, and save a discount or salary sheet twice.
- A database error could reach the browser as raw text.
- A parent's new phone could not open the portal; results, attendance and fees came from the browser.
- Make Budget double-click made two budgets; petty cash, Karz, bill and budget pages opened empty on another computer; HR could not sign the Karz step.

Not done or not verified:
- Browser check: partly done on Wave 3 (load check of staff routes, guardian new-device login). Not a visual review; see `IMPLEMENTATION_STATUS.md`. | H
- Browser-held data is not imported: see the importer table below. | H
- No screen creates a library receipt. Items can now be added with Add Book (Wave 3). | L
- Late fine: the daily rate is now set by the Super Admin, but staff can still enter a different amount (owner decision). | M
- Replacing or removing an attachment overwrites the stored file (owner decision on the no-delete rule). | M
- Closing a month does not lock out a posting that arrives during the close (from code reading). | M
- A repeated class overwrites last year's marks (A15); publishing completeness is checked only in the browser. | M
- Edits in Front Office, SPR lists and similar are last-save-wins. | L
- Server logs for database errors include query values (names, phones, password hashes); the browser never gets them. | M
- The modules that were still browser-only are on the server since Wave 3; see below for what remains. | L

## Wave 3, `feat/erp-server-wave3` (2 Jan 2027; not merged, not deployed)
Not production-ready. What moved to the server and what was checked: `IMPLEMENTATION_STATUS.md`.

### Deployment checks
- Migration `0037` (Wave 2) replaces the unique keys that the live exam behaviour and class-performance saves use. Deploy when nobody is entering exam data. A rollback restores the old build but not the old keys, so fix forward.
- Migrations `0053` and `0054` add unique indexes with no pre-check. Run these read-only queries on production first; each must return no rows (`wf_tasks`, `resignations` and `salary_changes` must already exist there):
  - `select template_id, due_on from wf_tasks where template_id is not null group by 1,2 having count(*) > 1;`
  - `select employee_id from resignations where status = 'Pending' group by 1 having count(*) > 1;`
  - `select employee_id from salary_changes where status = 'Pending' group by 1 having count(*) > 1;`
- **Karz needs two different Super Admin accounts.** One person signs at most one step, and the Manager and Super Admin steps are both Super Admin only. With one account, loans stop at the Super Admin step.
- **The evaluation constraint bug is also on `main`.** The check on `hr_evaluations` from migration `0032` rejects four of the five evaluation kinds. Wave 3 relaxes it (`0058`). On `main` the HR screens still use the browser, so the server save is not reached from them.
- **The guardian sign-in crash fix (`de91a89`) is not on `main`.** The live site is expected to be affected (not tested on live).
- Run a backup and export the browser data below **before** anyone opens the new build.
- The migrations seed only default sections, subjects and periods, the official calendar entries, branch `BR-1`, building `BL-1`, the HR lists and the finance heads. Schools, sessions, prefixes, periods, the Chairman and Principal posts, store masters and stock must be entered. Stock starts at 0 and enters only through purchases.

### Browser data that needs an importer before merging to `main`
On `main` these keys can hold school data in each user's browser. Wave 3 does not import them (except as noted), and every computer may hold a different copy. An importer must not post money again for records that already have Finance entries, and must skip demo seed rows. Method: `MIGRATION_SAFETY.md` section 3.

| localStorage key | Data to import | State on Wave 3 |
|---|---|---|
| `rooh-academic-store-v1` | Attendance, routine, periods, sections, subjects, class staff, meetings, lesson plans, tasks, groups, extra classes, diary, weekly plans, substitutes | Not read |
| `rooh-exam-store-v1` | Weights, grades, marks, class performance, behaviour, publishing, promotions, eligibility, passes, schedules, monthly reports | Memory only; old data not read |
| `rooh-spr-store-v1` | Halaqas, targets, daily progress, ECA clubs and members, library items, receipts, sales, issues | Not read |
| `rooh-front-store-v1` | Complaints, post, visitors, notices, events | Not read |
| `rooh-calendar-store-v2` | Calendar entries | Not read |
| `rooh-lead-store-v1` | Admission leads and timelines | Not read |
| `rooh-talent-store-v1` | Evaluations, feedback (file names only), recruitment requests, applicants, interview sheets, daily tasks | Not read |
| `rooh-workflow-v1` | Posts, templates, tasks, requests, audit, notices | Not read |
| `rooh-ops-store-v1` | Customers, vendors, suppliers, products with stock and buying price, sales and purchases with payments, requisitions, CS, PO, FR, SP, audit, routes, riders | Not read |
| `rooh-payroll-store-v1` | Titles, designations, departments, pay profiles, AIT, overtime and late rules, attendance corrections, month inputs, salary changes, salary sheets, resignations, letters, exit interviews | Memory only; old data not read |
| `rooh-finance-store-v1` | Custom income and expense heads, reconciliations, and any entry or record that never reached the server (compare by number before importing) | Memory only; old data not read |
| `rooh-canteen-store-v1` | Menu, stock, wallet balances and entries, sales, refunds, shifts | Not shown. A wallet balance entered again as a top-up counts as new cash in the drawer |
| `rooh-settings-store-v1` | Schools, sessions, active session, ID prefixes, attendance periods, browser-only user list | Not imported |
| `rooh-hr-store-v2` | Added branches and buildings, leave, check-ins, class attendance, homework, role permission changes, staff added only in a browser | Branches, leave and check-ins are read from the server; class attendance, homework and role changes are still written here |
| `rooh-guardian-store-v1` | Which students had a guardian login, and delete requests | Server logins only. Do not import browser password hashes; set new passwords |
| `rooh-student-store-v1` | Students and applications missing on the server; houses, exits, TCs, incidents, sold forms, certificate wording | The old-records button on the student list sends students and applications (a former student stays Alumni). The other lists are replaced by the server's copy when loaded (as on `main`) |
| `rooh-fee-store-v1` | Any very old fee row that exists only in a browser | **Removed on the first sign-in or sign-out** by Wave 3. Export it first. Server fee records are not affected |
| `rooh-checklist-<empId>-<date>` | Daily checklist submissions | Still browser-only |

`rooh-admission-draft` (unfinished form) and the favourite, recent, remember-ID and alert-heard keys need no import. If a browser also holds a `<key>:unreadable` copy (data the app could not open), export it too.

### Decisions taken by agents, for the owner to confirm
None of these was approved in advance. Several touch permissions or rules that `CLAUDE.md` lists as needing approval.

| Area | Decision in the code |
|---|---|
| Fees | Amounts only for `fees.collect` or `finance.approve`; exam eligibility shows only Due or Clear; discount requests are restricted to the finance and approval side (including whoever holds Principal or Accounts Officer) |
| Karz | One person signs at most one step of a loan |
| Library | Late fine rate ৳0–1,000 a day, Super Admin sets it; Add Book adds stock with no second approver |
| Settings | Only `BR-1` and `BL-1` are seeded; remove means archive; the last school, last branch, active session and a branch with students cannot be removed |
| Leads | Delete archives; Admitted needs only a Student ID; numbers `LD-1001` onward |
| Talent | Recruitment requests decided by HR Admin or Super Admin, never the requester; Principal Approval by Super Admin only; nobody archives an evaluation or feedback about themselves |
| HR, payroll | Leave decisions need `leave.approve`; overtime limit 120 hours a month (server was 300); approving a salary change no longer overwrites the profile gross; whoever files a resignation cannot decide it |
| Finance | Adding or switching heads needs `finance.entry`; heads are switched off, never deleted |
| Store, procurement | Requisition, CS, FR and SP are decided by the Super Admin only; one order per chosen supplier; new running numbers from 10001; head accountants have no SP approval |
| Supplier money | The SP raiser cannot approve or reject the Pending money entry, and neither can the SP approver |
| Transport | `students.view` (so any teacher) can read any student's route; only active students and staff can ride |
| Workflow | Super Admin may assign and end only Chairman and Principal; nobody decides a warning about themselves; a warning about the Principal goes to the Chairman, and one the Chairman raises is refused without a second Chairman; ordinary staff see only what concerns them |
| Students | A normal save cannot change status to or from Alumni. The old-records upload keeps Alumni for a student the server does not hold yet |

### Policy conflicts and open owner decisions
| # | Sev | Question |
|---|---|---|
| W1 | M | A Principal can give themselves the Chairman post (acting) or the DSL flag. Suggested: only the Chairman or owner login assigns Chairman, and nobody gives themselves either |
| W2 | M | With one Chairman, a final or zero-tolerance warning about the Chairman, or one the Chairman raises about other staff, stays Pending for ever. A first, ordinary warning about the Chairman goes to the Principal |
| W3 | M | A request whose only approver is the requester cannot be decided |
| W4 | M | Who may approve supplier payments (today Super Admin, then another person for the money entry)? |
| W5 | M | HR can change their own loan, deductions, allowances and month amounts, and correct their own attendance. The final settlement needs no second person and is not posted to Finance |
| W6 | M | The same leave date can be requested and approved twice, using quota each time (older than Wave 3) |
| W7 | L | A returned attendance or diary task is no longer submitted again automatically. Keep this? |
| W8 | L | Attendance or a diary note by anyone completes all matching tasks for that date (old rule, kept) |
| W9 | M | Teachers lack `module.hr`, so they cannot submit the two "by Teacher" evaluations. Any `module.hr` holder sees all evaluations, also their own |
| W10 | M | Canteen: a cashier receives the whole canteen history and item cost, and a shift with a cash difference cannot be handed over from the screen (rows B7c and B7d). Keep? |
| W11 | L | Overlapping attendance periods are accepted (the old sample shifts overlap) |

### Other limits
- `students.view` returns every student from the server list, not only a teacher's own class (older than Wave 3). | M
- No screen or server function edits or cancels a workflow request or task; a returned request is raised again. | L
- Lists are capped or unpaged: requests 200, audit 500, safety cases 200; HR, store, leads and procurement load everything. | L
- The server does not check that an evaluated employee matches the evaluation kind. | L
- The current session is still fixed in code (`CURRENT_SESSION`); configured sessions, prefixes and periods are not used elsewhere. | M
- Some non-picker screens still take staff names from the browser list. | L
- No screen or server function closes a parent complaint or a teacher absence request, so they stay open. | L
- Editing an admission lead is last-save-wins. | L
- A requisition attachment keeps only the file name. | L

## Functionality gaps
Thermal receipt layout; staff CSV import page (the command `scripts/staff-import.ts` exists); biometric attendance; real SMS; multi-computer sync; real data migration; absence reason tracker (partial); fee advance wallet; CSV row-level error report; policy sign-offs.

## Technical debt
- `bun test` fails (Vitest-only APIs like `vi.resetModules`); use `bunx vitest run`. Make `package.json test` the only documented command.
- Four UI files are over 1,300 lines (`ops-ui`, `finance-ui`, `workflow-ui`, `talent-ui`). Split them when the module moves to the server.
- 30 files in `components/ui/` and the packages `@hookform/resolvers` and `date-fns` are not used.
- Large stores (`workflow-store.ts` 34 KB) mix state, rules and permissions; extract pure rule functions when moving to server.
- Attachments/photos stored as data URLs in localStorage → quota limits (~5 MB).

## Performance
- All data held in memory/localStorage; will not scale to full school history. Server pagination needed.
- VPS build needs swap (2 GB recommended); OOM previously suspected.

## Deployment
- `deploy.sh` does `git reset --hard origin/main` on the VPS — local server edits are lost.
- Brief window during build/restart can serve stale or missing assets (mitigated by keeping previous assets).
- DB container is mapped to a random host port; `.env` must match it after container recreation.

## Doc vs code contradictions
- On `feat/erp-server-wave3`, `ops-store.ts`, `lead-store.ts`, `talent-store.ts`, `workflow-store.ts`, `ops-ui.tsx` and `talent-ui.tsx` are removed (as are `spr-store.ts`, `front-store.ts` and `calendar-store.ts`), but `CLAUDE_HANDOVER.md`, `BUSINESS_LOGIC.md`, `PROJECT_ARCHITECTURE.md`, `PROJECT_MASTER_BLUEPRINT.md`, `MIGRATION_SAFETY.md` and `DB_MIGRATION_INVENTORY.md` still describe them. `CODE_STANDARD.md` still says server code is staff login only and one browser store per module, and `src/lib/AGENTS.md` still places Settings in `settings-store.ts`.
- Blueprint says "~110 tests" → actual 347 in 34 files (27 Dec 2026).
- Blueprint/roadmap mark sections "done" — true for UI and browser logic, **not** for server persistence.
- Schema comment on `fee_payments` claims a DB check that does not exist (D1).


> Verified 10 Nov 2026: 13 tables (schema.ts), 111/111 tests (bunx vitest run); 27 Dec 2026: 347/347. Not production-grade: only staff auth is server-side. Concurrency, browser-storage migration, disaster recovery and unverified claims: see `docs/MIGRATION_SAFETY.md`. Rule precedence: AGENTS.md and src/lib/AGENTS.md win over this file if they ever differ.

- Academic lesson plans, diary and project groups are on the server (migration `0027_b7_academic_class_work.sql`). The earlier gap, where class and subject removal checked only browser arrays, is closed: the server checks usage (`academic-usage.server.ts`).
- Exams & Results reads come from the server now: every exam page (and the guardian results and exams pages) refreshes the browser copy from `exam-snapshot.server.ts` when it opens, so `termResult`, `gradeOf` and `canSit` run on school data. The browser copy is still the input to the result maths, so a page that stays open for a long time can show marks saved by another user until it is reopened. Writes still go server-first and then mirror into the browser copy. Fix later: run the result maths on the server and send only the computed result.
