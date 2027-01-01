#!/usr/bin/env bash
# ROOH ERP safe deploy. Run on the VPS: /var/www/rooh-erp/app/deploy.sh
# Builds a Node server, verifies CSS/JS/logo exist, restarts, checks the live
# site over HTTP, and rolls back to the previous build if anything fails.
set -euo pipefail
export PATH="$HOME/.bun/bin:$PATH"
cd "$(dirname "$0")"
PORT="${PORT:-3000}"
BASE="http://127.0.0.1:${PORT}"

# Never let a Lovable/Cloudflare build target leak into the VPS build.
unset LOVABLE_SANDBOX DEV_SERVER__PROJECT_PATH LOVABLE_NITRO_PRESET SERVER_PRESET || true
export NITRO_PRESET=node-server
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=2048}"

echo "==> Pulling latest code"
git fetch origin main
git reset --hard origin/main

# Re-execute script if newly pulled so bash executes the new file cleanly from start
if [ -z "${DEPLOY_REEXEC:-}" ]; then
  export DEPLOY_REEXEC=1
  exec bash "$0" "$@"
fi

echo "==> Installing packages"
bun install --frozen-lockfile || bun install

if [ -f .env ]; then set -a; . ./.env; set +a; fi
if [ -n "${DATABASE_URL:-}" ]; then
  echo "==> Database migrations"
  # The new code must never run on an old schema. Nothing is built or restarted yet at this point,
  # so stopping here leaves the running site as it is.
  bun run db:migrate || { echo "❌ Database migration failed. Deploy stopped before build and restart."; echo "   If no reason is shown above, check DATABASE_URL in .env and the PostgreSQL container log."; exit 1; }
fi

echo "==> Building (node-server)"
rm -rf .output-build .output-prev
[ -d .output ] && cp -a .output .output-prev
bunx vite build
rm -rf dist

echo "==> Verifying build output"
fail() { echo "❌ $1"; exit 1; }
[ -f .output/server/index.mjs ] || fail "server/index.mjs missing — wrong build target"
ls .output/public/assets/*.css >/dev/null 2>&1 || fail "CSS missing in .output/public/assets"
ls .output/public/assets/*.js  >/dev/null 2>&1 || fail "JS missing in .output/public/assets"
[ -f .output/public/rooh-logo.png ] || fail "logo missing"

# Keep old hashed assets so browsers with an old page open never get 404 CSS.
if [ -d .output-prev/public/assets ]; then cp -n .output-prev/public/assets/* .output/public/assets/ 2>/dev/null || true; fi

rollback() {
  echo "⚠️  Health check failed — rolling back"
  journalctl -u rooh-erp -n 30 --no-pager || true
  if [ -d .output-prev ]; then rm -rf .output && mv .output-prev .output && systemctl restart rooh-erp; fi
  exit 1
}

echo "==> Restarting service"
systemctl restart rooh-erp

echo "==> Health check"
ok=""
for i in $(seq 1 20); do
  if curl -fsS -H "Accept-Encoding: identity" "$BASE/" -o /tmp/rooh-home.html; then ok=1; break; fi
  sleep 1
done
[ -n "$ok" ] || rollback
CSS=$(grep -ao '/assets/[^"]*\.css' /tmp/rooh-home.html | head -n1 || true)
[ -n "$CSS" ] || rollback
curl -fsS -o /dev/null "$BASE$CSS" || rollback
curl -fsS -o /dev/null "$BASE/?" || rollback
curl -fsS -o /dev/null "$BASE/rooh-logo.png" || rollback

rm -rf .output-prev
echo "✅ ROOH ERP is live ($CSS OK)"
