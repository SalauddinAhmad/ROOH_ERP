# ROOH ERP — Design Guide (apply to every section)

One pattern across the whole app: student portal, staff workspace, admin, and future modules.

## Frame
- Every signed-in area uses `AppShell` (`src/components/app/AppShell.tsx`): dark teal sidebar with the white logo on desktop; sticky header (avatar initials, name, ID line, actions); bottom tab bar on phones (4–5 tabs max).
- Page content max width 6xl, padding 16px phone / 32px desktop, vertical gap 20px (`space-y-5`).

## Building blocks (`src/components/app/ui.tsx`) — never hand-roll these
- `PageHeader` — page title (2xl bold teal) + muted subtitle + optional action.
- `HeroCard` — teal gradient banner, one per page max, used for the greeting/main status.
- `Card` — white, rounded-3xl, soft shadow, teal title, orange "View all" link.
- `StatCard` — icon tile + big number + label + sub line; grid of 2 (phone) / 4 (desktop).
- `Pill` — status chips: neutral, brand (orange), success (green), danger (red), info (teal).
- `IconTile`, `ProgressBar` — icons in rounded squares; progress bars in brand/primary/success.

## Colour use (tokens only, no raw colours)
- `primary` teal #00393C — titles, sidebar, key numbers.
- `brand` orange #F68949 — the one main action per screen (buttons), active tab, highlights.
- `brand-soft` / `cream` — soft backgrounds, avatars, date tiles.
- `success` paid/done, `destructive` overdue/locked, `muted` neutral surfaces.

## Type & shape
- Font: Plus Jakarta Sans. Radius: inputs/buttons rounded-xl (h-11/h-12), cards rounded-3xl, chips full.
- Touch targets ≥ 44px. Lists use dividers inside one Card, not separate boxes.

## Behaviour
- Primary button: orange, full-width on phones.
- Confirm with a toast (top-center) after submit. Empty states: centred muted text.
- English UI.
