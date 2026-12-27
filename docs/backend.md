# Backend — Step 1: central PostgreSQL (school VPS)

> **The live server differs from this original plan.** The setup and backup commands below assume PostgreSQL installed with apt and a database named `rooh_erp_prod`. The live server is recorded as a Docker container with other names and another port: see section 5 of `PROJECT_MASTER_BLUEPRINT.md`. Do not run these commands on the live server without checking it first.

## One-time VPS setup (Ubuntu 24.04)
```bash
apt install -y postgresql
sudo -u postgres psql -c "CREATE USER rooh WITH PASSWORD 'CHANGE-ME-LONG-RANDOM';"
sudo -u postgres psql -c "CREATE DATABASE rooh_erp_prod OWNER rooh;"
echo 'DATABASE_URL=postgres://rooh:CHANGE-ME-LONG-RANDOM@127.0.0.1:5432/rooh_erp_prod' > /var/www/rooh-erp/app/.env
chmod 600 /var/www/rooh-erp/app/.env
```
Add `EnvironmentFile=/var/www/rooh-erp/app/.env` to the `rooh-erp` systemd service, then `systemctl daemon-reload`.
PostgreSQL listens on 127.0.0.1 only — never open port 5432 to the internet.

## Every deploy
`deploy.sh` loads `.env` and runs `drizzle-kit migrate` (files in `drizzle/`) before building.

## Check
`curl https://portal.roohschool.edu.bd/api/health` → `{"app":"ok","database":"ok"}`

## Nightly backup
```bash
mkdir -p /var/backups/rooh
echo '0 3 * * * postgres pg_dump rooh_erp_prod | gzip > /var/backups/rooh/rooh-$(date +\%F).sql.gz && find /var/backups/rooh -mtime +30 -delete' > /etc/cron.d/rooh-backup
```

## Next steps
1. Server login: hashed passwords, HttpOnly session cookie (`auth_sessions`), rate limit (`login_attempts`).
2. Move Students & Staff stores to server functions.
3. Fees maker–checker + append-only `finance_ledger`.
4. Attendance, results, canteen.

## Server staff login (step 1 done)
Create/reset a login on the VPS (password typed at prompt):
`cd /var/www/rooh-erp/app && set -a && . ./.env && set +a && bun scripts/staff-login.ts EMP-000 "Munaem Billah" super_admin`
Login checks the database first (HttpOnly cookie, 5 wrong tries = 15 min lock); IDs not in the database still use the demo login.
Load the staff list (CSV without passwords; checks only until `--apply` is added): `bun scripts/staff-import.ts /path/outside/git/staff.csv`. Details in `API_REFERENCE.md`.
