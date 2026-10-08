# One login for everyone (Student + Staff)

## What changes for the user
- The Student / Staff toggle is removed from the login page (desktop and mobile).
- One form only: **User ID** + **Password** + **Sign in**.
- The app looks at the ID and decides automatically:
  - Student ID (e.g. RIS-2026-001) → guardian SMS code step (if SMS is on) → Student app.
  - Employee ID (e.g. EMP-001) → Staff panel; MD/HR/teacher/accounts each land on their own dashboard by role permissions (already working).
- If the ID matches nobody: one message "ID or password is incorrect" (does not reveal whether the ID exists).
- Lockout (5 wrong tries → 5 minutes) applies to both students and staff.
- Placeholder text: "Student ID or Employee ID". Demo hint box shows both kinds of sample IDs together.
- Users already signed in are sent straight to their own panel when they open the login page.

## How the ID is recognised
1. Check staff list (Employee ID, case-insensitive) → staff.
2. Else check student list (Student ID) → student.
3. ID prefixes from Settings → ID Prefixes are used, so a school changing prefixes still works.
4. Settings will block creating a student and staff with the same ID, so there is never a clash.

## Safety
- A student session can never open staff pages and vice versa (existing guards kept).
- Same error text for wrong ID and wrong password.
- When the real server is added, it does the same lookup and returns the role; the page just follows it.

## Technical details
- `src/routes/index.tsx`: drop `role` state and toggle; `submit()` calls a new `resolveLogin(id, pw)` in `src/lib/session.ts` returning `{kind:"staff"|"student"|"otp"|"error"}`.
- Staff password check + lockout moved into the same helper (reuse guardian-store lockout logic).
- Uniqueness check added in settings-store / hr-store save.
- Add tests for resolveLogin (staff, student, unknown, lockout).
