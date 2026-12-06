# Deploy — aaPanel VPS (`187.126.11.41`)

## Target

| Item | Value |
|---|---|
| Host | `187.126.11.41` (aaPanel) |
| Platform Host | https://cashier.muqtaren.com (also apex/`www` muqtaren.com) |
| Tenant Storefront Host | https://{slug}.muqtaren.com (wildcard DNS already on Hostinger) |
| App path | `/www/wwwroot/cashier.mo7i.cloud` |
| Web (Next.js) | `127.0.0.1:3100` via PM2 `mo7i-cashier-web` |
| API (Laravel) | `127.0.0.1:8101` via PM2 `mo7i-cashier-api` |
| Database | MySQL `mo7i_cashier` |
| TLS | Let's Encrypt via `certbot` (auto-renew) |

## DNS

`cashier.muqtaren.com` → `187.126.11.41` (A record)

## Continuous Deployment

GitHub Actions workflow: `.github/workflows/deploy.yml`  
(PR: https://github.com/mmed555/MO7I-Cashier/pull/68 — activates after merge to `main`)

On every push to `main` (or manual **Actions → Deploy to aaPanel VPS → Run workflow**):

1. Rsync the repo to the VPS app path (preserves `apps/backend/.env` and web env files)
2. Run `deploy/deploy.sh` (composer, migrate, Next build via `next build --webpack`, PM2 reload). Webpack is required on the VPS: Next 16 Turbopack fails resolving `next/font/google` (`@vercel/turbopack-next/internal/font/google/font`).
3. Smoke-check `https://cashier.muqtaren.com/super-admin`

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
