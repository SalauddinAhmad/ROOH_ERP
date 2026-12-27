# Code standard: ROOH School ERP

Read this before writing code. It says where each kind of code lives, how it is written and how it is checked. `CLAUDE.md` holds the business limits (what needs the owner's approval); this file holds the code rules. If they differ, `CLAUDE.md` wins.

## 1. Where things live

| Question | Answer |
|---|---|
| Which file draws the page `/staff/fees/collect`? | `src/routes/staff.fees.collect.tsx`. The file name is the address |
| Where is the rule or the calculation? | `src/lib/<module>-store.ts` |
| Where is the shared look of a module? | `src/components/app/<module>-ui.tsx` |
| Where is a button, input or dialog? | `src/components/ui/` (shadcn, do not restyle) |
| Which pages exist, and who sees them? | `src/lib/modules.ts` for the menu, `permsOf()` in `hr-store.ts` for permissions |
| Where does server code live? | `*.server.ts`, called only from `*.functions.ts` and `src/routes/api/` |
| Where are the tables? | `src/lib/db/schema.ts`; migrations in `drizzle/` |

```text
page (src/routes) → module UI (components/app) → store (src/lib/*-store.ts) → browser-store.ts
                                                       ↑ rules and maths only here
page → *.functions.ts → *.server.ts → PostgreSQL        (today: staff login only)
```

A lower layer never imports a higher one: a store never imports a page or a component.

## 2. Shared tools: use these, do not write a second one

| Need | Use |
|---|---|
| Save a module's data in the browser | `createBrowserStore` in `browser-store.ts` |
| A new record number | `createIdMaker` in `record-ids.ts`. Never `array.length + 1`: numbers would repeat |
| Today, this month, add days | `dates.ts` (always Dhaka time). Never `new Date().toISOString().slice(0, 10)`: it gives yesterday until 6 a.m. |
| The date of a saved moment | `dateOf` / `dateTimeOf` in `dates.ts`. Never `saved.slice(0, 10)`: that is the UTC date |
| A box for money, hours or percent | `AmountInput` in `forms.tsx`, or `cleanAmount` / `amountOf` in `amount.ts` |
| Hide a record without deleting it | `archive.ts` |
| Read or write CSV | `csv.ts`, download with `download.ts`. Table export: `PageTools.tsx` |
| Print or PDF | `print-pad.ts` |
| Ask the database for something on the server | `requireStaff(perm)` in `require-staff.ts` first |
| Report a database error | `safeDbMessage` in `db/error-message.server.ts`, so passwords and addresses stay out of messages |

## 3. How a store is written

1. One store per module. Export the types, a hook (`useX`), a reader (`getX`), and one object with the actions (`fees`, `finance`, `hr`).
2. An action checks everything first, then saves once. It returns `null` or `{ ok: true }` when it worked, and a plain sentence for the user when it did not. It does not fail silently.
3. Never save inside another save. `browser-store.ts` stops this with an error, because one of the two saves would be lost.
4. Every decision (approve, reject) checks: the person has the permission, it is not their own request, it is not already decided. It also stores who decided.
5. Money that belongs to a closed month is refused.
6. Nothing is approved automatically and school data is never deleted for good.

```ts
decideLeave(id: string, status: "Approved" | "Rejected", byId: string): string | null {
  const request = store.get().leaves.find((l) => l.id === id);
  if (!request) return "Request not found";
  if (request.status !== "Pending") return "This request is already decided";
  if (request.empId === byId) return "You cannot decide your own leave request";
  // … permission and days left, then one store.set
  return null;
}
```

## 4. How a page is written

1. The page reads from hooks, shows, and calls store actions. It holds no rule and no money maths.
2. Show the returned sentence with `toast.error`. Say "saved" or "sent" only when it really happened: the SMS gateway, for example, is not connected yet.
3. Use `AppShell`, `PageHeader`, `forms.tsx`, `DateField` and `PageTools`. Colours only through tokens (`bg-primary`, `text-brand`).
4. Every input has a label. Check at 1440 px and 390 px.
5. Take the acting person from the logged-in user (`useEmployeeCtx().id`), never from a fixed ID.

## 5. Server code

1. Check input with zod, then session and permission with `requireStaff(perm)`, then do the work.
2. Money writes run in one `db.transaction`; each change adds an `audit_log` row.
3. The browser gets a short message. The real error goes to the server log.
4. `process.env` is read in `*.server.ts` only.

## 6. Names, comments, size

- Files `kebab-case`, components `PascalCase`, functions and values `camelCase`, fixed lists `UPPER_CASE`. Use whole words: `invoice`, not `inv2`.
- A comment says **why**, not what the line does. Put a short `/** … */` above every exported rule.
- No `any`, no `as never`, no unused code, no commented-out code. An `eslint-disable` needs a reason on the line above.
- Aim for files under about 500 lines. Older files above that (`ops-ui.tsx`, `finance-ui.tsx`, `workflow-ui.tsx`, `talent-ui.tsx`) are split when their module moves to the server, not before.

## 7. Tests

- Every rule about price, limit, permission, approval or date has a test beside its store with real numbers.
- Start with `freshStorage()` from `test-helpers.ts`, then `await import("./x-store")` inside the test.
- A test has no `if`: a missing record must make it fail.

## 8. Before every commit

```sh
bun run format
bun run check    # typecheck, lint and all tests
NITRO_PRESET=node-server bunx vite build
```

The tools refuse these on their own: type errors and unused code (TypeScript), wrong formatting, server code imported into browser code, `process.env` outside server files (ESLint), a save inside a save (`browser-store.ts`).

One commit holds one subject: `fix: refuse a second decision on the same leave request`. Work on a branch: a push to `main` deploys the live site.

## 9. Adding a module

1. Write the rules in a new `src/lib/<module>-store.ts`, with a test.
2. Add the page in `src/routes/` and register it in `modules.ts`.
3. Student data: show it on `staff.student.$id.tsx`. Staff data: key it by Employee ID.
4. Add one line for the store in `src/lib/AGENTS.md`.
5. Update the school-erp skill (`sync.py`).
