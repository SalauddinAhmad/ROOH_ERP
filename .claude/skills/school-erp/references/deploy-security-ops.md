# Deploy, security, operations

Server addresses, credentials and secrets are deliberately not in this skill. Read the repo docs (`docs/PROJECT_MASTER_BLUEPRINT.md`, `docs/backend.md`) or ask the owner.

## Repository and hosting
- GitHub: `SalauddinAhmad/ROOH_ERP`, branch `main`. Lovable works on a different repository, `academy-anchor-hub`; the two no longer exchange commits (see "Upstream auto-sync"). **Never** force-push or rewrite pushed history.
- Live: https://portal.roohschool.edu.bd — school VPS, Caddy 2 (auto HTTPS) → Node server on 127.0.0.1:3000 (systemd `rooh-erp`) → PostgreSQL 17 in Docker, firewalled.

## New PC or new Claude account
The repository is enough to continue: `docs/NEW_PC_SETUP.md` (owner, Bengali) and section 0 of `docs/CLAUDE_HANDOVER.md` (Claude). Keep section 0 current when the working branch or next step changes. Anything worth remembering goes into the repository, not into chat or local memory.

## Deploy = push to `main`
`.github/workflows/deploy.yml` → SSH → `deploy.sh`: `git reset --hard origin/main` → install → migrations → build with `NITRO_PRESET=node-server` → verify server/CSS/JS/logo → keep old hashed assets → restart → health check → rollback on failure.
- The GitHub copy of `deploy.sh` is authoritative (it re-executes itself). A failed migration stops the deploy before the build and restart (owner approved that one change on 1 Jan 2027). Do not change anything else in it without asking.
- Missing node-server preset once broke the live site (unstyled pages).
- Local edits on the VPS are wiped by the reset.

## Upstream auto-sync (turned off 25 Dec 2026)
`ROOH_ERP` is the master repository. The workflow `.github/workflows/sync-from-academy.yml` is disabled in GitHub Actions, at the owner's decision; the file is still in the repo. When it ran, it merged `SalauddinAhmad/academy-anchor-hub` `main` into this repo with **`-X theirs`** (upstream wins conflicts) and pushed, so it could overwrite work done here. On 25 Dec 2026 upstream had no commit missing here. Do not enable it again without the owner's approval. Changes made in `academy-anchor-hub` (Lovable) no longer arrive here.

## Security rules
- Never commit secrets; `.env` only on the server (chmod 600). SMS key only `SMS_API_KEY`.
- Every new server function verifies session and permission on the server. `RequirePerm` is UX only.
- `/api/*` is public: return nothing private without verification.
- zod-validate all input; money writes in transactions; write `audit_log`.
- Never expose the database port. Never run destructive SQL on production.
- Never put real school data into browser demo stores or the repository.
- Child data: private media, no fabricated photos.

## Health and backups
`/api/health` → `{"app":"ok","database":"ok"|"down"|"not-configured"}`, status 503 when the database is down. Nightly `pg_dump` with 30-day retention is documented; cron execution, offsite copy and restore drill are **unverified / not done**.

## Real data migration (`docs/migration-school-data.md`)
School supplies exports; keep original IDs and receipt numbers; staging trial import; reconcile counts and money; school written sign-off; keep old ERP read-only. Never switch off the old ERP without sign-off.

## Cutover checklist
All modules on PostgreSQL through server functions → server-enforced auth, permissions, approvals, period locks → import and reconciliation → successful restore drill → two-week parallel trial → written sign-off.


## Git workflow agreed with the owner (standing rule)

- All daily work goes on one working branch (or one long-lived `dev` branch). Commit there without asking.
- Do not ask "branch korbo ki?" or "PR korbo ki?" during ongoing work.
- At the end of a day, when the owner says "আজকের মতো এখানেই শেষ", offer the git step once (PR, new branch, or nothing).
- Never push to `main` without explicit approval: a push to `main` deploys the live site.
