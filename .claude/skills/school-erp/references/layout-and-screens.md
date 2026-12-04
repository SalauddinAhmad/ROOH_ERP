# Layout and screens

Screenshots: `assets/screenshots/`. Code: `assets/source/components/AppShell.tsx.txt`, `staff-layout.tsx.txt`, `portal-layout.tsx.txt`.

## Contents
1. Breakpoints · 2. AppShell desktop · 3. AppShell mobile · 4. Task Navigator · 5. Page anatomy · 6. Responsive rules · 7. Login · 8. Staff screens · 9. Student record · 10. Guardian portal · 11. States

## 1. Breakpoints (Tailwind defaults)
- `< 640` phone · `sm 640` · `md 768` (DataTable switches to a real table) · `lg 1024` (sidebar appears, tab bar disappears) · `xl 1280`.
- QA widths: **390** and **1440**.

## 2. AppShell — desktop (≥1024)
- Left sidebar `w-64` (256px), sticky full height, `bg-sidebar p-5`, scrolls itself.
  - White logo `h-10` top. `nav mt-8 space-y-5` grouped; group label uppercase 10px at 50% opacity.
  - Item: `rounded-xl px-3 py-2.5 text-sm font-medium`, icon `size-4`, active `bg-sidebar-accent`. Section items show a `ChevronRight` and open the Task Navigator instead of navigating.
  - "Sign out" pinned to bottom (`mt-auto`), then divider and `PoweredBy dark`.
- Header: sticky `z-20`, `border-b bg-background/80 backdrop-blur-xl px-8 py-3`. Left: `size-10 rounded-2xl bg-hero` initials, name `text-[15px] font-semibold text-primary`, subtitle `text-[11px]` ("Super Admin · Managing Director · EMP-000" or "Grade 4-A · RIS-2026-001"). Right: actions (staff: Student ID search pill; portal: bell with orange count badge).
- Main: `mx-auto max-w-6xl px-8 py-8`. `PrintLetterhead` is injected first (print only).

## 3. AppShell — mobile (<1024)
- No sidebar. Header `px-4 py-2.5`; subtitle shortens to the first part before " · ". Round sign-out button `size-10 rounded-full border bg-card`. Student search becomes an orange round button that opens a full-width top search bar with "Cancel".
- Floating bottom tab bar: `fixed inset-x-3 bottom-3 z-30 rounded-[1.75rem] border bg-card/90 p-1.5 shadow-soft backdrop-blur-xl`, safe-area margin.
  - `MOBILE_TABS = 4`; if nav has more than 5 items show first 4 + **More**.
  - Active tab: teal pill, white label, orange icon. Inactive: muted.
  - Short labels: Front Office→Front, Admissions & Students→Students, Exams & Results→Exams, Finance & Accounts→Finance, Store & Operations→Store, HR & Payroll→HR; other "A & B"→"B".
- "More" opens a bottom sheet `rounded-t-3xl`, title "All sections", 3-column grid of tiles with orange icon in `bg-brand-soft`.
- Content wrapper has `pb-28` so nothing hides behind the bar; `PoweredBy light` footer.
- Guardian tab bar: Home · Academics · Fees · Calendar · More. Staff (owner): Dashboard · Front · Students · Academics · More.

## 4. Task Navigator (section navigation — approved design)
- Clicking a section opens a **left sheet**, `w-[min(92vw,26rem)]`, offset `left: 16rem` on desktop so the sidebar stays clear. Same component is embedded on `/staff/m/<id>` (`h-[min(46rem,75vh)] max-w-xl`).
- Top: section title, "N pages available", autofocus search `h-11 rounded-xl bg-muted/50`.
- "Groups": 2-column **wrapping** grid (All tasks + each menu with count). Selected: `border-primary bg-secondary` with check. No horizontal scrolling, no truncation, no caps on list length.
- Favorites (max 3 shown, 12 stored) or Recent, shown on "All tasks"; keys `rooh-task-favorites-v1`, `rooh-task-recents-v1`.
- Row: orange icon tile `size-8`, page name `text-sm font-semibold`, menu name 10px, arrow, star button.

## 5. Page anatomy
Staff list/work page:
1. Back pill ("‹ Fees") — `rounded-full border bg-card text-xs` (automatic from `PageHeader`; section page → Dashboard, menu page → its section).
2. Title + subtitle left; right: table tools (Search/Print/PDF/Excel/CSV/Copy on desktop, single teal **Export** dropdown on phone) + page action (orange).
3. Optional StatCards row (2 cols phone, 3–4 desktop).
4. Card(s): count title ("3 students"), SearchBar + filters, DataTable.
5. Detail/edit in a right **Sheet** (`w-full sm:max-w-2xl overflow-y-auto`); short forms in a **Dialog** (`max-w-md rounded-2xl`).

Entry page: `grid gap-5 lg:grid-cols-3` (form card 1/3, list card `lg:col-span-2`) or front-office `xl:grid-cols-5` (list 3, form 2). On phone they stack.

## 6. Responsive rules
- Mobile first; stack, never shrink text to fit.
- Primary buttons full width on phone (`w-full sm:w-auto`).
- Tables: `DataTable` renders stacked label/value rows below `md`; mark the name column `primary`. Hand-written tables need `overflow-x-auto`.
- Filter selects: on phones, a `.grid` containing two or more `<select>`s becomes two per row (global CSS).
- Grids: tiles `grid-cols-3 sm:grid-cols-4 lg:grid-cols-6`; stats `grid-cols-2 sm:grid-cols-3 xl:grid-cols-6` (admin) or `lg:grid-cols-4`.
- Horizontal snap carousel only for portal "Events & news" on phone (`-mx-4 snap-x`, cards `w-64`), grid from `sm`.
- Salary sheet keeps header and name column sticky.
- `min-w-0` + `truncate` on every flex child that holds names.

## 7. Login `/` (one screen for everyone)
- Stage: full height `bg-stage` with two floating blurred orbs and a faded dot grid.
- Card `max-w-5xl`, `rounded-[30px]` with 1px white gradient edge and `shadow-luxe`.
- Desktop: two columns `1.02fr / 1fr`. Left: illustration with teal gradient, "One login for the whole school." (`font-display`) + one sentence. Right: form on `bg-card/95`, `max-w-sm`.
- Phone: illustration hidden, single glass card.
- Form: centered logo `h-14`, "Login", "Sign in to continue"; **underline inputs** (User ID, Password with eye button) turning orange on focus; custom "Remember Me" checkbox; "Forgot Your Password?" shows a cream note "Please contact the school office…"; gradient "Log in" button `h-12`; OTP step replaces fields (centered 6-digit input, "Verify & Log in", "Use a different ID"); error box `bg-destructive/10`.
- Demo-accounts panel exists only while the demo fallback exists (remove with backend step B3, after approval).
- Below card: diamond divider, `PoweredBy`, "© <year> ROOH International School · All rights reserved".
- Routing: staff credentials → `/staff`; guardian Student ID → `/portal`.

## 8. Staff screens
**Super Admin dashboard** (`AdminDashboard.tsx`): teal HeroCard (date, "Welcome, <first name>", Collected today / range / Total dues, branch chips, quick actions: Collect fee, New student, Add lead, Add expense) → period segmented control (Today / This month / This session / Custom, with two DateFields) + "Showing: …" → 6 StatCards (Students, Staff, Collected, Fees due, Leads, Pending leave) → cards: Today's attendance (rings), This month's fees (donut), Academic calendar (mini month with colored dots), Today's schedule, Class enrollment (bars), collection trend, lead pipeline, attention list, recent vouchers, events, section overview, Chairman workflow panels. Weekend shows "Weekend — no classes today".

**Other staff home** (`staff.index.tsx`): HeroCard greeting with checklist progress → 4 StatCards → Job description (2/3) + Position and KPI cards.

**Self-service**: Checklist, Attendance (in/out), Leave (balance cards + applications + apply dialog with 4-way type switch), My Class, KPI, Documents.

**Administration**: Staff directory (search, rows with avatar, role pill, today's check-in), Leave Requests, Roles & Access.

## 9. Student record `/staff/student/$id`
Back link → teal header `rounded-[2rem]` (photo box with orange border + camera button, "Student ID" eyebrow, huge mono ID, name, class · section · session · house, status pill, Print record) → 4 StatCards (Fees due, Attendance, Marks recorded, Halaqa & clubs) → scrollable pill tab bar: Overview, Admission, Fees, Canteen, Attendance, Academics, Exams & Results, Hifz & Arabic, Clubs & Library, Records → cards with key/value rows. History follows the ID across class changes; class-wide schedules are labelled as current-class data.

## 10. Guardian / student portal ("parent app")
Layout `portal.tsx`: AppShell with groups Main / School / Student / Help; bell opens the fee dialog.

**Fee behaviour (do not change):**
- Unpaid dues → hideable reminder strip at top (orange; red if overdue) with "Pay / details" and "Hide" (per session); bell shows count.
- Bell → dialog: icon circle, "Fee payment due" / "Fees overdue", lines, total, "View fee details".
- Overdue beyond grace days → every page except Fees replaced by "Portal access paused" lock card with "See dues & how to pay".

**Home** (`portal.index.tsx`): teal hero (initials square, name, chips Class / Section / orange Student ID, due block "৳X due · Pay by …") → 11 app tiles (Attendance, eDiary, Class Work, Homework, Class Test, Class Routine, ECA & Club, Calendar, Result, Hifz & Arabic, Fees) each `min-h-28 rounded-3xl` with `size-12` soft icon → Daily lesson → Events & news → Exam schedule, each with "See all".

**Inner pages** use `PortalPage` (square back button `size-11 rounded-2xl` + title + subtitle), `ListCard`, `Field`, `Empty`.
- Profile: summary card + two tabs (Basic Info / Contact Info) `h-12 rounded-2xl`.
- Academics: 2/4-column link cards.
- Fees: Total due (teal card when due), Paid this session, Overdue items → "How to pay" (accounts office, office hours, helpline + grace-day note) → Fee history rows with status icon, receipt number, "Awaiting approval · ৳X" and Paid/Due/Overdue/Upcoming.
- Others: Attendance, eDiary, Class Work, Homework, Class Test, Routine, Lessons, Exams, Results, Hifz, Clubs, Events, Calendar, Canteen (read-only wallet and history), About, Privacy, Terms, Delete account (request only; records are never deleted).
- Guardians see only calendar items passing `forGuardian()` (never meetings or staff-only audiences).

## 11. States
- Loading (session check): centered "Loading…" muted.
- No permission: centered card, red `ShieldAlert`, "No access".
- Empty: `Empty` (dashed card + Inbox) in portal; centered muted text in staff cards; "Choose a class and section to begin." dashed box before pickers are set.
- 404 and error screens in `__root.tsx`; SSR failure page in `lib/error-page.ts`.
