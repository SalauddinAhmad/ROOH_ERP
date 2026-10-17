#!/usr/bin/env bash
# ROOH ERP one-click deploy. Run on the VPS: /var/www/rooh-erp/app/deploy.sh
set -euo pipefail
export PATH="$HOME/.bun/bin:$PATH"
cd "$(dirname "$0")"

echo "==> Pulling latest code"
git fetch origin main
git reset --hard origin/main

echo "==> Installing packages"
bun install --frozen-lockfile || bun install

if [ -f .env ]; then set -a; . ./.env; set +a; fi
if [ -n "${DATABASE_URL:-}" ]; then echo "==> Database migrations"; bunx drizzle-kit migrate; fi

echo "==> Building"
NITRO_PRESET=node-server bun run build

echo "==> Restarting service"
systemctl restart rooh-erp
sleep 2
systemctl is-active --quiet rooh-erp && echo "✅ ROOH ERP is live" || { echo "❌ Service failed"; journalctl -u rooh-erp -n 30 --no-pager; exit 1; }
