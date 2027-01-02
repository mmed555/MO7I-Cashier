# Integration & Production Release Blockers — Phase 8.5

## Hard Production Release Blocker

### B-1 — `MO7I-SEC-007` Open Half: `BillingWebhookController.php` (Protected File)
- **Status:** **OPEN (Partially Fixed — Production Release Blocker)**
- **Completed Half (in `integration/phase-8-critical-remediation`):** `StoreSettingsController::changePlan()` (`2b138ab`, tested by `BillingUpgradeSecurityTest` 3/3 on PG 16.16 after `556fe76`).
- **Open Half (UNTOUCHED per `AGENTS.md:133`):** `apps/backend/app/Http/Controllers/Api/BillingWebhookController.php` (`0` bytes changed vs `6198e4c`).
- **Why Production Cannot Ship Until Resolved:**
  1. Fail-open signature verification when secrets are empty (`! app()->isProduction()`).
  2. Paymob unsigned `$obj['order']['data']` metadata forgery (not covered by 20-field HMAC).
  3. Missing `payment_status === 'paid'`, amount, and currency validation against DB `SubscriptionPlan`.
  4. `invoice.payment_succeeded` and `provisionTenantFromPayment()` extend `subscription_expires_at` before checking `external_reference` idempotency.
- **6 Draft Patch Proposal Gaps That Must Be Addressed in Formal ADR (`docs/adr/0034-*`) Before Patching:**
  1. **Paymob Onboarding Regression:** Verified directly on PostgreSQL 16.16 that `public.platform_invoices.tenant_id` is **`NOT NULL`** and no Paymob checkout-initiation endpoint creates pending `PlatformInvoice` rows. Needs a server-side `pending_platform_checkouts` table (or nullable `tenant_id` migration) created before redirecting to Paymob/Stripe.
  2. **Paymob Signature Fallback:** Remove dual raw-body SHA-512 fallback unless explicitly proven required for a Paymob API mode.
  3. **Stripe `invoice.payment_succeeded` Replay:** Enforce atomic idempotency check before extending `subscription_expires_at`.
  4. **PostgreSQL Concurrency / Missing Unique Index:** Verified directly on PostgreSQL 16.16 that `platform_invoices.external_reference` only has a **non-unique** `btree` index (`platform_invoices_external_reference_index`); concurrent webhook deliveries race past `lockForUpdate()->exists()` when 0 rows exist. Requires `UNIQUE (gateway, external_reference)` (or dedicated `processed_webhook_events` table).
  5. **Existing-Tenant Plan Upgrade Binding:** `provisionTenantFromPayment()` must update `plan_id` and `subscription_plan` strictly from verified server-side checkout / DB `SubscriptionPlan`.
  6. **Existing Test Suite Update:** All 4 tests in `BillingWebhookTest.php` rely on unsigned payloads and must be updated alongside new `BillingWebhookSecurityTest.php`.

## Environment / Pre-Release Validation Blockers (`Needs Validation`)

### B-2 — PostgreSQL 18 Validation
- Full 503-test suite and 5/5 concurrency tests passed on **PostgreSQL 16.16**, not PostgreSQL 18 (not installed in sandbox). Must pass in CI/staging PostgreSQL 18.

### B-3 — Redis 7 Validation
- `redis-server` is not installed in sandbox. Verify rate-limit persistence (`002`, `009`, `010`), cache locks, and queue workers on real Redis 7.

### B-4 — Live Gotenberg 8.29 Docker Compose Validation
- Docker daemon is not running in sandbox. Verify `deploy/gotenberg-compose.yml` live (`127.0.0.1:3001/health` reachable via `gotenberg-proxy`; SSRF to `169.254.169.254` and outbound internet blocked by `internal: true`).

### B-5 — Operational Onboarding Decision (Non-Security Blocker)
- **POS Device Approval (`005` × `003`):** New POS terminals start `pending` and require platform `owner`/`support` approval before offline sync. Confirm operational runbook or design an ADR-backed tenant-admin approval flow if self-service is required.
- **Subscription Checkout UX (`007`):** Self-service paid plan upgrades return `402 PAYMENT_REQUIRED` cleanly until checkout initiation is wired.

## Previously Open Phase 8 Readiness Blockers — NOW RESOLVED
- ~~Uncommitted changes on all 9 branches~~ → Committed cleanly on all 9 branches.
- ~~Local `main` behind `origin/main` (`6198e4c`)~~ → Integration branch based on `origin/main` (`6198e4c`).
- ~~Manual conflict resolution on `IdentifyTenant`, `TenantScope`, `EnsureSuperAdmin`~~ → Merged manually preserving all invariants.
- ~~`PublicWarrantyTrackingTest` (`001` × `002`) breakage~~ → Updated in `2b57645` (18/18 PASS).
- ~~Zero combined-codebase test verification~~ → **503/503 PASS (4,985 assertions) on PostgreSQL 16.16 + 5/5 concurrency tests**.
