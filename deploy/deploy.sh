#!/usr/bin/env bash
# Remote deploy entrypoint for /www/wwwroot/cashier.mo7i.cloud
set -euo pipefail

APP="${APP_ROOT:-/www/wwwroot/cashier.mo7i.cloud}"
export PATH="/www/server/php/84/bin:/usr/local/bin:${PATH}"

cd "$APP"

echo "[deploy] composer install"
(
  cd apps/backend
  composer install --no-dev --optimize-autoloader --no-interaction
  php artisan migrate --force --no-interaction
  php artisan config:cache
  php artisan route:cache || true
  php artisan view:cache || true
)

echo "[deploy] npm install + web build"
export NODE_ENV=development
npm install --include=dev
export NODE_ENV=production
export BACKEND_ORIGIN="${BACKEND_ORIGIN:-http://127.0.0.1:8101}"
npm --workspace=@mo7i/web run build

mkdir -p apps/backend/storage/logs apps/backend/bootstrap/cache
chown -R www:www apps/backend/storage apps/backend/bootstrap/cache || true

echo "[deploy] pm2 reload"
if [ -f "$APP/deploy/ecosystem.config.cjs" ]; then
  cp "$APP/deploy/ecosystem.config.cjs" "$APP/ecosystem.config.cjs"
fi
pm2 startOrReload "$APP/ecosystem.config.cjs" --update-env
pm2 save

echo "[deploy] done $(date -u +%Y-%m-%dT%H:%M:%SZ)"
