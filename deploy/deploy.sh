#!/usr/bin/env bash
# Remote deploy entrypoint for /www/wwwroot/cashier.mo7i.cloud (public: cashier.muqtaren.com)
set -euo pipefail

APP="${APP_ROOT:-/www/wwwroot/cashier.mo7i.cloud}"
APP_USER="${APP_USER:-www}"
APP_GROUP="${APP_GROUP:-$APP_USER}"
WEB_USER="${WEB_USER:-www}"
WEB_GROUP="${WEB_GROUP:-$WEB_USER}"
MAINT_FLAG="${MAINTENANCE_FLAG:-${APP}/.deploy_maintenance}"
NGINX_HTML_DIR="${NGINX_HTML_DIR:-/www/server/nginx/html}"
NGINX_CONF_DIR="${NGINX_CONF_DIR:-/www/server/nginx/conf}"
ENABLE_MAINTENANCE_PAGE="${ENABLE_MAINTENANCE_PAGE:-1}"
export PATH="/www/server/php/84/bin:/usr/local/bin:${PATH}"

NODE_BIN="${NODE_BIN:-$(command -v node || echo /usr/bin/node)}"
PHP_BIN="${PHP_BIN:-$(command -v php || echo /www/server/php/84/bin/php)}"
CURRENT_UID="$(id -u)"
CURRENT_USER="$(id -un)"

if [ "$CURRENT_UID" -eq 0 ]; then
  echo "[deploy] WARNING: running deploy.sh as root is deprecated (MO7I-SEC-015)."
  echo "[deploy] WARNING: configure a non-root 'deploy' user per deploy/README.md."
  if [ "${ALLOW_ROOT_DEPLOY:-1}" != "1" ]; then
    echo "[deploy] ERROR: ALLOW_ROOT_DEPLOY=0 forbids running deploy.sh as root"
    exit 1
  fi
fi

# Run privileged host-level commands either directly (legacy root) or via scoped sudo -n (deploy user).
as_root() {
  if [ "$CURRENT_UID" -eq 0 ]; then
    "$@"
  else
    sudo -n "$@"
  fi
}

# Run Laravel CLI commands as APP_USER so storage/logs/laravel.log and caches stay writable by PHP-FPM/queue.
run_as_app() {
  if [ "$CURRENT_USER" = "$APP_USER" ]; then
    "$@"
  elif [ "$CURRENT_UID" -eq 0 ]; then
    runuser -u "$APP_USER" -- "$@"
  else
    sudo -n -u "$APP_USER" "$@"
  fi
}

# Install a static maintenance/config file atomically, using scoped sudo when non-root.
install_nginx_file() {
  local src="$1"
  local dst="$2"
  local dir
  dir="$(dirname "$dst")"
  if [ -f "$src" ] && [ -d "$dir" ]; then
    if [ -w "$dir" ]; then
      cp -f "$src" "${dst}.tmp"
      mv -f "${dst}.tmp" "$dst"
      chmod 644 "$dst" || true
    else
      as_root install -m 0644 "$src" "${dst}.tmp"
      as_root mv -f "${dst}.tmp" "$dst"
    fi
  fi
}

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
install_nginx_file "${APP}/deploy/maintenance/updating.html" "${NGINX_HTML_DIR}/mo7i_updating.html"
install_nginx_file "${APP}/deploy/maintenance/updating.json" "${NGINX_HTML_DIR}/mo7i_updating.json"
install_nginx_file "${APP}/deploy/nginx/mo7i_cashier_maintenance.conf" "${NGINX_CONF_DIR}/mo7i_cashier_maintenance.conf"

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

as_root chown -R "${APP_USER}:${APP_GROUP}" apps/backend/storage apps/backend/bootstrap/cache || true

echo "[deploy] composer install"
(
  cd apps/backend
  composer install --no-dev --optimize-autoloader --no-interaction
  run_as_app "$PHP_BIN" artisan migrate --force --no-interaction
  run_as_app "$PHP_BIN" artisan storage:link --no-interaction || true
  # Ensure Marketplace has a free platform-default Storefront Theme Package after migrate.
  run_as_app "$PHP_BIN" artisan storefront-themes:publish-reference --no-interaction || true
  run_as_app "$PHP_BIN" artisan config:cache
  run_as_app "$PHP_BIN" artisan route:cache || true
  run_as_app "$PHP_BIN" artisan view:cache || true
  run_as_app "$PHP_BIN" artisan queue:restart || true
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

# Keep .next read-only to WEB_USER except .next/cache (used by Next.js runtime caching).
mkdir -p apps/web/.next/cache
as_root chown -R "${WEB_USER}:${WEB_GROUP}" apps/web/.next/cache || true
as_root chown -R "${APP_USER}:${APP_GROUP}" apps/backend/storage apps/backend/bootstrap/cache || true

echo "[deploy] php-fpm-84 reload (flush OPcache)"
if [ -x /etc/init.d/php-fpm-84 ]; then
  as_root /etc/init.d/php-fpm-84 reload || true
fi

echo "[deploy] pm2 reload (web user: ${WEB_USER}, app user: ${APP_USER})"
# Ensure legacy single-threaded php artisan serve process never collides with Nginx on :8101
pm2 delete mo7i-cashier-api >/dev/null 2>&1 || true
if [ -f "$APP/deploy/ecosystem.config.cjs" ]; then
  cp "$APP/deploy/ecosystem.config.cjs" "$APP/ecosystem.config.cjs"
fi

# Detect PM2 script/interpreter/cwd drift: `pm2 startOrReload` updates `args` while
# keeping the old `pm_exec_path` (e.g. running `next -u www` -> crash). Recreate any
# managed app whose live definition no longer matches ecosystem.config.cjs.
DRIFTED_APPS=$(APP_ROOT="$APP" WEB_USER="$WEB_USER" APP_USER="$APP_USER" NODE_BIN="$NODE_BIN" PHP_BIN="$PHP_BIN" \
  node -e '
    const { execSync } = require("child_process");
    const cfg = require(process.env.APP_ROOT + "/ecosystem.config.cjs");
    let live = [];
    try {
      live = JSON.parse(execSync("pm2 jlist", { encoding: "utf8" }) || "[]");
    } catch (_) {
      live = [];
    }
    const byName = new Map(live.map((p) => [p.name, p.pm2_env || {}]));
    const drifted = [];
    for (const app of cfg.apps || []) {
      const cur = byName.get(app.name);
      if (!cur) continue;
      const curScript = cur.pm_exec_path || "";
      const curCwd = cur.pm_cwd || "";
      const curInterp = cur.exec_interpreter || "none";
      const wantInterp = app.interpreter || "none";
      if (curScript !== app.script || curCwd !== app.cwd || curInterp !== wantInterp) {
        drifted.push(app.name);
      }
    }
    if (drifted.length) console.log(drifted.join(" "));
  ' || true)

if [ -n "$DRIFTED_APPS" ]; then
  echo "[deploy] PM2 definition changed for: ${DRIFTED_APPS} -> recreating"
  for app_name in $DRIFTED_APPS; do
    pm2 delete "$app_name" >/dev/null 2>&1 || true
  done
  APP_ROOT="$APP" WEB_USER="$WEB_USER" APP_USER="$APP_USER" NODE_BIN="$NODE_BIN" PHP_BIN="$PHP_BIN" \
    pm2 start "$APP/ecosystem.config.cjs" --update-env
else
  APP_ROOT="$APP" WEB_USER="$WEB_USER" APP_USER="$APP_USER" NODE_BIN="$NODE_BIN" PHP_BIN="$PHP_BIN" \
    pm2 startOrReload "$APP/ecosystem.config.cjs" --update-env
fi
pm2 save

cleanup_maintenance
echo "[deploy] maintenance page OFF"

echo "[deploy] health"
WEB_CODE="000"
API_CODE="000"
for attempt in $(seq 1 10); do
  WEB_CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 http://127.0.0.1:3100/super-admin/login || true)
  API_CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 5 http://127.0.0.1:8101/up || true)
  if [ "$WEB_CODE" = "200" ] && [ "$API_CODE" = "200" ]; then
    break
  fi
  sleep 2
done
echo "web:${WEB_CODE}"
echo "api:${API_CODE}"
if [ "$WEB_CODE" != "200" ] || [ "$API_CODE" != "200" ]; then
  echo "[deploy] ERROR: health check failed (web:${WEB_CODE}, api:${API_CODE})"
  pm2 status || true
  pm2 logs mo7i-cashier-web --lines 20 --nostream || true
  exit 1
fi

echo "[deploy] done $(date -u +%Y-%m-%dT%H:%M:%SZ)"
