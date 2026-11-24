# Spec: Production SuperAdmin Control Plane

## Problem Statement

The current `SuperAdmin` control plane exposes central platform routes without `auth:sanctum` or role verification, issues mocked `'sanctum_mock_token'` credentials through `SanctumShim`, lacks a unified `Tenant` provisioning pipeline, reports randomized `SystemHealth` and hardcoded SaaS revenue metrics, disconnects `SubscriptionPlan` limits (`PlanLimit`) and `SystemPage` gating from runtime enforcement, and leaves most `/super-admin/*` frontend actions as non-functional stubs. Meanwhile, `SyncQueue` and `apps/desktop` lack `RegisteredDevice` fingerprinting, `KillSwitch` revocation handling, and consistent wire-format contracts.

## Solution

Deliver a hardened, end-to-end `SuperAdmin` operations platform across Laravel (`apps/backend`), Next.js (`apps/web`), `packages/sync-engine`, and Tauri Desktop (`apps/desktop`):

- **Platform Security & Governance:** Real `laravel/sanctum` authentication, scoped `PlatformStaff` roles (`owner`, `support`, `billing`), 2FA OTP dispatch, central `AuditLog`, `EnsureSuperAdmin` route protection, and strict `IdentifyTenant` / `TenantScope` isolation.
- **Tenant Lifecycle, Impersonation & KillSwitch:** Unified transactional `TenantProvisioningService`, self-destructing `Demo` tenants, timed audited `ImpersonationSession` with a persistent UI banner, and immediate multi-layer `KillSwitch` revocation across Sanctum tokens and edge terminals.
- **Plans, Quotas, Devices & Domains:** Reconciled `SubscriptionPlan` schema and seeder, runtime `QuotaGuardService` enforcing `PlanLimit` and `TenantOverride` exceptions, `RegisteredDevice` seat binding and hardware fingerprinting, and custom domain `CNAME` verification.
- **Billing & Real SaaS Telemetry:** `PlatformInvoice` ledger unifying Stripe, Paymob, and manual activations/renewals, driving real MRR, ARR, Churn, and renewal alerts.
- **Operations, CMS & Unified UI:** Real `SystemHealth` metrics (DB, Queue, Scheduler heartbeat, Disk/RAM), secret-redacted Error Logs, automated `platform:backup` history, feature-gated `SystemPage` + `PageGuard`, two-way Feedback Board, secret-masked `SystemSetting` groups isolated from `ThemeEngine`, and a unified authenticated `/super-admin` Next.js workspace.

## User Stories

1. As `PlatformStaff` (`owner`), I want central platform routes protected by real `laravel/sanctum` tokens, `EnsureSuperAdmin`, and scoped role checks, so that unauthorized users or tenant accounts cannot access global platform controls.
2. As `PlatformStaff` (`owner`), I want every sensitive platform mutation recorded in `AuditLog` with actor, role, target, metadata, and IP address, so that all administrative changes are traceable.
3. As `PlatformStaff` (`owner`), I want 2FA OTP codes actually dispatched on login and optionally enforced for `owner` accounts, so that compromised passwords cannot unlock the control plane.
4. As `PlatformStaff`, I want creating a `Tenant` manually, via `ProvisioningWebhook`, or as a `Demo` account to provision the owner user, default branch, warehouse, safe, and role permissions atomically, so that every store boots ready for POS and storefront use.
5. As `PlatformStaff`, I want `Demo` tenants to automatically expire and suspend after their configured window, so that trial environments do not stay active indefinitely.
6. As `PlatformStaff` (`owner` or `support`), I want to launch a time-bounded, audited `ImpersonationSession` into a `Tenant` with a visible banner and one-click exit, so that I can diagnose issues safely without knowing owner passwords.
7. As `PlatformStaff` (`owner`), I want to trigger a `KillSwitch` on a `Tenant`, `User`, or `RegisteredDevice` that purges Sanctum tokens immediately and stops desktop `SyncClient` auto-sync, so that suspended or compromised endpoints lock out right away.
8. As `PlatformStaff` (`billing` or `owner`), I want to manage `SubscriptionPlan` tiers with explicit `PlanLimit` quotas (`max_employees`, `max_branches`, `max_products`, `max_warehouses`, `max_invoices`, `max_devices`) and grant time-bounded `TenantOverride` exceptions, so that pricing tiers and custom enterprise deals are enforced at runtime.
9. As `PlatformStaff` (`support` or `owner`), I want to inspect, approve, or revoke `RegisteredDevice` terminals per `Tenant` and verify custom domain `CNAME` records, so that device seat limits and custom domains are governed centrally.
10. As `PlatformStaff` (`billing` or `owner`), I want a unified `PlatformInvoice` ledger recording Stripe, Paymob, and manual bank/cash activations and computing real MRR, ARR, Churn, and renewal alerts, so that financial metrics match actual subscription revenue.
11. As `PlatformStaff` (`support` or `owner`), I want live `SystemHealth` metrics (database latency, queue/failed jobs with retry/flush controls, scheduler heartbeat, disk, memory), filtered cross-tenant Error Logs with secret redaction, and scheduled `platform:backup` snapshots, so that production issues can be diagnosed and recovered without SSH access.
12. As `PlatformStaff`, I want `SystemPage` statuses (`active`, `maintenance`, `disabled`, `coming_soon`) and `required_feature` flags enforced by `PageGuard`, two-way replies on the Feedback Board, and payment/SMTP/WhatsApp settings isolated from `ThemeEngine`, so that rollout, support, and branding operate cleanly.

## Implementation Decisions

- **Authentication & Authorization Boundary:** Remove `SanctumShim` and install `laravel/sanctum` with `personal_access_tokens`. `PlatformStaff` is modeled via `users.user_type = 'super_admin'` and `users.platform_role` (`owner | support | billing`), enforced by `EnsureSuperAdmin` middleware and optional role parameter checks (`platform.role:...`). Fix `OtpVerification` mass-assignment and wire a notification dispatcher abstraction for email/log/WhatsApp OTP delivery.
- **Tenant Isolation & Header Integrity:** `IdentifyTenant` must never trust an unauthenticated `X-Tenant-ID` header on authenticated tenant routes; authenticated users are cross-checked against `$user->tenant_id` unless holding an active `ImpersonationSession` token. Remove hardcoded `tenant_id = 1` fallbacks in `ProductController` and `SyncController`.
- **Sync & Desktop Contract:** Align `packages/shared-types`, `packages/sync-engine`, `SyncController`, and `apps/desktop` on one verified batch payload contract, protect `/api/sync/batch` with `auth:sanctum` and `RegisteredDevice` lookup, keep transient queue errors retryable instead of permanently stuck in `'failed'`, stop `startAutoSync` on `401`/`402`/`403` revocation codes (`KILL_SWITCH_ACTIVE`, `DEVICE_REVOKED`, `TENANT_INACTIVE`, `SUBSCRIPTION_EXPIRED`), and expose Tauri hardware fingerprint / token clearing commands.
- **Tenant Provisioning & Lifecycle:** Centralize tenant bootstrapping in `TenantProvisioningService` inside a database transaction syncing both `slug` and `subdomain` plus `plan_id` and `subscription_plan`. Track `is_demo` and `demo_expires_at` on `tenants` and enforce expiration inside `tenants:check-subscriptions` scheduled via `routes/console.php`.
- **Impersonation & KillSwitch:** Store `impersonation_sessions` (30-minute TTL, audited start/end, scoped Sanctum ability `['impersonation']`) and `kill_switches` (`global`, `tenant`, `user`, `device` scopes). Activating a `KillSwitch` revokes matching `personal_access_tokens` immediately.
- **Plans, Quotas & Overrides:** Reconcile `tenants.plan_id` foreign key to `subscription_plans.id`, add `slug`, `currency`, `trial_days`, `max_products`, `max_warehouses`, `max_devices`, `sort_order`, seed default tiers (`starter`, `growth`, `enterprise`), and evaluate `TenantOverride` records ahead of plan defaults in `QuotaGuardService`.
- **Billing & Telemetry:** Add `platform_invoices` table, verify Stripe/Paymob webhook signatures in `BillingWebhookController`, support manual bank/cash payment recording, and aggregate real MRR, ARR, Churn, and expiring renewals in `AnalyticsController`.
- **Operations & CMS:** Replace randomized `SystemHealthController` metrics with real DB ping, queue/failed job inspection + retry/flush actions, scheduler heartbeat cache key, disk/memory telemetry, secret-redacted log viewer, and `platform:backup` (`pg_dump` / SQLite snapshot) registry. Add `required_feature` to `system_pages`, `BelongsToTenant` and two-way replies/upvotes to `CustomerFeedback`, and grouped encrypted secrets to `SystemSetting` separated from `ThemeEngine`.
- **Next.js `/super-admin` Client & UI:** Remove hardcoded login defaults, verify session state against `/api/auth/me`, route all API calls through a unified `apiFetch` / `super-admin-api` layer, render a persistent `ImpersonationBanner` inside `/admin/layout.tsx`, and wire every action button across `/super-admin/*`.

## Testing Decisions

- **Testing Seams:**
  - Backend HTTP/API seam: Laravel PHPUnit feature tests against PostgreSQL (`testing` DB) exercising Sanctum auth, `EnsureSuperAdmin` role gates, `IdentifyTenant` isolation, `QuotaGuardService`, `KillSwitch` token revocation, `PlatformInvoice` metrics, and `SyncController` contracts.
  - Sync & Desktop TypeScript seam: Node `tsx` unit tests verifying queue retry/revocation behavior and desktop bridge payloads.
  - Web compile seam: `npm run typecheck` across the monorepo and `npm --workspace=@mo7i/web run build`.
- **Test Rules:** Assert externally observable HTTP codes, database state, and contract outputs rather than private helper internals.

## Out of Scope

- Affiliate and referral program (`أدوات_النمو_والتسويق_للـ_SaaS.md`).
- Resellers and white-label wholesale portal.
- AI-powered Excel/CSV onboarding importer inside Tenant ERP.

## Further Notes

- Canonical domain terms follow [GLOSSARY.md](../GLOSSARY.md).
- Respect existing ADRs `0001`, `0006`, `0007`, and `0011`.
