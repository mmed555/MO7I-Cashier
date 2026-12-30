#!/usr/bin/env bash
# One-time, idempotent VPS installer for the CD updating/maintenance page on aaPanel Nginx.
# Safely backs up modified vhosts, validates with `nginx -t`, and rolls back on failure.
set -euo pipefail

APP="${APP_ROOT:-/www/wwwroot/cashier.mo7i.cloud}"
NGINX_CONF_DIR="${NGINX_CONF_DIR:-/www/server/nginx/conf}"
NGINX_HTML_DIR="${NGINX_HTML_DIR:-/www/server/nginx/html}"
VHOST_DIR="${VHOST_DIR:-/www/server/panel/vhost/nginx}"
INCLUDE_LINE="    include ${NGINX_CONF_DIR}/mo7i_cashier_maintenance.conf;"

if [ ! -f "${APP}/deploy/maintenance/updating.html" ] || [ ! -f "${APP}/deploy/nginx/mo7i_cashier_maintenance.conf" ]; then
  echo "[maint-setup] ERROR: maintenance source files not found under ${APP}/deploy/"
  exit 1
fi

mkdir -p "$NGINX_HTML_DIR" "$NGINX_CONF_DIR"

cp -f "${APP}/deploy/maintenance/updating.html" "${NGINX_HTML_DIR}/mo7i_updating.html.tmp"
mv -f "${NGINX_HTML_DIR}/mo7i_updating.html.tmp" "${NGINX_HTML_DIR}/mo7i_updating.html"
chmod 644 "${NGINX_HTML_DIR}/mo7i_updating.html"

if [ -f "${APP}/deploy/maintenance/updating.json" ]; then
  cp -f "${APP}/deploy/maintenance/updating.json" "${NGINX_HTML_DIR}/mo7i_updating.json.tmp"
  mv -f "${NGINX_HTML_DIR}/mo7i_updating.json.tmp" "${NGINX_HTML_DIR}/mo7i_updating.json"
  chmod 644 "${NGINX_HTML_DIR}/mo7i_updating.json"
fi

cp -f "${APP}/deploy/nginx/mo7i_cashier_maintenance.conf" "${NGINX_CONF_DIR}/mo7i_cashier_maintenance.conf.tmp"
mv -f "${NGINX_CONF_DIR}/mo7i_cashier_maintenance.conf.tmp" "${NGINX_CONF_DIR}/mo7i_cashier_maintenance.conf"
chmod 644 "${NGINX_CONF_DIR}/mo7i_cashier_maintenance.conf"

BACKUPS=()
VHOSTS=(
  "${VHOST_DIR}/cashier.muqtaren.com.conf"
  "${VHOST_DIR}/demo.muqtaren.com.conf"
  "${VHOST_DIR}/wildcard.muqtaren.com.conf"
  "${VHOST_DIR}/node_cashier.muqtaren.com.conf"
)

rollback() {
  echo "[maint-setup] ERROR: nginx -t failed — rolling back modified vhosts"
  for entry in "${BACKUPS[@]}"; do
    orig="${entry%%|*}"
    bak="${entry##*|}"
    if [ -f "$bak" ]; then
      mv -f "$bak" "$orig"
    fi
  done
}

UPDATED=0
for vhost in "${VHOSTS[@]}"; do
  [ -f "$vhost" ] || continue
  if grep -q "mo7i_cashier_maintenance.conf" "$vhost"; then
    echo "[maint-setup] already included in $(basename "$vhost")"
    continue
  fi

  bak="${vhost}.bak.$(date +%Y%m%d%H%M%S)"
  cp -a "$vhost" "$bak"
  BACKUPS+=("${vhost}|${bak}")

  # Insert immediately before the first `location /` or closing brace inside server {}
  python3 - "$vhost" "$INCLUDE_LINE" <<'PYEOF'
import sys

path, include_line = sys.argv[1], sys.argv[2]
with open(path, "r", encoding="utf-8") as f:
    content = f.read()

marker = "mo7i_cashier_api_proxy.conf;"
if marker in content:
    idx = content.index(marker) + len(marker)
    new_content = content[:idx] + "\n" + include_line + content[idx:]
elif "location / " in content:
    idx = content.index("location / ")
    new_content = content[:idx] + include_line + "\n\n    " + content[idx:]
elif "location /{" in content:
    idx = content.index("location /{")
    new_content = content[:idx] + include_line + "\n\n    " + content[idx:]
else:
    raise SystemExit(f"Could not find safe insertion point in {path}")

with open(path, "w", encoding="utf-8") as f:
    f.write(new_content)
PYEOF

  echo "[maint-setup] injected include into $(basename "$vhost")"
  UPDATED=$((UPDATED + 1))
done

if command -v nginx >/dev/null 2>&1; then
  if ! nginx -t; then
    rollback
    exit 1
  fi
  nginx -s reload || /etc/init.d/nginx reload || true
  echo "[maint-setup] nginx validated and reloaded (updated vhosts: ${UPDATED})"
else
  echo "[maint-setup] WARNING: nginx binary not found — files installed, please validate and reload Nginx manually"
fi
