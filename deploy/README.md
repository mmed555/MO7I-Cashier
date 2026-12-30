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

Required repository secrets (already configured):

- `DEPLOY_HOST` = `187.126.11.41`
- `DEPLOY_USER` = `root`
- `DEPLOY_SSH_KEY` = deploy private key (authorized on the VPS)

## Manual deploy

```bash
ssh root@187.126.11.41 'bash /www/wwwroot/cashier.mo7i.cloud/deploy/deploy.sh'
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
