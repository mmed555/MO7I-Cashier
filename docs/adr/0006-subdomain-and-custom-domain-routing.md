# 0006. Subdomain and Custom Domain Routing

Date: 2025-11-01 (updated 2026-12-06)

## Status
Accepted

## Context
MUQTARIN Cashier (MUQTAREN Cashier) serves SaaS landing, Tenant admin/POS, and public Storefronts from one Next.js deployment. Merchants are promised a public shop at `{slug}.muqtaren.com`, while operators and staff use `cashier.muqtaren.com` for landing, auth, SuperAdmin, and Tenant admin. Older routing docs described only `{tenant}.casher.app` / `admin.casher.app`, which left MUQTARIN Platform Host vs Tenant Storefront Host undefined and caused middleware to treat `{slug}.muqtaren.com` as a custom domain instead of a Tenant slug.

## Options Considered
1. **Primary public shape `{slug}.cashier.muqtaren.com`** — nests Storefront under the Platform Host label; conflicts with marketing copy (`yourstore.muqtaren.com`) and complicates reserved-label rules.
2. **Platform Host = `cashier.muqtaren.com` (+ apex/`www`); Tenant Storefront Host = `{slug}.muqtaren.com`** — matches Hostinger wildcard DNS, onboarding UI, and existing `x-tenant-slug` contract; keep `*.casher.app` / `*.mo7i-cashier.com` behavior.
3. **Per-Tenant custom domains only** — defer wildcards; rejects the promised Storefront URL until each merchant buys a CNAME.

## Decision
1. **Platform Host**: `cashier.muqtaren.com`, `muqtaren.com`, and `www.muqtaren.com` (plus configured `LANDING_DOMAINS`, and legacy `casher.app` / `mo7i-cashier.com` roots) serve SaaS landing, auth, SuperAdmin, and Tenant admin/POS. They must not resolve as Tenant slugs.
2. **Tenant Storefront Host**: `{slug}.muqtaren.com` where `slug` is not a reserved label (`cashier`, `www`, `api`, `admin`, `super-admin`, `app`, `landing`). Middleware sets `x-tenant-slug` from the left-most label (same contract as `{slug}.casher.app` / `{slug}.mo7i-cashier.com`).
3. **Legacy hosts**: Keep `*.casher.app` and `*.mo7i-cashier.com` Tenant and Platform behavior intact.
4. **Custom domains**: Unrecognized non-platform hosts still set `x-tenant-custom-domain` for the existing CNAME mapping path (follow-on product work).
5. **Demo mapping**: Explicit demo/store hosts (`demo.muqtaren.com`, `STORE_DOMAINS`, `/store` on a Platform Host) bind to `DEMO_TENANT_SLUG` without consuming arbitrary slug space.
6. **`/store` path**: Platform Host `/store` (and `/demo`, `/demo-store`) must stay on the public host and set demo Tenant context; they must not rewrite to the Next.js bind address (`localhost:3100`).

## Consequences
- New Tenants get a Storefront URL at `{slug}.muqtaren.com` once wildcard TLS and nginx Host passthrough are in place (operator infra; out of band for app code).
- Glossary and deploy templates document Platform Host vs Tenant Storefront Host so agents do not hard-code casher.app-only rules.
- Reserved labels protect platform routes; unknown/suspended Tenant handling remains a Storefront/API concern after slug extraction.
