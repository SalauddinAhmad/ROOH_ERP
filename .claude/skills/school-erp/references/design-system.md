# Design system

Implementation source: `src/styles.css` (snapshot in `assets/source/styles.css`). Tailwind v4, tokens declared in `:root` as `oklch` and exposed through `@theme inline`.

## Contents
1. Brand identity · 2. Color tokens · 3. Color usage · 4. Typography · 5. Shape and spacing · 6. Elevation, gradients, effects · 7. Icons and imagery · 8. Motion · 9. Voice and formats · 10. School contact details · 11. Developer credit

## 1. Brand identity
- School: **ROOH International School** (Uttara, Dhaka; multi-branch). Product name in titles: "ROOH ERP", "ROOH Staff Workspace", "ROOH Student Portal".
- Brand colors (from roohschool.edu.bd): orange `#F68949`, deep teal `#00393C`, slate `#303E3F`, cream `#FFE8D2`.
- Feel: calm premium modern SaaS; warm off-white page, white rounded cards, deep teal authority, orange used sparingly. Guardian side feels like a native phone app.

### Logo
- File: `public/rooh-logo.png` (`assets/brand/rooh-logo.png`), 1920×671, serif "ROOH" over "INTERNATIONAL SCHOOL".
- Component: `<Brand />` (default `h-11`), login `h-14`, sidebar `<Brand light className="h-10" />`.
- Always `object-contain`, left aligned, width auto. Dark surface: `brightness-0 invert` only.
- Favicon `public/favicon.png` (64×64). `theme-color` `#00393C`.
- Never redraw, retype, recolor, stretch, add effects, or substitute a text logo.

## 2. Color tokens
Hex values are what the browser renders from the `oklch` tokens (measured 5 Dec 2026). Edit nothing; if you need a hex outside CSS (canvas, email, design tool) use these.

| Token | oklch in styles.css | ≈ hex | Role |
|---|---|---|---|
| `background` | 0.985 0.006 75 | #FCFAF6 | warm off-white page |
| `foreground` | 0.33 0.015 200 | #2D3838 | body text (slate) |
| `card` / `popover` | 1 0 0 | #FFFFFF | surfaces |
| `primary` | 0.32 0.055 200 | #003B3E | teal: titles, sidebar, key numbers |
| `primary-foreground` | 0.99 0.004 75 | #FDFBF9 | text on teal |
| `brand` | 0.73 0.15 50 | #F18848 | orange: main action, active icon, links |
| `brand-foreground` | 0.99 0.004 75 | #FDFBF9 | text on orange |
| `brand-soft` | 0.95 0.035 60 | #FFEAD8 | soft orange tiles, chips |
| `brand-ink` | 0.55 0.15 44 | #B64D14 | readable orange text on light |
| `cream` | 0.94 0.04 70 | #FDE7CF | cream surface, credit text on dark |
| `secondary` | 0.96 0.01 190 | #EBF4F3 | pale teal icon tiles, info chips |
| `secondary-foreground` | = primary | #003B3E | |
| `muted` | 0.965 0.006 75 | #F6F3EF | neutral surfaces |
| `muted-foreground` | 0.55 0.015 200 | #687475 | secondary text |
| `accent` | 0.95 0.035 60 | #FFEAD8 | hover accent |
| `accent-foreground` | 0.45 0.12 45 | #893A0E | text on brand-soft |
| `destructive` | 0.6 0.21 25 | #E23439 | overdue, locked, delete |
| `success` | 0.6 0.13 160 | #179765 | paid, done, approved |
| `success-soft` | 0.95 0.04 160 | #D9F7E5 | success chip background |
| `border` / `input` | 0.92 0.01 75 | #E8E4DD | hairlines |
| `ring` | = brand | #F18848 | focus |
| `sidebar` | = primary | #003B3E | |
| `sidebar-foreground` | 0.92 0.02 190 | #D6E9E7 | |
| `sidebar-accent` | 0.38 0.055 200 | #154B4E | active/hover item |
| `sidebar-border` | 0.4 0.05 200 | #225052 | |
| `sidebar-primary` | = brand | | |
| `chart-1…5` | orange, teal, green, 0.8 0.1 70, 0.6 0.1 230 | #F18848 #003B3E #179765 #E7B375 #328BB0 | charts, in this order |
| `cal-holiday` | 0.62 0.2 25 | | calendar: Holiday (red) |
| `cal-exam` | 0.55 0.16 260 | | Exam (blue) |
| `cal-event` | 0.73 0.15 50 | | Event (orange) |
| `cal-tour` | 0.6 0.14 160 | | Tour (green) |
| `cal-meeting` | 0.45 0.08 195 | | Meeting (teal) |
| `record-surface` | #F8FAFB | | student record |
| `--pad-primary/ink/rule/paper` | #00393C / #303E3F / #E8ECEC / #FFFFFF | | print only |

Only the light theme exists. A `dark` variant is declared but no dark tokens are defined; do not invent a dark mode.

## 3. Color usage
- Teal (`primary`): page titles, card titles, names, key numbers, sidebar, hero cards, active phone tab, active segmented control.
- Orange (`brand`): the one main button per screen, "View all"/"See all" links, notification badge, active tab icon, focus border, group labels in forms.
- Green: paid / approved / done. Red: overdue / rejected / locked / delete. Orange chip: pending / due.
- Soft pairs (use together): `bg-brand-soft text-accent-foreground` (chip) or `text-brand` (icon tile); `bg-success-soft text-success`; `bg-destructive/10 text-destructive`; `bg-secondary text-primary`.
- On teal: `text-primary-foreground` at /70 or /60 for secondary text; inner blocks `bg-primary-foreground/10` (hover `/15`).
- Never: `text-orange-500`, `bg-gray-100`, inline hex in JSX, new tints. (The only raw hex in app UI code is the `theme-color` meta.)

## 4. Typography
| Use | Font | Classes |
|---|---|---|
| All UI | Plus Jakarta Sans 400/500/600/700/800 | default `font-sans` |
| Login headline, art caption, Pixobiz wordmark | Space Grotesk 500–700 (fallback DM Sans) | `font-display` |
| IDs, receipt numbers | system mono | `font-mono` |
| Printed letterhead + PDF header | Poppins Regular ("ROOH Poppins", `/poppins-regular.ttf`) | print CSS |
| Printed document body | Times New Roman / jsPDF `times` | print pad |

Fonts load from Google Fonts in `__root.tsx`:
`Plus+Jakarta+Sans:wght@400;500;600;700;800 & Space+Grotesk:wght@500;600;700 & DM+Sans:wght@400;500;600`.

Scale:
| Element | Classes |
|---|---|
| Page title | `text-[1.6rem] leading-tight font-bold tracking-tight text-primary sm:text-2xl` |
| Page subtitle | `mt-1 text-sm text-muted-foreground` |
| Hero heading | `text-2xl font-bold sm:text-3xl` |
| Card title | `font-semibold text-primary` (16px) |
| Portal inner page title | `text-xl font-bold text-primary sm:text-2xl` |
| Stat number | `text-2xl font-bold` |
| Big money | `text-3xl font-bold` |
| Body / rows | `text-sm`; row primary `font-medium` or `font-semibold` |
| Meta | `text-xs text-muted-foreground` |
| Field label | `text-xs font-semibold text-muted-foreground` (required: red ` *`) |
| Chip | `text-[11px] font-semibold` |
| Eyebrow / group label | `text-[10px] font-semibold uppercase tracking-[0.15em]` |
| Phone tab label | `text-[10.5px] font-semibold` |

No `letter-spacing` on Bangla or Arabic text. Arabic must be right-to-left (`dir="rtl"`) with letterforms checked; the current UI uses English labels for Hifz & Arabic.

## 5. Shape and spacing
- `--radius: 0.875rem` → `rounded-lg` 14px, `xl` 18px, `2xl` 22px, `3xl` 26px.
- Inputs, buttons: `rounded-xl`, `h-11` (primary submit `h-12`). Cards: `rounded-3xl`. Stat cards, inner panels: `rounded-2xl`. Student record header: `rounded-[2rem]`. Chips, back link, segmented control, header icon buttons: `rounded-full`. Phone tab bar: `rounded-[1.75rem]`, items `rounded-[1.25rem]`.
- Note: the shadcn `Button`/`Input`/`Card` primitives default to `rounded-md h-9`. Always override with the classes above.
- Page rhythm: `space-y-5` (portal home `space-y-6`). Grids `gap-3` (stats, tiles) or `gap-5` (cards). Card padding `p-4 sm:p-5`. Page padding `px-4 py-5 sm:px-8 sm:py-8`, `max-w-6xl` centered.
- Lists: dividers (`divide-y`) inside one card, not many boxes.

## 6. Elevation, gradients, effects
- `shadow-soft`: `0 1px 2px oklch(0.3 0.03 200/.04), 0 8px 24px -12px oklch(0.3 0.03 200/.12)` — the normal shadow.
- `shadow-luxe` (login card only), `shadow-brand-glow` (login button, credit badge).
- `bg-hero`: `linear-gradient(135deg, oklch(.32 .055 200), oklch(.42 .07 195))` — hero cards, header avatar.
- `bg-brand-gradient`: `135deg, oklch(.75 .14 58) → brand 45% → oklch(.56 .16 38)` — login button and Pixobiz "P" only.
- `bg-stage`, `login-dots`, `animate-float-slow/slower` — login screen only.
- Hero glow: absolute `-top-16 -right-16 size-56 rounded-full bg-brand/25 blur-3xl`.
- Glass: header `bg-background/80 backdrop-blur-xl`; tab bar `bg-card/90 backdrop-blur-xl`.

## 7. Icons and imagery
- Only `lucide-react`. Sizes: inline `size-4`, tile `size-5`, home tile `size-6`; header buttons `size-10` circle.
- Icon tile: `grid size-10 place-items-center rounded-xl` + soft pair (or `<IconTile>`).
- Avatars: initials (first letters of two names). **Never fabricate or generate a portrait of a real student or employee**; show initials or "No photo".
- Images: login illustration (flat, warm, teal/orange) desktop only; canteen menu sprite.
- Charts: simple SVG rings/donuts/bars with token strokes (`stroke-brand`, `stroke-muted`).

## 8. Motion
Subtle only: `transition`, `active:scale-[0.98]` (buttons) / `active:scale-95` (tiles), `hover:-translate-y-0.5` (home tiles), sheet/dialog default animations. Float animation only on login, disabled under `prefers-reduced-motion`.

## 9. Voice and formats
- English, short, plain, polite. Sentence case for card titles and buttons ("Add staff", "Collect ৳6,000", "Apply for leave"); registry page names keep old-ERP title case ("Collect Fees").
- Subtitles say what the page does: "Find a student, then collect any or all of their dues."
- Errors say what to do: "ID or password is incorrect.", "Ask a Super Admin to give your role access to this section."
- Confirmation line in forms: "Are you sure to submit?"
- Empty: "No exam schedule available", "Nothing here yet", "No records found". Missing value: "Not provided" / "Not recorded" / "—".
- Money: `taka(n)` → `৳` + `n.toLocaleString("en-IN")` (৳1,25,000). In words: `amountInWords()` → "One Lakh Twenty Five Thousand Taka Only".
- Dates: `fmtDate()` → "5 Dec 2026"; `dmy()` → "05 Dec 2026"; storage `YYYY-MM-DD`; month `YYYY-MM` shown "Dec 2026". `en-GB`.
- Working week Sunday–Thursday. Session format "2026-2027", runs January–December of the first year in the dashboard.
- IDs: Student `RIS-2026-001`, Employee `EMP-000`, receipt `RCT-<year>-0001`, admission form `F-2026-001`.
- Terms: Guardian (not "parent" in code), Halaqa, Hifz, Karz-e-Hassana, Chairman (= Super Admin/MD in approvals).
- Page `<title>`: "<Page> — ROOH ERP" (staff), "<Page> — ROOH Student Portal" (portal); add `robots: noindex` on signed-in pages.

## 10. School contact details (letterhead — `SCHOOL` in `src/lib/print-pad.ts`)
- Name: ROOH International School
- Address: House 35, Road 05, Sector 13, Uttara, Dhaka-1230
- Phone: +880 1317-247472
- Web: www.roohschool.edu.bd
- Portal: https://portal.roohschool.edu.bd
- Office hours (portal data): Sun–Thu, 8:00 AM – 2:30 PM
- Accounts helpline in `portal-data.ts` is still a placeholder (`+880 1XXX-XXXXXX`); ask the school, never invent a number.

## 11. Developer credit
`<PoweredBy variant="dark|light" />` in `Brand.tsx`: pill with orange "P" disc, "POWERED BY", "Pixobiz **Digital**" (Digital in orange). Shown on login, under "Sign out" in the sidebar, and in the phone footer.
