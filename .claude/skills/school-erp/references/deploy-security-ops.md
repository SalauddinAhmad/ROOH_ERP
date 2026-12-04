# Deploy, security, operations

Server addresses, credentials and secrets are deliberately not in this skill. Read the repo docs (`docs/PROJECT_MASTER_BLUEPRINT.md`, `docs/backend.md`) or ask the owner.

## Repository and hosting
- GitHub: `SalauddinAhmad/ROOH_ERP`, branch `main`. Connected to Lovable: commits sync back; **never** force-push or rewrite pushed history.
- Live: https://portal.roohschool.edu.bd — school VPS, Caddy 2 (auto HTTPS) → Node server on 127.0.0.1:3000 (systemd `rooh-erp`) → PostgreSQL 17 in Docker, firewalled.

## Deploy = push to `main`
`.github/workflows/deploy.yml` → SSH → `deploy.sh`: `git reset --hard origin/main` → install → migrations → build with `NITRO_PRESET=node-server` → verify server/CSS/JS/logo → keep old hashed assets → restart → health check → rollback on failure.
- The GitHub copy of `deploy.sh` is authoritative (it re-executes itself and tolerates a failed migration). The owner has said: leave it as it is.
- Missing node-server preset once broke the live site (unstyled pages).
- Local edits on the VPS are wiped by the reset.

## Upstream auto-sync (important)
`.github/workflows/sync-from-academy.yml` runs every 15 minutes: merges `SalauddinAhmad/academy-anchor-hub` `main` into this repo with **`-X theirs`** (upstream wins conflicts) and pushes. Work done only in ROOH_ERP can be overwritten where upstream changed the same lines. Before important changes, ask the owner which repository is the master.

## Security rules
- Never commit secrets; `.env` only on the server (chmod 600). SMS key only `SMS_API_KEY`.
- Every new server function verifies session and permission on the server. `RequirePerm` is UX only.
- `/api/*` is public: return nothing private without verification.
- zod-validate all input; money writes in transactions; write `audit_log`.
- Never expose the database port. Never run destructive SQL on production.
- Never put real school data into browser demo stores or the repository.
- Child data: private media, no fabricated photos.

## Health and backups
`/api/health` → `{"app":"ok","database":"ok"|"down"|"not-configured"}`. Nightly `pg_dump` with 30-day retention is documented; cron execution, offsite copy and restore drill are **unverified / not done**.

## Real data migration (`docs/migration-school-data.md`)
School supplies exports; keep original IDs and receipt numbers; staging trial import; reconcile counts and money; school written sign-off; keep old ERP read-only. Never switch off the old ERP without sign-off.

## Cutover checklist
All modules on PostgreSQL through server functions → server-enforced auth, permissions, approvals, period locks → import and reconciliation → successful restore drill → two-week parallel trial → written sign-off.
