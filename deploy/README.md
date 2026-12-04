# Deploy — aaPanel VPS (`187.126.11.41`)

## Target

| Item | Value |
|---|---|
| Host | `187.126.11.41` (aaPanel) |
| Public domain | https://cashier.muqtaren.com |
| App path | `/www/wwwroot/cashier.mo7i.cloud` |
| Web (Next.js) | `127.0.0.1:3100` via PM2 `mo7i-cashier-web` |
| API (Laravel) | `127.0.0.1:8101` via PM2 `mo7i-cashier-api` |
| Database | MySQL `mo7i_cashier` |
| TLS | Let's Encrypt via `certbot` (auto-renew) |

## DNS

`cashier.muqtaren.com` → `187.126.11.41` (A record)

## Continuous Deployment

GitHub Actions workflow: `.github/workflows/deploy.yml`

On every push to `main` (or manual `workflow_dispatch`):

1. Rsync the repo to the VPS app path
2. Run `deploy/deploy.sh` (composer, migrate, Next build, PM2 reload)

Required repository secrets:

- `DEPLOY_HOST`
- `DEPLOY_USER`
- `DEPLOY_SSH_KEY`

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
