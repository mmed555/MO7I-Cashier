# ADR 0031: Production Runtime Stack — PostgreSQL 18, Nginx + PHP-FPM 8.4 + OPcache, and Redis

- **Status:** Accepted (Applied on production VPS `187.126.11.41`)
- **Date:** 2026-12-21

## Context

During production auditing of the aaPanel VPS (`187.126.11.41` / `cashier.muqtaren.com`), four structural bottlenecks and mismatches were identified:

1. **Database mismatch:** Production was running on MariaDB 11.8.6 (`DB_CONNECTION=mysql`), while the backend codebase, test suite, partial unique indexes, and Super-Admin backup command (`platform:backup` using `pg_dump`) were designed for PostgreSQL.
2. **Single-threaded API server:** Laravel API was running under PM2 via `php artisan serve --host=127.0.0.1 --port=8101` (PHP's single-threaded built-in development server) with **OPcache disabled**, causing concurrent requests to queue serially (~9.9 req/s, 1100ms p95 on `/api/public/plans`).
3. **Extra Node.js proxy hop:** Public Nginx vhosts proxied `/api/*` and `/storage/*` through Next.js (`127.0.0.1:3100`) before forwarding to Laravel (`127.0.0.1:8101`), even though `apps/web` has no `/api/*` route handlers and Laravel does not consume Next.js middleware headers (`x-tenant-slug`).
4. **Database-backed Cache/Session/Queue and missing background workers:** `CACHE_STORE`, `SESSION_DRIVER`, and `QUEUE_CONNECTION` all hit SQL (`database`) despite Redis 7.2 running locally on `127.0.0.1:6379`. Neither a `queue:work` daemon nor a `schedule:run` cron job was running (leaving `platform:scheduler_heartbeat`, hourly subscription checks, and daily backups inactive).

## Options Considered

1. **Keep MariaDB + `php artisan serve`:** Rejected — blocks Super-Admin backups, introduces dev/prod SQL drift, and bottlenecks concurrent POS/ERP traffic to single-threaded PHP execution.
2. **Laravel Octane (FrankenPHP / Swoole):** Deferred — adds stateful memory-leak risk across legacy controllers/services and extra binary maintenance on aaPanel; Nginx + PHP-FPM 8.4 is already native on the VPS with 15–150 workers.
3. **PostgreSQL 18 + Nginx + PHP-FPM 8.4 + OPcache + Redis + PM2 Queue Worker + Cron Scheduler:** Selected — aligns 100% with the codebase, eliminates all bottlenecks with battle-tested components, and preserves `127.0.0.1:8101` compatibility for Next.js SSR.

## Decision

1. **Database:** Install PostgreSQL 18.7 (`127.0.0.1:5432`) and PHP 8.4 `pdo_pgsql` / `pgsql`, run all Laravel migrations, migrate and verify 100% of production rows (115 tables, 0 row mismatches, 0 FK violations across 269 constraints), and switch `.env` to `DB_CONNECTION=pgsql`.
2. **API Runtime & Direct Nginx Routing:**
   - Enable `Zend OPcache` (`192MB`) and raise `memory_limit` to `256M` in PHP 8.4.
   - Serve Laravel API via Nginx (`/www/server/panel/vhost/nginx/internal_mo7i_cashier_api.conf`) + PHP-FPM 8.4 (`unix:/tmp/php-cgi-84.sock`) on `127.0.0.1:8101`, serving `/storage/*` statically from Nginx.
   - Include `/www/server/nginx/conf/mo7i_cashier_api_proxy.conf` in all public Cashier Nginx vhosts to route `/api/*` and `/storage/*` directly to `127.0.0.1:8101` (bypassing Next.js).
   - Remove `mo7i-cashier-api` (`php artisan serve`) from [`deploy/ecosystem.config.cjs`](../../deploy/ecosystem.config.cjs) and add `/etc/init.d/php-fpm-84 reload` to [`deploy/deploy.sh`](../../deploy/deploy.sh).
3. **Redis & Background Workers:**
   - Install `phpredis` (`redis.so`) for PHP 8.4 and set Redis `maxmemory 512mb` (`noeviction`).
   - Configure isolated Redis namespaces in `.env`: `REDIS_PREFIX=mo7i_cashier_`, `REDIS_DB=2` (default/queue/locks), `REDIS_CACHE_DB=3` (cache), with `CACHE_STORE=redis`, `SESSION_DRIVER=redis`, `QUEUE_CONNECTION=redis`.
   - Run `mo7i-cashier-queue` via PM2 as user `www` (`queue:work redis`) and trigger `php artisan queue:restart` in `deploy/deploy.sh`.
   - Install `/etc/cron.d/mo7i-cashier-scheduler` to execute `php artisan schedule:run` every minute as `www`.

## Measured Impact (Production Benchmark on `/api/public/plans`, `c=10`, `n=30`)

| Metric | Before (`artisan serve` + no OPcache + Next proxy) | After (Nginx + PHP-FPM 8.4 + OPcache + Direct Proxy + Redis) | Improvement |
|---|---|---|---|
| Public HTTPS Throughput | `9.9 req/s` | `119.0 req/s` | **12.0×** |
| Public HTTPS Avg Latency | `649.1 ms` | `65.9 ms` | **9.8× faster** |
| Public HTTPS p95 Latency | `1100.3 ms` | `86.5 ms` | **12.7× faster** |
| Internal `:8101` Throughput | `12.3 req/s` | `114.0 req/s` | **9.3×** |
| `/storage/*` asset latency | Proxied via Next.js + PHP | `5.1 ms` HTTPS (`0.97 ms` internal) | Direct Nginx static |

## Consequences

- Future AI agents and developers **must not** re-add `php artisan serve` to PM2 or deploy scripts.
- Future AI agents **must not** add Next.js App Router `/api/*` endpoints without adjusting public Nginx routing, and Laravel API routes must remain independent of Next.js middleware headers.
- All migrations and raw SQL queries target **PostgreSQL** first (with SQLite compatibility for local/CI tests).
- Never execute global Redis `FLUSHALL` on the shared VPS Redis instance; always respect `REDIS_PREFIX=mo7i_cashier_` and DBs `2`/`3`.
- Deployments must reload `php-fpm-84` and call `php artisan queue:restart` so OPcache and queue workers pick up new code immediately.
