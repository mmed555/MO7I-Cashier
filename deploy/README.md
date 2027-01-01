# Deploy — aaPanel VPS (`187.126.11.41`)

## Target Production Stack (ADR 0031)

| Item | Value |
|---|---|
| Host | `187.126.11.41` (Ubuntu 26.04 LTS + aaPanel) |
| Platform Host | https://cashier.muqtaren.com (also apex/`www` muqtaren.com) |
| Tenant Storefront Host | https://{slug}.muqtaren.com (wildcard DNS already on Hostinger) |
| App path | `/www/wwwroot/cashier.mo7i.cloud` |
| Web (Next.js 16) | `127.0.0.1:3100` via PM2 `mo7i-cashier-web` |
| API (Laravel 13) | `127.0.0.1:8101` via **Nginx + PHP-FPM 8.4** (`unix:/tmp/php-cgi-84.sock`, `OPcache` 192M, `memory_limit=256M`, `www:www`) |
| Public API & Storage Routing | Public Nginx vhosts include `/www/server/nginx/conf/mo7i_cashier_api_proxy.conf` to route `/api/*` and `/storage/*` directly to `127.0.0.1:8101` (bypassing Next.js) |
| Database | **PostgreSQL 18.7** `mo7i_cashier` (`127.0.0.1:5432`, user `mo7i_cashier`, `pdo_pgsql` + `pg_dump` backups) |
| Cache / Session / Queue | **Redis 7.2** (`127.0.0.1:6379`, `phpredis`, `REDIS_PREFIX=mo7i_cashier_`, `REDIS_DB=2`, `REDIS_CACHE_DB=3`, `maxmemory=512mb`) |
| Queue Worker | PM2 `mo7i-cashier-queue` (`runuser -u www -- /www/server/php/84/bin/php artisan queue:work redis ...`) |
| Scheduler (Cron) | `/etc/cron.d/mo7i-cashier-scheduler` (every minute as `www` → `php artisan schedule:run`) |
| TLS | Let's Encrypt via `certbot` (auto-renew) |

## VPS Config Files

- Internal Laravel API vhost: `/www/server/panel/vhost/nginx/internal_mo7i_cashier_api.conf` (`127.0.0.1:8101`, static `/storage/` served directly by Nginx)
- Public Nginx API/Storage proxy snippet: `/www/server/nginx/conf/mo7i_cashier_api_proxy.conf` (included in `cashier.muqtaren.com.conf`, `demo.muqtaren.com.conf`, `wildcard.muqtaren.com.conf`, `node_cashier.muqtaren.com.conf`)
- PHP 8.4 extensions enabled: `pdo_pgsql`, `pgsql`, `redis` (`phpredis`), `Zend OPcache`
- Scheduler cron: `/etc/cron.d/mo7i-cashier-scheduler`

> **Important:** Never reintroduce `php artisan serve` (`mo7i-cashier-api`) into PM2. Port `127.0.0.1:8101` is owned by Nginx + PHP-FPM 8.4.

## DNS

`cashier.muqtaren.com` → `187.126.11.41` (A record)

## Continuous Deployment

GitHub Actions workflow: `.github/workflows/deploy.yml`

On every push to `main` (or manual **Actions → Deploy to aaPanel VPS → Run workflow**):

1. Rsync the repo to the VPS app path (preserves `apps/backend/.env`, web env files, and `storage/app/`)
2. Run `deploy/deploy.sh`:
   - `composer install`, `php artisan migrate --force`, cache rebuild, and `php artisan queue:restart`
   - Next.js build (`next build --webpack`; webpack is required on the VPS due to Next 16 Turbopack `next/font/google` resolution)
   - `chown -R www:www apps/backend/storage apps/backend/bootstrap/cache`
   - `/etc/init.d/php-fpm-84 reload` (flushes OPcache)
   - `pm2 startOrReload` for `mo7i-cashier-web` and `mo7i-cashier-queue`
3. Smoke-check `https://cashier.muqtaren.com/super-admin` and `/api/super-admin/system-health`

Required repository secrets:

- `DEPLOY_HOST` = `187.126.11.41`
- `DEPLOY_USER` = `deploy` (recommended least-privilege user — see **Least-Privilege Hardening** below; `root` is deprecated and emits a warning)
- `DEPLOY_SSH_KEY` = deploy private key (authorized for `DEPLOY_USER` on the VPS)

## Least-Privilege Hardening (MO7I-SEC-015)

`deploy/ecosystem.config.cjs` and `deploy/deploy.sh` drop privileges away from `root`:

- **`mo7i-cashier-web`** (Next.js) defaults to `WEB_USER=www` (already exists on aaPanel VPS, matching `mo7i-cashier-queue`) so existing servers do not break on deploy. For stronger isolation between Laravel and Next.js, create a dedicated `mo7i-web` user and pass `WEB_USER=mo7i-web`.
- **`mo7i-cashier-queue`** (Laravel queue) and Artisan deploy steps run as `APP_USER=www`.
- **`deploy/deploy.sh`** supports a non-root `deploy` user via scoped `sudo -n` and warns when executed as `root` (set `ALLOW_ROOT_DEPLOY=0` once migration is complete).

### One-time VPS user setup (manual operator step)

```bash
# 1. Optional dedicated Next.js runtime user (skip if keeping WEB_USER=www)
sudo useradd --system --no-create-home --shell /usr/sbin/nologin mo7i-web

# 2. Dedicated non-root deployment user
sudo useradd --create-home --shell /bin/bash deploy
sudo mkdir -p /home/deploy/.ssh && sudo chmod 700 /home/deploy/.ssh
# Add the CI public key to /home/deploy/.ssh/authorized_keys (chmod 600, owned by deploy:deploy)

# 3. Grant app directory ownership to deploy (keep .env restricted to deploy:www 0640)
sudo chown -R deploy:deploy /www/wwwroot/cashier.mo7i.cloud
sudo chown -R www:www /www/wwwroot/cashier.mo7i.cloud/apps/backend/storage \
  /www/wwwroot/cashier.mo7i.cloud/apps/backend/bootstrap/cache
sudo chown deploy:www /www/wwwroot/cashier.mo7i.cloud/apps/backend/.env
sudo chmod 0640 /www/wwwroot/cashier.mo7i.cloud/apps/backend/.env
```

Create `/etc/sudoers.d/mo7i-deploy` (mode `0440`, validate with `sudo visudo -cf /etc/sudoers.d/mo7i-deploy`):

```sudoers
deploy ALL=(root) NOPASSWD: /etc/init.d/php-fpm-84 reload
deploy ALL=(root) NOPASSWD: /usr/bin/chown -R www\:www /www/wwwroot/cashier.mo7i.cloud/apps/backend/storage /www/wwwroot/cashier.mo7i.cloud/apps/backend/bootstrap/cache
deploy ALL=(root) NOPASSWD: /usr/bin/chown -R www\:www /www/wwwroot/cashier.mo7i.cloud/apps/web/.next/cache
deploy ALL=(root) NOPASSWD: /usr/bin/chown -R mo7i-web\:mo7i-web /www/wwwroot/cashier.mo7i.cloud/apps/web/.next/cache
deploy ALL=(root) NOPASSWD: /usr/bin/install -m 0644 /www/wwwroot/cashier.mo7i.cloud/deploy/maintenance/updating.html /www/server/nginx/html/mo7i_updating.html.tmp
deploy ALL=(root) NOPASSWD: /usr/bin/mv -f /www/server/nginx/html/mo7i_updating.html.tmp /www/server/nginx/html/mo7i_updating.html
deploy ALL=(root) NOPASSWD: /usr/bin/install -m 0644 /www/wwwroot/cashier.mo7i.cloud/deploy/maintenance/updating.json /www/server/nginx/html/mo7i_updating.json.tmp
deploy ALL=(root) NOPASSWD: /usr/bin/mv -f /www/server/nginx/html/mo7i_updating.json.tmp /www/server/nginx/html/mo7i_updating.json
deploy ALL=(root) NOPASSWD: /usr/bin/install -m 0644 /www/wwwroot/cashier.mo7i.cloud/deploy/nginx/mo7i_cashier_maintenance.conf /www/server/nginx/conf/mo7i_cashier_maintenance.conf.tmp
deploy ALL=(root) NOPASSWD: /usr/bin/mv -f /www/server/nginx/conf/mo7i_cashier_maintenance.conf.tmp /www/server/nginx/conf/mo7i_cashier_maintenance.conf
deploy ALL=(www) NOPASSWD: /usr/bin/env APP_ENV=production /www/server/php/84/bin/php artisan queue\:work *
deploy ALL=(www) NOPASSWD: /www/server/php/84/bin/php artisan *
```

Migrate PM2 off `root` and verify no app process runs as UID 0:

```bash
# On the VPS (one-time cutover)
sudo pm2 delete mo7i-cashier-web mo7i-cashier-queue || true
sudo -u deploy -H bash -lc 'ALLOW_ROOT_DEPLOY=0 WEB_USER=www bash /www/wwwroot/cashier.mo7i.cloud/deploy/deploy.sh'
ps -ef | grep -E 'next-server|next start|queue:work'
# Confirm UID column is NOT root
```

### Isolate `releases.muqtaren.com` (Desktop/Mobile Update Origin)

Do **not** keep `releases.muqtaren.com` on the same application VPS long-term. Move desktop/mobile update artifacts and signed `update.json` manifests to dedicated static object storage behind a CDN (e.g., **Cloudflare R2** or **AWS S3 + CloudFront**) with:

- Read-only public distribution for `/android/*` and `/windows/*`
- Separate write-only API token scoped solely to the releases bucket (never stored on the application VPS)
- Offline Ed25519 manifest signing + Windows Authenticode signing (`MO7I-SEC-029`)

## Manual deploy

```bash
ssh deploy@187.126.11.41 'ALLOW_ROOT_DEPLOY=0 bash /www/wwwroot/cashier.mo7i.cloud/deploy/deploy.sh'
```

## Seeded login (first release)

| Role | Email | Password |
|---|---|---|
| Super Admin | `admin@casher.app` | `admin123456` |
| Store Manager | `manager@casher.app` | `manager123456` |
| Cashier | `cashier@casher.app` | `cashier123456` |

## PDF Printing Engine (Gotenberg + TCPDF Fallback)

Start Gotenberg on localhost (bound to `127.0.0.1:3001` only):

```bash
docker compose -f /www/wwwroot/cashier.mo7i.cloud/deploy/gotenberg-compose.yml up -d
```

Set in `apps/backend/.env` (optional — `auto` automatically falls back to TCPDF 6.11 when Gotenberg is unreachable):

```env
PDF_DRIVER=auto
PDF_FALLBACK_ENABLED=true
GOTENBERG_URL=http://127.0.0.1:3001
GOTENBERG_TIMEOUT=15
```

## CD Updating / Maintenance Page ("جاري التحديث")

During deployments, `deploy/deploy.sh`:
1. Atomically syncs `deploy/maintenance/updating.html` → `/www/server/nginx/html/mo7i_updating.html`
2. Atomically syncs `deploy/nginx/mo7i_cashier_maintenance.conf` → `/www/server/nginx/conf/mo7i_cashier_maintenance.conf`
3. Creates `.deploy_maintenance` while migrating, building, and reloading PM2 (always cleared via `trap EXIT`)
4. Removes `.deploy_maintenance` before running health checks

One-time activation on the aaPanel VPS (backs up vhosts, runs `nginx -t`, rolls back automatically on failure):

```bash
ssh root@187.126.11.41 'bash /www/wwwroot/cashier.mo7i.cloud/deploy/setup-maintenance-page.sh'
```

The updating page is self-contained (zero external assets/CDN), respects `prefers-reduced-motion`, returns JSON `503` for `/api/*`, skips `/up`, and auto-reloads the browser once the server is healthy again.
