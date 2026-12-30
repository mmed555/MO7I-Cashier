#!/usr/bin/env bash
# Remote deploy entrypoint for /www/wwwroot/cashier.mo7i.cloud (public: cashier.muqtaren.com)
set -euo pipefail

APP="${APP_ROOT:-/www/wwwroot/cashier.mo7i.cloud}"
MAINT_FLAG="${MAINTENANCE_FLAG:-${APP}/.deploy_maintenance}"
NGINX_HTML_DIR="${NGINX_HTML_DIR:-/www/server/nginx/html}"
NGINX_CONF_DIR="${NGINX_CONF_DIR:-/www/server/nginx/conf}"
ENABLE_MAINTENANCE_PAGE="${ENABLE_MAINTENANCE_PAGE:-1}"
export PATH="/www/server/php/84/bin:/usr/local/bin:${PATH}"

cleanup_maintenance() {
  rm -f "$MAINT_FLAG"
}
trap cleanup_maintenance EXIT

cd "$APP"

if [ ! -f apps/backend/.env ]; then
  echo "[deploy] ERROR: missing apps/backend/.env — aborting to avoid wiping production config"
  exit 1
fi

# Atomically sync static updating page and Nginx snippet (safe even under rsync --delete)
if [ -f "${APP}/deploy/maintenance/updating.html" ] && [ -d "$NGINX_HTML_DIR" ]; then
  cp -f "${APP}/deploy/maintenance/updating.html" "${NGINX_HTML_DIR}/mo7i_updating.html.tmp"
  mv -f "${NGINX_HTML_DIR}/mo7i_updating.html.tmp" "${NGINX_HTML_DIR}/mo7i_updating.html"
  chmod 644 "${NGINX_HTML_DIR}/mo7i_updating.html" || true
fi
if [ -f "${APP}/deploy/maintenance/updating.json" ] && [ -d "$NGINX_HTML_DIR" ]; then
  cp -f "${APP}/deploy/maintenance/updating.json" "${NGINX_HTML_DIR}/mo7i_updating.json.tmp"
  mv -f "${NGINX_HTML_DIR}/mo7i_updating.json.tmp" "${NGINX_HTML_DIR}/mo7i_updating.json"
  chmod 644 "${NGINX_HTML_DIR}/mo7i_updating.json" || true
fi
if [ -f "${APP}/deploy/nginx/mo7i_cashier_maintenance.conf" ] && [ -d "$NGINX_CONF_DIR" ]; then
  cp -f "${APP}/deploy/nginx/mo7i_cashier_maintenance.conf" "${NGINX_CONF_DIR}/mo7i_cashier_maintenance.conf.tmp"
  mv -f "${NGINX_CONF_DIR}/mo7i_cashier_maintenance.conf.tmp" "${NGINX_CONF_DIR}/mo7i_cashier_maintenance.conf"
  chmod 644 "${NGINX_CONF_DIR}/mo7i_cashier_maintenance.conf" || true
fi

if [ "$ENABLE_MAINTENANCE_PAGE" = "1" ]; then
  echo "[deploy] maintenance page ON (${MAINT_FLAG})"
  touch "$MAINT_FLAG"
fi

mkdir -p \
  apps/backend/storage/app/public \
  apps/backend/storage/app/private \
  apps/backend/storage/framework/cache/data \
  apps/backend/storage/framework/sessions \
  apps/backend/storage/framework/views \
  apps/backend/storage/logs \
  apps/backend/bootstrap/cache

chown -R www:www apps/backend/storage apps/backend/bootstrap/cache || true

echo "[deploy] composer install"
(
  cd apps/backend
  composer install --no-dev --optimize-autoloader --no-interaction
  php artisan migrate --force --no-interaction
  php artisan storage:link --no-interaction || true
  # Ensure Marketplace has a free platform-default Storefront Theme Package after migrate.
  php artisan storefront-themes:publish-reference --no-interaction || true
  php artisan config:cache
  php artisan route:cache || true
  php artisan view:cache || true
  php artisan queue:restart || true
)

echo "[deploy] npm install + web build"
export NODE_ENV=development
npm install --include=dev
export NODE_ENV=production
export BACKEND_ORIGIN="${BACKEND_ORIGIN:-http://127.0.0.1:8101}"

# Ensure production web env exists without clobbering custom overrides
if [ ! -f apps/web/.env.local ]; then
  cat > apps/web/.env.local <<'EOF'
LANDING_DOMAINS=cashier.muqtaren.com,muqtaren.com,www.muqtaren.com,casher.app,www.casher.app,mo7i-cashier.com,www.mo7i-cashier.com,localhost,127.0.0.1
STORE_DOMAINS=demo.muqtaren.com,store.muqtaren.com,demo.casher.app,store.casher.app
DEMO_TENANT_SLUG=store
NEXT_PUBLIC_API_URL=/api
BACKEND_ORIGIN=http://127.0.0.1:8101
EOF
fi

npm --workspace=@mo7i/web run build

chown -R www:www apps/backend/storage apps/backend/bootstrap/cache || true

echo "[deploy] php-fpm-84 reload (flush OPcache)"
if [ -x /etc/init.d/php-fpm-84 ]; then
  /etc/init.d/php-fpm-84 reload || true
fi

echo "[deploy] pm2 reload"
# Ensure legacy single-threaded php artisan serve process never collides with Nginx on :8101
pm2 delete mo7i-cashier-api >/dev/null 2>&1 || true
if [ -f "$APP/deploy/ecosystem.config.cjs" ]; then
  cp "$APP/deploy/ecosystem.config.cjs" "$APP/ecosystem.config.cjs"
fi
pm2 startOrReload "$APP/ecosystem.config.cjs" --update-env
pm2 save

cleanup_maintenance
echo "[deploy] maintenance page OFF"

echo "[deploy] health"
curl -s -o /dev/null -w "web:%{http_code}\n" http://127.0.0.1:3100/super-admin || true
curl -s -o /dev/null -w "api:%{http_code}\n" http://127.0.0.1:8101/up || true

echo "[deploy] done $(date -u +%Y-%m-%dT%H:%M:%SZ)"
