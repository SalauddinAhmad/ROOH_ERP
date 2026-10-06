# New ROOH School ERP — Requirements

## Hosting
- Fully self-hosted on the school's own server. No Lovable Cloud, no Lovable database or connections.
- Stack: React + TypeScript + Tailwind (frontend), Node.js API, PostgreSQL, token auth with roles, Docker + Nginx deploy.
- Mobile app for guardians via Capacitor from the same codebase → UI must feel like a native app on phones (bottom tab bar, large touch targets).

## Design
- Modern SaaS look, based on https://erp206.vercel.app/ but improved. Brand colours from roohschool.edu.bd.

## Student / guardian portal
- Profile, class & routine, attendance, homework & diary, results, Hifz progress, fee history, receipts, dues, notices & events.
- Unpaid month → popup after login (amount, due date, "Pay now").
- After due date → everything locked except the payment page; unlock automatically once paid. Enforced on the server.

## Admin
- Rebuild all 32 modules of the old ERP (see old-erp/scan-report.md), grouped into ~8–10 sections.

## Phases
1. Shell, brand theme, desktop + mobile layouts, login
2. Student/guardian app, fee popup & lock
3. Admin dashboard, then modules one by one
4. Mobile app build + server deployment guide

## Roles & access
- Super Admin (MD/Owner; can be more than one): full access to everything, edits role permissions.
- HR / Admin: adds staff, assigns duties/checklists, approves leave — only the permissions Super Admin grants.
- Teacher / Staff: own dashboard — job description, daily checklist, attendance (in/out), leave balance & apply, KPI, documents; teachers also manage their class (attendance, homework).
- Leave types (from old ERP): Annual, Special, Short, Early — yearly allowance set per employee.
