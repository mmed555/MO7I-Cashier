# Spec: SaaS Multi-Tenant & Multi-Platform Architecture

## Problem Statement

The existing cashier and ERP system is structured as a standard fullstack application with a coupled frontend and backend. To scale as a commercial SaaS product and support diverse retail environments, the platform must serve thousands of tenants from a single cloud infrastructure, provide subdomains and custom domains, operate offline on desktop terminals with direct receipt printer/drawer hardware control, and offer mobile applications for customers and merchants on iOS and Android.

## Solution

Restructure MUQTAREN Cashier into a Turborepo monorepo architecture:
- **Cloud SaaS Core**: Laravel 11 API enforcing strict row-level multi-tenancy with PostgreSQL and automated webhook-driven subscription provisioning.
- **Web App**: Next.js 16 application delivering tenant storefronts and tenant ERP/POS dashboards via wildcard subdomain and custom domain routing.
- **Desktop POS**: Lightweight Tauri application (Rust + WebView) running the POS interface locally with an embedded SQLite offline event queue (`SyncQueue`) and native ESC/POS thermal printing.
- **Mobile Client**: Expo React Native application offering role-based navigation for customer ordering and mobile merchant checkout.
- **Shared Packages**: Unified TypeScript types, validation schemas, and REST client libraries ensuring zero divergence across all platforms.

## User Stories

1. As a new merchant, I want to register and subscribe online, so that my isolated store and POS environment is provisioned immediately with a custom subdomain.
2. As a platform operator (SuperAdmin), I want to create and manage subscription tiers, so that I can set limits on products, employees, branches, and POS terminals.
3. As a platform operator, I want automated recurring billing with payment failure handling, so that overdue accounts receive warnings and are suspended after a grace period without manual intervention.
4. As a tenant customer, I want to visit `store.casher.app` or the merchant's custom domain, so that I can browse products, add items to cart, and checkout seamlessly.
5. As a tenant cashier, I want to open the desktop POS app on Windows or macOS, so that I can scan products, create invoices, and handle payments even when the internet is completely disconnected.
6. As a tenant cashier, I want the desktop app to print receipts and kick open the cash drawer immediately upon payment, without showing OS print dialogs.
7. As a tenant manager, I want offline transactions to sync automatically to the cloud when internet returns, so that centralized financial reports stay accurate.
8. As a tenant manager, I want offline sales to be accepted optimistically even if stock was depleted online, so that in-store transactions are never lost.
9. As a delivery driver or mobile cashier, I want to use the Android or iOS app, so that I can process orders and take payments on the go.
10. As a store customer, I want to track my orders and loyalty points on mobile, so that I stay engaged with the store.

## Implementation Decisions

- **Multi-Tenancy**: Single PostgreSQL database with `tenant_id` on all tenant-owned entities. Global Eloquent scope (`TenantScope`) and Postgres Row-Level Security (RLS) enforce isolation.
- **Routing**: Next.js Middleware inspects the incoming Host header. Wildcard subdomains (`{tenant}.casher.app`) and custom domains mapped via CNAME are rewritten to tenant-scoped route groups.
- **Authentication**: Laravel Sanctum personal access tokens (Bearer tokens). Stored securely in platform keychains on desktop (via Tauri), SecureStore on mobile (Expo), and HttpOnly cookies on web.
- **Desktop Engine**: Tauri (Rust + WebView) wrapping the React POS interface. Rust plugins communicate with USB/Serial/Network thermal printers (`serialport` / raw TCP) and local SQLite.
- **Mobile Engine**: Single Expo application in `apps/mobile` providing role-based switching between Customer Storefront mode and Merchant POS mode.
- **Offline Sync Engine**: Local SQLite append-only event queue (`SyncQueue`). Transactions assign client UUIDs and sync to idempotent Laravel API endpoints.
- **Monorepo Layout**: Turborepo managing:
  - `apps/backend`: Laravel 11 REST API.
  - `apps/web`: Next.js 16 Web & Storefront & Dashboards.
  - `apps/desktop`: Tauri desktop client.
  - `apps/mobile`: Expo React Native mobile client.
  - `packages/shared-types`: Canonical DTOs and TypeScript interfaces.
  - `packages/api-client`: Unified fetch client and React Query hooks.
  - `packages/sync-engine`: SQLite sync protocol common to desktop and mobile.

## Testing Decisions

- **Testing Seam**: The highest-level architectural seam is the unified HTTP/REST API boundary and the `SyncEngine` event contract.
- **Backend Tests**: Laravel Pest / PHPUnit feature tests asserting multi-tenant isolation, ensuring queries without valid tenant scope return 403 or zero records.
- **Sync Engine Tests**: Deterministic unit tests simulating offline event accumulation and idempotent replaying under network failure.
- **Web & Storefront Tests**: Playwright end-to-end tests verifying subdomain routing and checkout flows.
- **Mobile & Desktop Smoke Tests**: Automated builds validating binary packaging and type conformance across all packages.

## Out of Scope

- Multi-region database replication (single primary cloud database is sufficient for current scale).
- Native custom iOS Swift / Android Kotlin code (pure Expo managed workflow is used).
- Electron desktop builds (Tauri is the exclusive desktop runtime).

## Further Notes

- Existing single-app code in `frontend/` and `backend/` will be migrated into `apps/web` and `apps/backend` without modifying business logic in a way that risks regressions.
