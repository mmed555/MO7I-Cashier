# Final Independent ADR Approval Review — ADR-0034 (`MO7I-SEC-007`)

> **Phase:** 8.6.1 — Fresh Independent ADR Review (Adversarial)
> **Target ADR:** [`docs/adr/0034-billing-webhook-security.md`](../../../docs/adr/0034-billing-webhook-security.md)
> **Final Decision:** **`CHANGES REQUIRED`**
> **Governance Reminder:** `ADR-0034` remains `Status: Proposed`, `Owner Approval: Pending`, `Implementation Authorization: Not Granted`. No code, migrations, tests, or existing audit docs were modified by this review.

---

## 1. Reviewer Identity & Independence

| Attribute | Value |
|---|---|
| **Reviewer Role** | Fresh Independent Senior Security Architect & Payment Systems Reviewer |
| **Agent Type** | Fresh `self` subagent invoked exclusively for Phase 8.6.1 |
| **Caller / Parent Session ID** | `d038cfa7-de49-48aa-bf71-535563457211` |
| **Prior Author / Reviewer Separation** | Zero involvement in drafting `ADR-0034` or its supporting analysis package. Completely separate invocation and context from the Phase 8.6 reviewer (`2abc82f83d94247ce7388cdb264fa1b0`). |
| **Review Timestamp (UTC)** | `2026-12-31T15:06:05Z` (via `date -u +"%Y-%m-%dT%H:%M:%SZ"`) |
| **Repository State at Start** | `main` @ `90753df` (`git status -s` showed only untracked `docs/adr/0034-billing-webhook-security.md` and `security-audit/`). Cross-checked `integration/phase-8-critical-remediation` @ `556fe76` read-only via `git show`. |
| **Write Boundary** | Read-only across entire repository; ONLY created `security-audit/remediation/billing-adr/FINAL-APPROVAL-REVIEW.md`. |
| **Live External Verification** | Independently verified official Paymob (`developers.paymob.com`) and Stripe (`docs.stripe.com`) documentation on `2026-12-31` via `search_web` without touching live API keys or payment sandboxes. |
| **Independence Rule** | Every claim from `INDEPENDENT-ADR-REVIEW.md`, `ADR-0034`, and supporting docs was treated as untrusted and re-verified directly against source code, migrations, `git show 556fe76:...`, and live official docs. |

---

## 2. Review Scope

### Primary Source-of-Truth Files Directly Inspected
- **ADR & Audit Docs:** `docs/adr/0034-billing-webhook-security.md`, `docs/adr/0011-automated-subscription-billing-and-provisioning.md`, `docs/adr/0031-production-stack-postgresql-phpfpm-redis.md`, `docs/adr/0033-pdf-invoice-templates-and-store-branding.md` (header), `AGENTS.md`, `security-audit/remediation/MO7I-SEC-007.md`, `security-audit/remediation/integration/blockers.md`, and all 8 files in `security-audit/remediation/billing-adr/` (`ARCHITECTURE-ANALYSIS.md`, `PAYMOB-STRIPE-COMPATIBILITY.md`, `DATA-MODEL-PROPOSAL.md`, `WEBHOOK-FLOW.md`, `TEST-STRATEGY.md`, `FAILURE-RECOVERY.md`, `IMPLEMENTATION-PLAN.md`, `INDEPENDENT-ADR-REVIEW.md`).
- **Controllers & Middleware:** `BillingWebhookController.php`, `StoreSettingsController.php` (both `main` @ `90753df` and `556fe76`), `PlatformInvoiceController.php`, `AnalyticsController.php`, `TenantController.php`, `SystemSettingController.php`, `SignupController.php`, `PasswordResetController.php`, `IdentifyTenant.php` (both `main` and `556fe76`), `bootstrap/app.php` (both `main` and `556fe76`).
- **Models, Services, Commands, Helpers:** `SystemSetting.php`, `PlatformInvoice.php`, `Tenant.php`, `SubscriptionPlan.php`, `TenantProvisioningService.php`, `QuotaGuardService.php`, `NovaPlanGate.php`, `SaqrVoicePlanGate.php`, `WhatsAppPlanGate.php`, `ImageSearchPlanGate.php`, `AuditLogService.php`, `CurrencyHelper.php`, `CheckTenantSubscriptions.php`.
- **Config, Routes, Seeders, UI, Tests:** `config/services.php`, `routes/api.php`, `routes/super_admin_billing_cms.php`, `routes/console.php`, `composer.json`, `database/seeders/SubscriptionPlanSeeder.php`, `apps/web/src/app/admin/settings/subscription/page.tsx`, `BillingWebhookTest.php`, `SuperAdminBillingAndCmsTest.php`.
- **Migrations:** `0001_01_01_000000_create_users_table.php`, `2026_06_07_192905_create_tenants_table.php`, `2026_06_07_194707_update_tenants_table_for_status.php`, `2026_06_07_200025_create_subscription_plans_table.php`, `2026_09_24_000001_add_billing_and_provisioning_to_tenants_table.php`, `2026_09_24_000002_add_tenant_id_and_phone_to_users_table.php`, `2026_11_24_210001_add_demo_fields_to_tenants_table.php`, `2026_11_24_210001_reconcile_subscription_plans_and_tenants_fk.php`, `2026_11_24_220001_create_platform_invoices_table.php`.

### Explicitly Out of Scope / Not Executed
- No PHPUnit, PostgreSQL, Redis, or Gotenberg commands were executed (review is static/design-level and read-only).
- No live/sandbox API calls to Stripe or Paymob.
- Unrelated Phase 8 findings outside `MO7I-SEC-007` and its direct billing/provisioning blast radius.

---

## 3. ADR Consistency

The core architectural choice (**Option A:** `pending_platform_checkouts` + `processed_webhook_events` + partial unique index on `platform_invoices` while preserving `platform_invoices.tenant_id NOT NULL`) is **sound and well-justified** against `AGENTS.md`, `ADR-0011`, and `ADR-0031`. However, cross-document inspection found **5 concrete internal contradictions/drift items**:

1. **DDL contradiction inside `DATA-MODEL-PROPOSAL.md`:** Line 19 sets `tenant_id ... ON DELETE SET NULL`, while line 43 adds a `CHECK` requiring `tenant_id IS NOT NULL` for `purpose IN ('upgrade', 'renewal')`. See `ADR34-R2-004`.
2. **Paymob success predicate drift:** `ADR-0034:240` requires `is_auth === false` (omitting `is_standalone_payment === true || is_capture === true`), whereas `WEBHOOK-FLOW.md:65` requires `(is_standalone_payment === true || is_capture === true)` (omitting `is_auth === false`). See `ADR34-R2-014`.
3. **Stripe API `2025-03-31.basil` half-adoption:** `ADR-0034:241`, `WEBHOOK-FLOW.md:72`, and `PAYMOB-STRIPE-COMPATIBILITY.md:70` properly migrate `invoice.subscription` → `invoice.parent.subscription_details.subscription`, **yet** `ADR-0034:242` and `WEBHOOK-FLOW.md:79` still instruct implementers to read `charge.invoice`, which was **removed** in `2025-03-31.basil`. See `ADR34-R2-002`.
4. **Test count & missing file drift in `IMPLEMENTATION-PLAN.md`:** `TEST-STRATEGY.md:61-69` specifies **7** PG18 concurrency tests while `IMPLEMENTATION-PLAN.md:58` states *"All 5"*; `IMPLEMENTATION-PLAN.md` omits `routes/console.php` (to schedule `billing:reconcile-checkouts`), omits any post-payment password-setup/invitation files despite `ADR-0034:147` mandating one, and omits any Super-Admin reconciliation endpoints/UI despite `ADR-0034:123`.
5. **Base-branch precondition buried:** `ADR-0034` cites `StoreSettingsController::changePlan()` as *"Completed & Verified"* (`ADR-0034:36`), but on current `main` (`90753df`), `StoreSettingsController::changePlan()` (`L240-289`) is **still completely unguarded** (only hardened on `556fe76`). The hard merge-order requirement appears only in `IMPLEMENTATION-PLAN.md:4`, not in ADR-0034 Sections 11/13/16.

---

## 4. Paymob Verification

**Verification Date:** `2026-12-31`

### Official Paymob Sources Verified
- **HMAC Transaction Callback** (`developers.paymob.com`, updated June 1, 2026 — accessed via `search_web` redirect `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGtK6ms2Y3XQw4ZCb7N-X5Sk096cx14RhX5tsf8anHILtuZlUKLn9BTtnXuwXM8TDLn7C4lFz8pXFR1kNpbPc4KxXKWtqbD91DLlI2RiVvLuydti1z-31ObaT6HLvVrlTrLwBtVhRDFylVasHL2aLJHwluApO1-ENQCw3LGbJ5ubJCR9uw2Xa3olEVHlBG0L2JYxDxWIvnhlrTNeIkO33givSSYag==`)
- **Webhook (Callbacks) & HMAC** (`developers.paymob.com` — `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFMYU8WJA6NdObl6Ckebro6S0-IMDhvFXEZcAzvC51Ft5-ltsI3x9SlISJx0xQ5CSIaOJT5pu20REgUQexjcHaCDQk3xA8W60R8fFU8El_fPTgY8k9Mh1eiaR2Crq596_0BfdBXApysMsuFqncUdx2bRZ6njytYYtdVoJrP89REtnAxtQm3O_GnPjo5A94=`)
- **Create Intention API** (`developers.paymob.com` — `POST /v1/intention/`, `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEKxuvZq85DqJZZA_Nob_WLgY55TndhztEL4bzEqkolnoa_x6_bdjipkCXXdE5-G1MjYm-eDg3GBzwfAyt93c4njPZPc21m1enculNcduSv-6Xx7lQWxrLtSpfajrnv9-B9MAc9zOpieUrXaZ0l58Pck7Gg_qD9Yw4BMwIlYHA=`)
- **Transaction Inquiry: By Order ID or Reference** (`developers.paymob.com` — `POST /api/ecommerce/orders/transaction_inquiry`, `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGXI_6e8J3rtuw4I3bJ-ddJhEFpKyKh0iFfnbfuMTCht5MZw9DrVx4amoublr3DCbIKLQRHkIYJht-SVBabHj9WVYJNJYENkFlIbFSrf7azLHE461lGrpv3ATUOPVlVSZ5UpLhkmDyRARWAMn5CD4UpHn5sYPh4slK8au9hHmY64z5_YPFas-9r5HrYkGXYnyt8mDcPLv_HXS3_ZF5l7a0zExr0uwFpNevKArfEH924`)
- **Refund API & Void API** (`developers.paymob.com` — `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQG1O86tH5zL24eOJQgYsJqrC5QL6Iu1QF8i3LOyvE2-lFdnr3T4jgjctd0KIvSEJH5Uj3AGVKf-d2MjwmaMOb4dnHljssNIRHkzDH_hwMGH1dUAgcqQdvTA7IzLZItogH1Zrjzqj3-AOggCrPHdgRifreGn8Bf7352RITRreg==` and `https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHNRQIyFfJobM8VBWutdEJHkkVG-bSTarX7xF46WAXNUfqUHL1YyicauxIXqQOevx-Xl8xpks1y_RqkrpQrVoUhH0iEsILlvOHBa-OZ9A6g28ziiQt-4O34KmjPEkQuLWeruDtqolQ9IEh6HFUay4rJQivwNykhQisGLnaZ86ocNkYZ`)

### Verification Results
- **20-field order & concatenation:** **Confirmed accurate.** Exact lexicographical order (`amount_cents`, `created_at`, `currency`, `error_occured`, `has_parent_transaction`, `obj.id`, `integration_id`, `is_3d_secure`, `is_auth`, `is_capture`, `is_refunded`, `is_standalone_payment`, `is_voided`, `order.id`, `owner`, `pending`, `source_data.pan`, `source_data.sub_type`, `source_data.type`, `success`), no delimiter, lowercase `true`/`false`, HMAC-SHA-512, compared to query parameter `?hmac=...`.
- **Subscription callback difference:** **Confirmed.** Subscription callbacks send `hmac` in the POST body (different scheme), properly isolated as out of scope.
- **Unsigned fields:** **Confirmed.** `obj.order.data`, `obj.order.merchant_order_id` (`special_reference`), `obj.order.shipping_data`, and `payment_key_claims` (`extras`) are NOT in the 20-field HMAC. Binding exclusively by HMAC-covered `obj.order.id` (returned as **`intention_order_id`** in `POST /v1/intention/` response, which ADR-0034 should name explicitly!) is cryptographically sound.
- **Gaps Found:**
  1. **Paymob Refund / Partial Refund callback semantics (`ADR34-R2-001`):** Paymob emits callbacks on the *parent* transaction with `is_refunded: true` **and** separate refund child transactions with `has_parent_transaction: true` and `parent_transaction: <id>`. Using `business_key = paymob:txn:{obj.id}:refunded` conflates parent/child refunds, omits `amount_cents` refund verification, and silently drops a **2nd partial refund** against the same parent `obj.id` as `200 duplicate`.
  2. **Paymob Transaction Inquiry API mechanics (`ADR34-R2-001`):** `POST /api/ecommerce/orders/transaction_inquiry` requires a **separate `auth_token`** (from Paymob Auth API using `api_key`, not the Intention `secret_key`), returns only the **last** transaction for the order (which can be a later failed retry after an earlier succeeded charge!), and depends on regional base URL (`accept.paymob.com`, `ksa.paymob.com`, `uae.paymob.com`, `oman.paymob.com`).
  3. **Success predicate inconsistency (`ADR34-R2-014`):** `ADR-0034:240` vs `WEBHOOK-FLOW.md:65` differ on `is_auth === false` vs `(is_standalone_payment === true || is_capture === true)`.

---

## 5. Stripe Verification

**Verification Date:** `2026-12-31`

### Official Stripe Sources Verified
- **Receive Stripe events / Manage webhook endpoints** (`docs.stripe.com/webhooks`, `docs.stripe.com/webhooks/manage`)
- **How invoicing works (`invoice.paid` vs `invoice.payment_succeeded`)** (`docs.stripe.com/invoicing/overview`)
- **Changelog `2025-03-31.basil` — Invoicing `parent` & Checkout timing & `InvoicePayment`** (`docs.stripe.com/changelog/basil/2025-03-31/...`)
- **Disputes & Refunds API / Webhooks** (`docs.stripe.com/api/events/types`, `docs.stripe.com/api/disputes/object`, `docs.stripe.com/disputes/responding`, `docs.stripe.com/changelog/acacia/2024-10-28/...`)
- **Subscriptions & Checkout Expiration** (`docs.stripe.com/billing/subscriptions/webhooks`, `docs.stripe.com/payments/checkout/how-checkout-works`)

### Verification Results
- **Signature Verification:** **Confirmed accurate.** `Stripe-Signature` header with `t` (unix digits), multiple `v1` values (up to 7-day rolling secret overlap), raw body `"{t}.{rawBody}"`, HMAC-SHA-256, `hash_equals`, `300s` tolerance (never `0`), ignore unknown/debug tags (`v0`, `secret`, `destination`, `payload`). No `stripe/stripe-php` package exists in `apps/backend/composer.json`, confirming pure PHP HMAC is appropriate.
- **`invoice.paid` vs `invoice.payment_succeeded` & `2025-03-31.basil`:** **Partially accurate, with critical gaps:**
  - `invoice.parent.subscription_details.subscription` is **confirmed accurate** for `2025-03-31.basil` (verify `invoice.parent.type === 'subscription_details'`).
  - `invoice.paid` is properly preferred over `invoice.payment_succeeded` (which misses free/trial/credit-covered/`paid_out_of_band` invoices). Note: Stripe docs also recommend confirming the subscription object's `status === 'active'` after `invoice.paid` before extending access.
  - **CRITICAL OMISSION:** In **`2025-03-31.basil`**, Stripe **removed `charge.invoice` and `payment_intent.invoice`** (replaced by `GET /v1/invoice_payments?payment[type]=payment_intent&payment[payment_intent]=...`). ADR-0034's `charge.refunded` / `charge.dispute.created` correlation chain (`charge.invoice → charge.payment_intent`) breaks on `2025-03-31.basil` (`ADR34-R2-002`).
  - **CRITICAL OMISSION:** `charge.dispute.closed` (`won` / `lost` / `warning_closed`), `charge.dispute.funds_reinstated`, and dispute **inquiries** (`warning_needs_response`) are completely missing (`ADR34-R2-002`).
  - **Multiple partial refunds:** Keying on `stripe:{charge_id}:refunded` drops a second partial refund (or partial → full refund). Official Stripe `2024-10-28.acacia`+ emits `refund.created` / `refund.updated` with distinct `re_...` IDs (`ADR34-R2-002`).
  - **Out-of-order `invoice.paid` vs `checkout.session.completed`:** For `mode: 'subscription'`, `stripe_subscription_id` is not yet stored on `pending_platform_checkouts` when `invoice.paid` arrives first, causing avoidable `503` retries until `checkout.session.completed` lands (`ADR34-R2-003`).
  - **Subscription lifecycle omissions:** `customer.subscription.deleted`, `customer.subscription.updated`, and `checkout.session.expired` are completely unhandled (`ADR34-R2-002`).

---

## 6. Pending Checkout Review

- **Core design:** Separating pre-payment intent into `pending_platform_checkouts` (`tenant_id NULL` for onboarding) keeps `platform_invoices.tenant_id NOT NULL` clean for `AnalyticsController`, `PlatformInvoiceController`, and manual payments. Good.
- **Broken DDL invariant (`ADR34-R2-004`):** `tenant_id ... ON DELETE SET NULL` directly conflicts with `CHECK (... OR (purpose IN ('upgrade','renewal') AND tenant_id IS NOT NULL))`. Deleting any tenant with historical upgrade/renewal checkouts fails with PG `23514`.
- **Concurrent duplicate checkouts (`ADR34-R2-005`):** No uniqueness or active-checkout cancellation prevents paying two simultaneous checkouts (e.g., `growth` and `enterprise`), causing double-charging, late-arrival plan downgrade clobbering, and orphaned dual Stripe subscriptions.
- **Missing endpoint authorization & PII retention spec (`ADR34-R2-005`, `ADR34-R2-014`):** `POST /api/billing/checkout` must explicitly enforce `auth:sanctum` + `store_manager` + `TENANT_MISMATCH` and derive `tenant_id` solely from auth context. Unfulfilled `onboarding_payload` PII needs a scheduled purge/redaction TTL (`billing:prune-checkouts`).
- **Missing `stripe_subscription_id` correlation gap (`ADR34-R2-003`):** `pending_platform_checkouts.stripe_subscription_id` is empty during initial onboarding until `checkout.session.completed` arrives.
- **Missing `checkout.session.expired` handling:** Only relies on local `expires_at` / cron instead of also syncing Stripe's `checkout.session.expired` event.
- **Good catches in ADR:** Price/currency/plan snapshot frozen at creation; `FK -> subscription_plans ON DELETE RESTRICT`; Paymob `paymob_order_id` saved prior to redirect; no plaintext passwords stored.

---

## 7. PostgreSQL Integrity

- **`processed_webhook_events` unconditional `200 duplicate` bug (`ADR34-R2-006`):** Targetless `INSERT ... ON CONFLICT DO NOTHING RETURNING id` properly avoids `25P02` poisoned transactions in PostgreSQL — **however**, unconditionally returning `200 duplicate` when `RETURNING id` is empty silently swallows conflicts against **`failed`**, **`rejected`**, **`needs_reconciliation`**, and **`processing`** rows! Must `SELECT` the conflicting row (or inspect status) on conflict before choosing the HTTP/audit outcome.
- **`platform_invoices` 3-decimal currency truncation (`ADR34-R2-007`):** `SignupController::ALLOWED_CURRENCIES` and `CurrencyHelper::CURRENCY_MAP` **already enable `KWD`, `BHD`, and `OMR`**. Leaving `DECIMAL(10,2)` conditional instead of mandatory truncates 3-decimal amounts right now.
- **`invoice_number` birthday collision & `25P02` risk (`ADR34-R2-007`):** Both `BillingWebhookController.php:444-446` and `PlatformInvoiceController.php:249-251` use `INV-Ymd-{4-char-random}` with non-atomic `exists()` checks. Inside a PG transaction, a collision throws `23505` and aborts the transaction (`25P02`).
- **Empty-string `external_reference` hazard (`ADR34-R2-007`):** Partial unique index `WHERE external_reference IS NOT NULL` treats `''` as non-null. Both webhook handlers and `PlatformInvoiceController` must normalize empty/whitespace strings to `NULL`.
- **`CREATE UNIQUE INDEX CONCURRENTLY` failure recovery (`ADR34-R2-006`):** Correctly uses `public $withinTransaction = false;`, but does not document checking/dropping `INVALID` indexes (`pg_index.indisvalid = false`) after a failed concurrent build.
- **SQLite test compatibility note (`ADR34-R2-006`):** `ON CONFLICT DO NOTHING RETURNING id` requires SQLite `>= 3.35.0` (unverified in CI config), and `FOR UPDATE` is a no-op in SQLite — only PG18 multi-process tests prove concurrency safety.
- **`users.email` case-sensitive uniqueness (`ADR34-R2-009`):** `0001_01_01_000000_create_users_table.php:17` creates a case-sensitive `UNIQUE` index on `users.email`. Checking `LOWER(owner_email)` in PHP without a PG functional unique index `ON users (LOWER(email))` leaves a TOCTOU race with `SignupController::signupTrial()`.

---

## 8. Race Condition Analysis

| Concurrent Pair | ADR-0034 Behavior | Verdict |
|---|---|---|
| Webhook A + Webhook B (same `evt_...` / `business_key`, 0 rows) | Targetless `INSERT ... ON CONFLICT DO NOTHING RETURNING id` on `processed_webhook_events` | **Safe on PG** *once conflict-status inspection is added* (`ADR34-R2-006`). |
| `checkout.session.completed` + `invoice.paid` (same initial `in_...`) | Shared `business_key = stripe:{invoice_id}:invoice_paid` | **Safe if checkout arrives first; brittle if `invoice.paid` arrives first** (`ADR34-R2-003`). |
| `BillingFulfillmentService` + `PlatformInvoiceController::recordManualPayment()` | Lock order `events → checkouts → tenants → invoices` vs `tenants → invoices` | **Safe (strict subsequence)**. |
| **Refund/Dispute Webhook + Renewal/Manual Payment** | ADR looks up `platform_invoices` first, then mutates `tenants` | **DEADLOCK RISK (`40P01`)** unless `invoice.tenant_id` is read **unlocked**, then `tenants FOR UPDATE`, then `platform_invoices FOR UPDATE` (`ADR34-R2-008`). |
| **Webhook Renewal + `tenants:check-subscriptions`** | Command selects rows unlocked into memory (`CheckTenantSubscriptions.php:36-96`) and updates later | **UNSAFE — TOCTOU lost update** can flip a freshly renewed `active` tenant to `grace_period`/`suspended` (`ADR34-R2-008`). |
| **Webhook + `PlatformInvoiceController::update()`** | `update()` has no `DB::transaction()` or `lockForUpdate()` (`L112-159`) | **UNSAFE** — concurrent status/amount overwrite (`ADR34-R2-008`). |
| **Two simultaneous `upgrade` checkouts paid** | No active-checkout lock/uniqueness | **UNSAFE** — double-charge + late-arrival downgrade (`ADR34-R2-005`). |
| **Webhook arrives before checkout commit** | Rollback + Redis-deduped inquiry job + `503` | **Unsafe if unbounded `503`** — cap by event age (`ADR34-R2-011`). |
| **Concurrent onboarding `slug` / `subdomain` / `LOWER(email)`** | Savepoint catches `23505` on `slug`/`subdomain` | **Partial** — `LOWER(email)` lacks PG functional unique index (`ADR34-R2-009`). |
| **`PlatformInvoice::create()` `invoice_number` race** | Non-atomic `exists()` loop on 4-char random suffix | **UNSAFE** — `23505` poisons PG TX (`ADR34-R2-007`). |

---

## 9. Tenant Provisioning Review

- **`TenantProvisioningService::provisionOwnerUser()` (`L244-247`):** Confirmed real cross-tenant hijack vector (silently returns any existing `User` matching `email`, including another tenant's admin or a `super_admin`). ADR-0034 correctly includes fixing this in `IMPLEMENTATION-PLAN.md:30`; it should throw a typed `OwnerEmailCollisionException` (distinguished cleanly inside the savepoint) and check `LOWER(email)` unconditionally.
- **CRITICAL — Reserved Subdomain Outage Vector (`ADR34-R2-009`):** `bootstrap/app.php:17-19` prepends `IdentifyTenant` to **all** `api/*` routes, including `POST /api/webhooks/stripe` and `POST /api/webhooks/paymob`. Neither `main` (`IdentifyTenant.php:130`) nor `556fe76` (`RESERVED_SUBDOMAINS`) reserves **`cashier`** (the live production host `cashier.muqtaren.com` per `ADR-0031:8`), `webhooks`, `billing`, `super-admin`, `status`, or `mail`, and `TenantProvisioningService::resolveSlugAndSubdomain()` performs **zero** reserved-name checks! Registering a paid store with `slug = 'cashier'` can bind attacker tenant context and later trigger `402`/`403` for **all platform webhooks and APIs**.
- **Undefined Post-Payment Password-Setup / Invitation Flow (`ADR34-R2-009`):** ADR-0034 states *"no plaintext passwords — set via post-payment invitation link"*, yet zero token schema, hashed storage, expiry, endpoint, email job, or UI exists anywhere in the repo or `IMPLEMENTATION-PLAN.md`. Left as-is, `TenantProvisioningService.php:47` assigns `Str::random(12)` and locks paying customers out. Furthermore, `PasswordResetController.php:50-53` logs plaintext `reset_url` when `mail.default === 'log'`.
- **Slug/Subdomain Format Validation:** Checkout initiation must enforce strict DNS-label regex (`/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/`) plus reserved-list rejection before creating a checkout row.

---

## 10. Refund & Dispute Handling

This is one of the weakest areas in ADR-0034 (`ADR34-R2-002`, `ADR34-R2-001`, `ADR34-R2-012`):

1. **Stripe `2025-03-31.basil` correlation broken:** `charge.invoice` does not exist in `2025-03-31.basil`; `Dispute` objects have no `invoice` field. Must resolve via `charge.payment_intent` → `GET /v1/invoice_payments` (or local `platform_invoices` lookup by a stored `stripe_payment_intent_id` / `stripe_charge_id` column!).
2. **Winning disputes (`charge.dispute.closed` with `status === 'won'`) completely unhandled:** ADR-0034 suspends on `charge.dispute.created` with zero mechanism to restore entitlement on `won` or `warning_closed` (or `charge.dispute.funds_reinstated`), and treats pre-dispute **inquiries** (`warning_needs_response`, no funds withdrawn) identically to full chargebacks!
3. **Stale refund/dispute kills renewed active subscription:** No check verifies whether the refunded/disputed invoice represents the tenant's **current** active paid period (`invoice.period_end >= tenant.last_paid_period_end` / latest active paid invoice) before revoking access.
4. **Partial refunds silently dropped on 2nd event:** Both `stripe:{charge_id}:refunded` and `paymob:txn:{obj.id}:refunded` block subsequent partial refunds on the same charge/parent transaction as `200 duplicate`.
5. **Entitlement revocation bug with `IdentifyTenant`:** `IdentifyTenant.php:239-266` checks **`is_active`** and **`grace_period_expires_at`**, NOT `subscription_status`! Setting `subscription_status = 'grace_period'` on a refunded tenant without updating `grace_period_expires_at` / `subscription_expires_at` leaves **full paid access active until the original expiry (up to 1 year)** and continues inflating `AnalyticsController` MRR (`AnalyticsController.php:41`).
6. **Exact recommended policy:**
   - **Full refund / void / lost dispute on *current* paid invoice:** `platform_invoices.status = 'refunded'|'void'`, lock `tenants` → `platform_invoices`, set `subscription_status = 'suspended'`, `is_active = false`, emit P1 `AuditLog`.
   - **Dispute opened (`needs_response` / `under_review`):** Do NOT silently wipe `is_active` without an explicit policy flag — either place tenant in short `grace_period` with `grace_period_expires_at = now() + 3d` (blocking access post-grace via `IdentifyTenant`) OR flag `needs_reconciliation` for P1 ops review. **Never** suspend on `warning_needs_response` inquiry.
   - **Dispute won / `warning_closed`:** Restore `subscription_status = 'active'`, `is_active = true`, `grace_period_expires_at = null` **only if** the tenant was suspended *solely* by that dispute (track `suspended_reason` / `dispute_id`) and `subscription_expires_at` is still valid (otherwise leave expired for renewal).
   - **Stale refund/dispute (older invoice superseded by newer paid renewal):** Record financial status & P1 ops alert, **do NOT suspend** current active period.

---

## 11. Failure Recovery

Evaluating all 12 core failure scenarios:

| # | Scenario | ADR-0034 Coverage | Verdict & Gap |
|---:|---|---|---|
| 1 | Late webhook (arrives after checkout TTL) | Routes to `needs_reconciliation` | **Good** — needs explicit operator override flag on `billing:replay-event` to actually honor it! |
| 2 | Duplicate webhook | `ON CONFLICT DO NOTHING` → `200 duplicate` | **Gap** — swallows `failed`/`rejected`/`needs_reconciliation`/`processing` rows (`ADR34-R2-006`). |
| 3 | Invalid webhook (bad sig/secret/tampered) | `401` without DB claim | **Good** — add `trustProxies` verification so rate limit doesn't block all gateway traffic behind proxy IP (`ADR34-R2-014`). |
| 4 | Payment succeeds, DB fails mid-TX | Full `DB::transaction()` rollback → `500`/`503` | **Good** — ensure no separate `processing` row is committed outside the TX (`ADR34-R2-011`). |
| 5 | Subscription update fails | Same TX as invoice → rolls back cleanly | **Good**. |
| 6 | Duplicate `external_reference` | Partial unique index `(gateway, external_reference)` | **Gap** — normalize `''` → `NULL` and fix `invoice_number` race (`ADR34-R2-007`). |
| 7 | Full refund | Marks `refunded` + suspends/grace | **Gap** — broken on Stripe `2025-03-31.basil` (`charge.invoice` removed), stale-refund hazard, `IdentifyTenant` ignores `subscription_status` (`ADR34-R2-002`, `ADR34-R2-012`). |
| 8 | Partial refund | Marks `needs_reconciliation` | **Gap** — 2nd partial refund silently swallowed by `business_key` (`ADR34-R2-001`, `ADR34-R2-002`); `changePlan()` still accepts `status = 'paid'` (`ADR34-R2-013`). |
| 9 | Dispute (open / won / lost) | Only mentions `charge.dispute.created` | **Major Gap** — missing `warning_needs_response` distinction, `charge.dispute.closed` (`won`/`lost`), `funds_reinstated`, and safe restoration (`ADR34-R2-002`). |
| 10 | Deadlock (`40P01`) / serialization (`40001`) | 3 retries + lock order | **Gap** — refund/dispute lock inversion + unlocked `CheckTenantSubscriptions` & `PlatformInvoiceController::update()` (`ADR34-R2-008`). |
| 11 | Stale / out-of-order event | `last_paid_period_end` guard on `invoice.payment_failed` | **Gap** — no stale guard on refund/dispute or late `upgrade` checkout clobbering (`ADR34-R2-002`, `ADR34-R2-005`). |
| 12 | Expired checkout | `needs_reconciliation` | **Gap** — missing `checkout.session.expired`, missing `503` age cap (`ADR34-R2-011`), missing `routes/console.php` entry for `billing:reconcile-checkouts`, missing Super-Admin reconciliation endpoints/UI. |

---

## 12. Business Compatibility

- **`AGENTS.md`:** Strictly respected (`BillingWebhookController.php` untouched, zero new Composer packages, PG-first, no direct push to `main`).
- **Plan Gates (5/5 verified directly):** `QuotaGuardService.php:205-218`, `NovaPlanGate.php:137-139`, `SaqrVoicePlanGate.php:166-168`, `WhatsAppPlanGate.php:307-309`, and `ImageSearchPlanGate.php:104-117` all resolve `$tenant->plan` / `$tenant->plan_id` (with `QuotaGuardService` and `ImageSearchPlanGate` falling back to `subscription_plan`). Atomically updating both `plan_id` and `subscription_plan` fixes D-9 for all 5 gates with zero gate changes.
- **`AnalyticsController.php`:** Keeps `platform_invoices.tenant_id NOT NULL` intact. **Note:** `AnalyticsController.php:41` counts `subscription_status IN ('active','grace_period')` with `is_active = true` as billable MRR, and `L74` checks British `'cancelled'` (not `'canceled'`).
- **`tenants.subscription_status` enum:** `2026_09_24_000001_add_billing_and_provisioning_to_tenants_table.php:37` defines `['trialing', 'active', 'grace_period', 'suspended', 'cancelled']` (British double-`l`). ADR-0034 uses American `'canceled'` on `pending_platform_checkouts` — easy bug vector unless explicitly disambiguated (`ADR34-R2-012`).
- **`IdentifyTenant.php`:** Does NOT inspect `subscription_status` (only `is_active`, `demo_expires_at`, `subscription_expires_at`, `grace_period_expires_at`) AND runs on webhook routes (`ADR34-R2-009`, `ADR34-R2-012`).
- **Currencies:** `KWD`, `BHD`, `OMR` are **already enabled** in `SignupController.php:21` and `CurrencyHelper.php:14-23`, contradicting ADR-0034's "only if enabled" wording (`ADR34-R2-007`).
- **Frontend UI (`apps/web/src/app/admin/settings/subscription/page.tsx:133`):** Calls `POST /store/subscription/change-plan` and renders `json?.message` on non-2xx. Compatible during transition until PR 4 wires checkout redirect.
- **`AuditLogService.php:11-22`:** `REDACTED_KEYS` does **not** include `hmac`, `signature`, `stripe-signature`, `pan`, `card`, `api_key`, `private_key`, or `authorization` (`ADR34-R2-014`).
- **Main vs `556fe76`:** `StoreSettingsController::changePlan()` on `main` (`90753df`) is STILL unguarded; `556fe76` merge/base-branch precondition must be enforced directly in ADR-0034.

---

## 13. Findings

```text
Review ID: ADR34-R2-001
Title: Paymob refund/partial-refund correlation conflates parent & child callbacks, drops repeat partial refunds, and Inquiry API misses auth_token/regional/last-tx constraints
Category: Real Design Flaw
Severity: High
Confidence: High
Affected ADR Section: Sections 7.3, 8, 12 (also PAYMOB-STRIPE-COMPATIBILITY.md §1, §3; WEBHOOK-FLOW.md §3.1)
Affected Component: PaymobEventNormalizer, BillingFulfillmentService, ReconcileBillingCheckouts, config/services.php

Evidence:
- Paymob Refund/Void docs (verified 2026-12-31) state Paymob sends callbacks for the *parent* transaction with `is_refunded: true` / `is_voided: true` AND separate refund/void transactions whose `parent_transaction` points to the parent.
- DATA-MODEL-PROPOSAL.md:80 assigns `business_key = paymob:txn:{obj.id}:refunded` / `:voided`.
- Paymob Transaction Inquiry API (`POST /api/ecommerce/orders/transaction_inquiry`, verified 2026-12-31) requires `auth_token` (from Auth API via `api_key`, not Intention `secret_key`), returns only the *last* transaction details for an order, and uses regional base URLs (`accept`, `ksa`, `uae`, `oman`).
- PAYMOB-STRIPE-COMPATIBILITY.md:23,58 cites Inquiry API without specifying `auth_token`, regional URL, or the `last transaction` caveat.

Why:
- A second partial refund updating the same parent `obj.id` collides on `paymob:txn:{obj.id}:refunded` and is silently dropped as `200 duplicate`.
- Child refund transactions (`has_parent_transaction: true`) carry `parent_transaction` and partial `amount_cents` rather than the original `obj.id` — the ADR neither correlates `parent_transaction` to `platform_invoices` nor verifies full vs partial refund amounts.
- If a Paymob order has a succeeded payment followed by a failed retry, Inquiry API returning only the last transaction can miss the succeeded payment.

Potential Impact:
- Silent loss of partial/subsequent refunds, incorrect full revocation on a partial refund (or missed revocation on a full refund), and broken Paymob recovery in KSA/UAE/OMN regions.

Recommended Change:
- Document and normalize Paymob refund/void handling for both parent (`is_refunded`/`is_voided`) and child (`has_parent_transaction`, `parent_transaction`) callbacks; key dedup on distinct refund txn ID or `(order_id, refunded_amount_cents, state)` so multiple partial refunds are never swallowed.
- Explicitly document Paymob `intention_order_id` (from `POST /v1/intention/`), regional `PAYMOB_BASE_URL` (e.g., `ksa.paymob.com` vs `accept.paymob.com`), `api_key` → `auth_token` exchange for `transaction_inquiry`, and how to handle Inquiry returning only the latest transaction (prefer storing/matching `obj.id` and checking parent/order state; escalate ambiguous orders to `needs_reconciliation`).

Validation Required:
- Unit & feature tests for: Paymob parent `is_refunded=true`, child refund `has_parent_transaction=true` (partial & full), 2 consecutive partial refunds on same order, and `billing:reconcile-checkouts` with regional base URL + `auth_token` flow + failed-after-paid Inquiry edge case.
```

```text
Review ID: ADR34-R2-002
Title: Stripe 2025-03-31.basil breaks `charge.invoice` correlation, omits `charge.dispute.closed` (won/lost) & inquiries, swallows repeat partial refunds, and lacks stale-refund protection
Category: Real Design Flaw
Severity: High
Confidence: High
Affected ADR Section: Sections 7.3, 8, 9 (also WEBHOOK-FLOW.md §3.2; PAYMOB-STRIPE-COMPATIBILITY.md §4; FAILURE-RECOVERY.md)
Affected Component: StripeEventNormalizer, BillingFulfillmentService, platform_invoices schema

Evidence:
- ADR-0034:242 and WEBHOOK-FLOW.md:79 specify: "Correlate `charge.refunded` via `charge.invoice` -> `charge.payment_intent` -> fallback `needs_reconciliation`."
- Official Stripe Changelog `2025-03-31.basil` ("Adds support for multiple (partial) payments on invoices", verified 2026-12-31) REMOVED `invoice` from `Charge` and `PaymentIntent`, replacing it with `GET /v1/invoice_payments?payment[type]=payment_intent&payment[payment_intent]=...`.
- Official Stripe Dispute object (verified 2026-12-31) has `charge` and nullable `payment_intent` (no `invoice` field), and emits `charge.dispute.created` for both real disputes AND `warning_needs_response` inquiries (no funds withdrawn), plus `charge.dispute.closed` (`won` | `lost` | `warning_closed`) and `charge.dispute.funds_reinstated`.
- DATA-MODEL-PROPOSAL.md:78 sets `business_key = stripe:{charge_id}:refunded`.
- Official Stripe `2024-10-28.acacia`+ changelog recommends `refund.created`/`refund.updated` (unique `re_...` IDs) for direct refund tracking.
- ADR-0034 omits `customer.subscription.deleted` and `customer.subscription.updated`.

Why:
- Under `2025-03-31.basil`, `charge.invoice` is always absent, causing every refund/dispute to fall back to `needs_reconciliation` unless `payment_intent_id` / `charge_id` is stored locally on `platform_invoices` or resolved via `/v1/invoice_payments`.
- Suspending a tenant on `warning_needs_response` penalizes an inquiry with zero withdrawn funds; omitting `charge.dispute.closed` (`won`) permanently locks out merchants who win disputes.
- Refunding/disputing Month 1 after Month 2 has already renewed and extended `last_paid_period_end` would improperly suspend an active, paid Month 2 tenant.
- `stripe:{charge_id}:refunded` blocks a 2nd partial refund (or partial followed by full refund) as `200 duplicate`.
- Canceling a subscription directly in Stripe Dashboard (`customer.subscription.deleted`) leaves the local tenant without cancellation tracking until expiry.

Potential Impact:
- Broken refund/dispute correlation on modern Stripe API versions, wrongful permanent suspension of merchants who win disputes or receive inquiries or have old invoices refunded, lost partial refunds, and stale subscription state.

Recommended Change:
- Store `stripe_payment_intent_id` (and optionally `stripe_charge_id`) on `platform_invoices` (or resolve via `GET /v1/invoice_payments?payment[type]=payment_intent&payment[payment_intent]=...`). Do not rely on removed `charge.invoice`.
- Add explicit handling for: `charge.dispute.created` (ignore auto-suspend for `warning_needs_response`), `charge.dispute.closed` (`won` / `warning_closed` → restore ONLY if suspended solely by that dispute and unexpired; `lost` → finalize suspension), and `charge.dispute.funds_reinstated`.
- Add `refund.created`/`refund.updated` (or key `charge.refunded` by `refund.id` / `amount_refunded` snapshot) so repeated partial refunds and partial→full transitions are never swallowed.
- Guard refund/dispute revocation so only refunds/disputes on the tenant's *current active paid invoice* (`invoice.period_end >= tenant.last_paid_period_end` or latest non-refunded paid invoice) revoke/suspend access; stale historical refunds update the invoice + alert ops without killing renewed access.
- Define handling (or explicit ADR deferral + risk note) for `customer.subscription.deleted` and `customer.subscription.updated`.

Validation Required:
- Security tests covering: `2025-03-31.basil` payload lacking `charge.invoice`, `warning_needs_response` inquiry (no suspend), dispute `created` → `closed: won` (restored), dispute `created` → `closed: lost` (suspended), Month 1 refund after Month 2 renewal (Month 2 remains active), and 2 sequential partial refunds culminating in full refund.
```

```text
Review ID: ADR34-R2-003
Title: Stripe canonical `business_key` creates out-of-order `invoice.paid` race on onboarding and can swallow recovery if first event is `rejected`/`needs_reconciliation`
Category: Real Design Flaw
Severity: High
Confidence: High
Affected ADR Section: Sections 7.3, 8 (also DATA-MODEL-PROPOSAL.md §2; WEBHOOK-FLOW.md §3.2)
Affected Component: StripeEventNormalizer, BillingFulfillmentService, pending_platform_checkouts

Evidence:
- ADR-0034:159,241 and DATA-MODEL-PROPOSAL.md:74-76 share `business_key = stripe:{invoice_id}:invoice_paid` across `checkout.session.completed` (with `session.invoice`), `invoice.paid`, and `invoice.payment_succeeded`.
- `pending_platform_checkouts.stripe_subscription_id` is `NULL` until `checkout.session.completed` arrives (DATA-MODEL-PROPOSAL.md:17).
- Official Stripe docs (`2025-03-31.basil` + invoicing docs, verified 2026-12-31) do not guarantee webhook delivery order and recommend confirming subscription `status === 'active'` after `invoice.paid`.

Why:
- If `invoice.paid` arrives before `checkout.session.completed` for a new onboarding tenant, neither `tenants.stripe_subscription_id` nor `pending_platform_checkouts.stripe_subscription_id` matches yet — forcing repeated `503` retries until `checkout.session.completed` lands (or confusing an upgrade with the old subscription ID!).
- If `checkout.session.completed` claims `stripe:{invoice_id}:invoice_paid` and ends in `rejected` or `needs_reconciliation`, a later valid `invoice.paid` hits `ON CONFLICT DO NOTHING` and returns `200 duplicate` without even recording the arrival.

Potential Impact:
- Unnecessary `503` retry loops on out-of-order initial subscription deliveries, potential mis-attribution on upgrade checkouts, and hidden subsequent evidence after a rejected initial event.

Recommended Change:
- Document explicit correlation when `invoice.paid` arrives before `checkout.session.completed` (query Stripe Checkout Sessions by `subscription` via inquiry job OR pass `checkout_reference` in `subscription_data.metadata` — server-verified against `pending_platform_checkouts`!) and cap `503` retries by event age (`ADR34-R2-011`).
- Ensure `business_key` conflict resolution inspects the existing row's status (`ADR34-R2-006`) and records secondary `provider_event_id` arrivals if the primary row is `rejected`/`needs_reconciliation`.
- Verify subscription `status === 'active'` (or `trialing`) before extending access on `invoice.paid` where applicable (per Stripe docs).

Validation Required:
- PG18 concurrency/order test where `invoice.paid` arrives strictly *before* `checkout.session.completed` (onboarding and existing-tenant upgrade), verifying exactly 1 tenant, 1 invoice, and 1 activation.
```

```text
Review ID: ADR34-R2-004
Title: PostgreSQL DDL contradiction: `pending_platform_checkouts.tenant_id` `ON DELETE SET NULL` violates its own `CHECK` constraint
Category: Real Design Flaw
Severity: High
Confidence: High
Affected ADR Section: Section 7.2 (also DATA-MODEL-PROPOSAL.md §1 lines 19 & 43)
Affected Component: pending_platform_checkouts migration, TenantController::destroy()

Evidence:
- DATA-MODEL-PROPOSAL.md:19 defines: `tenant_id BIGINT NULL FK -> tenants(id) ON DELETE SET NULL`.
- DATA-MODEL-PROPOSAL.md:43 defines: `CHECK ((purpose = 'onboarding' AND tenant_id IS NULL AND onboarding_payload IS NOT NULL) OR (purpose IN ('upgrade','renewal') AND tenant_id IS NOT NULL))`.
- `apps/backend/app/Http/Controllers/TenantController.php:283` executes hard `$tenant->delete()`.
- `2026_11_24_220001_create_platform_invoices_table.php:16` uses `cascadeOnDelete()` on `platform_invoices.tenant_id`.

Why:
- When a tenant with any historical `upgrade` or `renewal` checkout row is deleted, PostgreSQL executes `ON DELETE SET NULL` on `pending_platform_checkouts.tenant_id`. The resulting row has `purpose IN ('upgrade','renewal') AND tenant_id IS NULL`, immediately violating the `CHECK` constraint (`23514 check_violation`) and aborting tenant deletion.

Potential Impact:
- Guaranteed PostgreSQL runtime failure (`23514`) on migration-enforced schema whenever deleting a tenant that ever initiated an upgrade/renewal checkout.

Recommended Change:
- Either switch the FK action to `ON DELETE RESTRICT` (matching financial audit retention — and align soft-delete / archive semantics instead of hard deleting billed tenants), OR `ON DELETE CASCADE` (matching existing `platform_invoices`), OR keep `ON DELETE SET NULL` with a separate `tenant_deleted_at` / `original_tenant_id` column and adjust the `CHECK` constraint to allow `tenant_id IS NULL` when archived.

Validation Required:
- PostgreSQL 18 migration + feature test verifying `TenantController::destroy()` behavior when a tenant has `upgrade`/`renewal` rows in `pending_platform_checkouts`.
```

```text
Review ID: ADR34-R2-005
Title: Duplicate concurrent checkouts allow double-charging, late-arrival plan downgrade clobbering, and orphaned dual Stripe subscriptions
Category: Real Design Flaw
Severity: High
Confidence: High
Affected ADR Section: Sections 6, 7.2, 8 (also DATA-MODEL-PROPOSAL.md §1; WEBHOOK-FLOW.md §1)
Affected Component: CheckoutService, BillingCheckoutController, BillingFulfillmentService, pending_platform_checkouts

Evidence:
- DATA-MODEL-PROPOSAL.md:36-42 has no uniqueness or guard limiting active (`initiated`/`awaiting_payment`/`awaiting_async_payment`) checkouts per `(tenant_id, purpose)` or `(LOWER(owner_email), purpose)`.
- `WEBHOOK-FLOW.md:96-97` overwrites `plan_id`, `subscription_plan`, `billing_period`, and `stripe_subscription_id` whenever a valid checkout webhook arrives.
- Neither ADR-0034 nor `WEBHOOK-FLOW.md` specifies expiring/canceling prior open sessions when a user starts a new checkout (e.g., switching from `growth` to `enterprise`), nor binding `POST /api/billing/checkout` explicitly to `store_manager` + `TENANT_MISMATCH`.

Why:
- A user double-clicking checkout, retrying after timeout, or opening two tabs (`growth` + `enterprise`) can complete **two** valid checkouts. Both webhooks fulfill: the tenant is charged **twice**, a late `growth` webhook **downgrades** an `enterprise` tenant, and overwriting `tenants.stripe_subscription_id` strands the first Stripe subscription still auto-billing indefinitely.
- For onboarding, two simultaneous checkouts for the same email/slug both pass pre-validation; both take payment; the second fails with `OWNER_EMAIL_CONFLICT`/`SLUG_CONFLICT` after charging the user.

Potential Impact:
- Double charges, orphaned recurring subscriptions, unintended plan downgrades, and manual refund tickets.

Recommended Change:
- Enforce an idempotent active-checkout policy in `CheckoutService`: reuse/return existing active checkout for identical `(tenant_id, plan_id, billing_period, gateway)` OR expire the prior open checkout (`POST /v1/checkout/sessions/{id}/expire` on Stripe; mark local `canceled` before issuing a new one, and reconcile any late payment on the superseded checkout to `needs_reconciliation` without clobbering a newer active plan!).
- Add a partial unique index for active onboarding checkouts (or soft reservation TTL) on `store_slug` and `LOWER(owner_email)` with automatic expiry release.
- Never overwrite a newer `stripe_subscription_id` or higher-timestamp fulfilled checkout with an older `checkout.created_at` webhook; route superseded fulfillments to `needs_reconciliation` + ops alert (to cancel/refund the duplicate subscription).
- Explicitly require `auth:sanctum`, `store_manager`, and `TENANT_MISMATCH` checks on `POST /api/billing/checkout` (derive `tenant_id` strictly from auth context).

Validation Required:
- Feature & PG18 concurrency tests for: double-click checkout initiation (returns same checkout / idempotency key), switching plans before paying old checkout (old checkout expired or routed to `needs_reconciliation` without downgrade), and 2 simultaneous onboarding checkouts with same `store_slug`/`owner_email`.
```

```text
Review ID: ADR34-R2-006
Title: Targetless `ON CONFLICT DO NOTHING` unconditionally returns `200 duplicate` even when the existing row is `failed`, `rejected`, `needs_reconciliation`, or `processing`
Category: Real Design Flaw
Severity: High
Confidence: High
Affected ADR Section: Sections 7.3, 8, 11 (also DATA-MODEL-PROPOSAL.md §2 & §4; WEBHOOK-FLOW.md §2 & §4)
Affected Component: BillingFulfillmentService, processed_webhook_events migration

Evidence:
- ADR-0034:211-215 and WEBHOOK-FLOW.md:85-86 state:
  `Claim processed_webhook_events (ON CONFLICT DO NOTHING, no target) -> If null: return 200 duplicate.`
- DATA-MODEL-PROPOSAL.md:96,107 specifies `CREATE UNIQUE INDEX CONCURRENTLY` with `public $withinTransaction = false;` but omits handling of `INVALID` indexes (`pg_index.indisvalid = false`) after a failed concurrent build.
- ADR-0034 relies on SQLite compatibility for PHPUnit without noting `ON CONFLICT DO NOTHING RETURNING id` requires SQLite `>= 3.35.0` and `FOR UPDATE` is a no-op in SQLite.

Why:
- When `INSERT ... ON CONFLICT DO NOTHING RETURNING id` returns `NULL`, the code does NOT inspect *which* unique constraint conflicted (`provider_event_id` vs `business_key`) or *what status* the existing row holds (`processed` vs `rejected` vs `failed` vs `needs_reconciliation` vs `processing`).
- Any conflict against a `failed` or stale `processing` row permanently swallows legitimate gateway retries with `200 duplicate`. Any conflict where a distinct `evt_2` (`invoice.paid`) collides with a `rejected` `evt_1` (`checkout.session.completed`) hides the new evidence completely.

Potential Impact:
- Silently dropped paid events during transient failures/re-deliveries, lost audit visibility on secondary provider events, and stalled migrations if a concurrent index build fails mid-flight.

Recommended Change:
- On `ON CONFLICT DO NOTHING RETURNING id` returning `NULL`, immediately `SELECT id, status, provider_event_id, business_key FROM processed_webhook_events WHERE (gateway = ? AND provider_event_id = ?) OR (gateway = ? AND business_key = ?)` inside the transaction:
  - If existing `provider_event_id` matches and `status IN ('processed','ignored','rejected','needs_reconciliation')` → return `200 duplicate` (no mutation).
  - If existing `provider_event_id` matches and `status === 'failed'` (retryable failure) → atomically transition `failed → processing` (`attempt_count + 1`) and retry processing.
  - If `status === 'processing'` → return `503` (let gateway retry after concurrent worker commits/rolls back).
  - If *only* `business_key` conflicted with a different `provider_event_id` whose row is `rejected`/`needs_reconciliation` → persist audit record (with `business_key = NULL` and `reason_code = 'BKEY_CONFLICT_NONTERMINAL'`) + alert ops instead of silently dropping it.
- Document PG migration recovery step: inspect/drop `pg_index.indisvalid = false` before re-running `CREATE UNIQUE INDEX CONCURRENTLY`.
- Confirm CI SQLite version (`>= 3.35.0`) or provide driver-specific claim fallback.

Validation Required:
- Unit/PG18 tests for conflicts against every status (`processed`, `rejected`, `needs_reconciliation`, `failed`, `processing`) and distinct `provider_event_id` colliding on a `rejected` `business_key`.
```

```text
Review ID: ADR34-R2-007
Title: `platform_invoices` schema/data gaps: 3-decimal currencies (`KWD`/`BHD`/`OMR`) already enabled, `invoice_number` `23505` race, empty-string `external_reference`, and `amount`/`amount_cents` dual-truth
Category: Real Design Flaw
Severity: Medium
Confidence: High
Affected ADR Section: Section 7.4, 11 (also DATA-MODEL-PROPOSAL.md §3.1; IMPLEMENTATION-PLAN.md §1)
Affected Component: platform_invoices migration, BillingWebhookController, PlatformInvoiceController, StoreSettingsController

Evidence:
- `apps/backend/app/Http/Controllers/Api/SignupController.php:21` and `apps/backend/app/Support/CurrencyHelper.php:14-23` ALREADY actively allow `KWD`, `BHD`, and `OMR` (3-decimal currencies).
- `2026_11_24_220001_create_platform_invoices_table.php:15,18` defines `invoice_number` (`UNIQUE`) and `amount DECIMAL(10,2)`.
- `BillingWebhookController.php:444-446` and `PlatformInvoiceController.php:249-251` generate `'INV-'.Ymd.'-'.Str::random(4)` via non-atomic `while (...->exists())` check.
- `DATA-MODEL-PROPOSAL.md:95` says "widen to `DECIMAL(12,3)` *only if* 3-decimal currencies are enabled."
- `DATA-MODEL-PROPOSAL.md:98-100` uses partial index `WHERE external_reference IS NOT NULL`.
- `StoreSettingsController::changePlan()` (`556fe76:L293-300,316`) rounds to 2 decimals with `- 0.01` tolerance.

Why:
- 3-decimal currencies (`KWD`, `BHD`, `OMR`) are already enabled — keeping `DECIMAL(10,2)` truncates minor units (e.g., `1.235 KWD` → `1.24`). Note Stripe also has special 3-decimal minor-unit settlement rules (multiples of 10 in some modes).
- `Str::random(4)` has only `1.67M` values per day; a birthday collision throws `23505` inside a PG transaction and **poisons the entire transaction (`25P02`)**.
- Empty string `''` stored in `external_reference` is NOT `NULL`, so unrelated manual invoices with `''` collide on the partial unique index.
- Keeping both `amount` and `amount_cents` without mandating write-time sync in `PlatformInvoiceController` and `changePlan()` risks silent drift.

Potential Impact:
- Minor-unit rounding/truncation bugs on Gulf 3-decimal currencies, intermittent `25P02` aborted webhook/manual-payment transactions, and manual invoice creation failures on empty `external_reference`.

Recommended Change:
- Treat `DECIMAL(12,3)` widening on `platform_invoices.amount` (and check `subscription_plans.monthly_price`/`yearly_price`) as **required** or explicitly restrict billing gateway checkout currencies to 2-decimal ISO codes until `DECIMAL(12,3)` ships.
- Replace `INV-Ymd-{random4}` + `exists()` loop with a PostgreSQL sequence (`nextval`) or `Str::random(10)`/ULID suffix wrapped in savepoint-safe retry.
- Normalize `external_reference` (`trim($ref) === '' ? null : trim($ref)`) and lowercase `gateway` across both webhooks and `PlatformInvoiceController::store()/update()/recordManualPayment()`.
- Mandate updating `amount_cents` in `PlatformInvoiceController` on every write and migrating `StoreSettingsController::changePlan()` to compare integer `amount_cents` (when populated).

Validation Required:
- Tests covering `KWD`/`BHD`/`OMR` exact minor-unit roundtrip, empty-string `external_reference` normalization allowing multiple manual invoices, and `invoice_number` uniqueness under concurrency.
```

```text
Review ID: ADR34-R2-008
Title: Incomplete lock-order & concurrency analysis: `CheckTenantSubscriptions` TOCTOU, unlocked `PlatformInvoiceController::update()`, and refund/dispute lock inversion
Category: Real Design Flaw
Severity: Medium
Confidence: High
Affected ADR Section: Section 8 (also WEBHOOK-FLOW.md §4)
Affected Component: BillingFulfillmentService, CheckTenantSubscriptions, PlatformInvoiceController

Evidence:
- `WEBHOOK-FLOW.md:105` checks lock ordering only between `BillingFulfillmentService` and `PlatformInvoiceController::recordManualPayment()`.
- `apps/backend/app/Console/Commands/CheckTenantSubscriptions.php:36-96` loads tenants into memory without `DB::transaction()` or `lockForUpdate()`, then calls `$tenant->update(...)` unconditionally.
- `apps/backend/app/Http/Controllers/Api/SuperAdmin/PlatformInvoiceController.php:112-159` updates `PlatformInvoice` outside any transaction or lock.
- ADR-0034:242 correlates refund/dispute starting from `platform_invoices` and then updates `tenants`.

Why:
- A renewal webhook committing between `CheckTenantSubscriptions`'s `SELECT` (`L36`) and `UPDATE` (`L46`/`L61`) gets silently clobbered to `grace_period` or `suspended` with `is_active = false`.
- A refund/dispute webhook locking `platform_invoices FOR UPDATE` before `tenants FOR UPDATE` inverts the ADR's own lock order (`tenants → platform_invoices`), creating a `40P01` deadlock cycle with renewal webhooks and `recordManualPayment()`.
- Super-Admin `PlatformInvoiceController::update()` can race with webhooks to overwrite `status`/`amount`/`tenant_id`.

Potential Impact:
- Paid renewing customers suddenly locked out for an hour/day after hourly `tenants:check-subscriptions` runs; transient deadlocks during concurrent refund + renewal; inconsistent ledger updates.

Recommended Change:
- Update `CheckTenantSubscriptions::handle()` to wrap each tenant transition in `DB::transaction()` + `Tenant::whereKey($id)->lockForUpdate()->first()` and **re-verify** `subscription_status`, `is_active`, and `subscription_expires_at < now()` (or `grace_period_expires_at < now()`) under the lock before mutating!
- For refund/dispute webhooks: read `platform_invoices` (`id`, `tenant_id`) **without** `FOR UPDATE` first, then lock `tenants FOR UPDATE`, then lock `platform_invoices FOR UPDATE` (strictly preserving `events → checkouts → tenants → invoices`).
- Wrap `PlatformInvoiceController::update()` in `DB::transaction()` locking `tenants` (if applicable) → `platform_invoices` and disallow mutating `gateway`, `external_reference`, or `tenant_id` on webhook-sourced invoices (`pending_checkout_id IS NOT NULL` or `gateway IN ('stripe','paymob')`).

Validation Required:
- PG18 concurrency tests: (a) renewal webhook racing with `tenants:check-subscriptions`, (b) refund webhook racing with renewal webhook on same tenant (zero `40P01`), (c) concurrent `PlatformInvoiceController::update()` vs webhook.
```

```text
Review ID: ADR34-R2-009
Title: Reserved subdomain outage vector (`cashier` not reserved before `IdentifyTenant`), missing `LOWER(email)` DB unique index, and undefined post-payment invitation flow
Category: Real Design Flaw
Severity: High
Confidence: High
Affected ADR Section: Sections 7.2, 8 (also DATA-MODEL-PROPOSAL.md §1; IMPLEMENTATION-PLAN.md §1)
Affected Component: IdentifyTenant, TenantProvisioningService, CheckoutService, users migration, PasswordResetController

Evidence:
- `apps/backend/bootstrap/app.php:17-19` (both `main` and `556fe76`) prepends `IdentifyTenant` to ALL `api/*` routes, including `POST /api/webhooks/stripe` and `POST /api/webhooks/paymob`.
- `apps/backend/app/Http/Middleware/IdentifyTenant.php:130` (`556fe76:L19`) sets `RESERVED_SUBDOMAINS = ['app', 'admin', 'api', 'www', 'localhost', 'landing']` — **`'cashier'`** (live production host `cashier.muqtaren.com` per `ADR-0031:8`), `'webhooks'`, `'billing'`, `'status'`, `'mail'`, `'super-admin'` are **NOT reserved**.
- `TenantProvisioningService::resolveSlugAndSubdomain()` (`L110-155`) performs **zero** reserved-subdomain checks.
- `0001_01_01_000000_create_users_table.php:17` creates a **case-sensitive** `UNIQUE` index on `users.email`, and `SignupController.php:47` uses case-sensitive `unique:users,email`.
- ADR-0034:147 mandates *"no plaintext passwords — set via post-payment invitation link"*, yet grep across `apps/backend/app/` and `apps/web/src/` finds zero invitation endpoints, models, or pages; `TenantProvisioningService.php:47` silently assigns `Str::random(12)`.
- `PasswordResetController.php:50-53` logs plaintext `reset_url` when `mail.default === 'log'`.

Why:
- A malicious or accidental onboarding checkout with `store_slug = 'cashier'` causes `IdentifyTenant` on `cashier.muqtaren.com/api/webhooks/*` to resolve that tenant! Once suspended/expired, `IdentifyTenant` returns `403 TENANT_INACTIVE` / `402 SUBSCRIPTION_EXPIRED`, **taking down ALL platform webhooks and API endpoints**.
- Checking `LOWER(owner_email)` only in PHP without a PostgreSQL functional unique index `ON users (LOWER(email))` leaves a TOCTOU race with `SignupController::signupTrial()` (`Admin@X.com` vs `admin@x.com`).
- Without an actual post-payment invitation token spec (hashed single-use token, expiry, email template, API + UI route), paying new customers cannot log in without guessing to hit `/forgot-password`.

Potential Impact:
- Platform-wide webhook & API denial of service via `slug='cashier'`; duplicate mixed-case user emails breaking password reset; locked-out paying onboarding customers.

Recommended Change:
- Exclude `api/webhooks/stripe` and `api/webhooks/paymob` from tenant-blocking middleware checks in `IdentifyTenant` (or bypass host-subdomain tenant binding for webhook paths), **AND** expand `RESERVED_SUBDOMAINS` (shared constant used by `IdentifyTenant`, `CheckoutService`, `SignupController`, `TenantProvisioningService`, and `TenantController`) to include `'cashier'`, `'webhooks'`, `'billing'`, `'super-admin'`, `'mail'`, `'status'`, `'support'`, `'docs'`, `'cdn'`, `'assets'`, `'auth'`, `'login'`, `'signup'`. Enforce DNS-label slug regex (`/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/`).
- Add a PostgreSQL functional unique index `CREATE UNIQUE INDEX CONCURRENTLY users_email_lower_unique ON users (LOWER(email))` (after pre-flight duplicate audit) and normalize emails lowercase in `SignupController` and `TenantProvisioningService`.
- Either explicitly design the post-payment invitation flow in ADR-0034 + `IMPLEMENTATION-PLAN.md` (hashed token table, 72h TTL, single-use, email job, frontend page, never log plaintext URLs in prod) OR explicitly document reusing `password_reset_tokens` with a longer TTL + redacted logging (fixing `PasswordResetController.php:50-53` log leak).

Validation Required:
- Feature tests proving `store_slug = 'cashier'` is rejected at checkout initiation AND webhooks on `Host: cashier.muqtaren.com` still reach `BillingWebhookController` even if a legacy `cashier` tenant is suspended; mixed-case `Admin@Example.com` vs `admin@example.com` collision test on PG18; end-to-end onboarding password-setup test.
```

```text
Review ID: ADR34-R2-010
Title: `TenantProvisioningService::provisionOwnerUser()` should throw a typed domain exception on collision
Category: Minor Enhancement
Severity: Low
Confidence: High
Affected ADR Section: Sections 6, 8 (also IMPLEMENTATION-PLAN.md §1 PR 2)
Affected Component: TenantProvisioningService, BillingFulfillmentService

Evidence:
- `apps/backend/app/Services/TenantProvisioningService.php:244-247` currently returns any existing `User` matching `email` without checking `tenant_id` or `user_type`.
- ADR-0034 relies on a nested `SAVEPOINT` catching `23505` to route onboarding collisions to `needs_reconciliation`.

Why:
- Catching raw `23505` indiscriminately conflates owner-email collisions, slug/subdomain collisions, and unexpected internal bugs (e.g., `warehouse.code` or `invoice_number` collision).

Potential Impact:
- Harder incident triage and inaccurate `reason_code` classification in `processed_webhook_events`.

Recommended Change:
- Throw typed `OwnerEmailCollisionException` (and `SlugCollisionException`) unconditionally from `provisionOwnerUser()` / `resolveSlugAndSubdomain()` when invoked for new-tenant onboarding; only fall back to `23505` constraint-name inspection (`$e->errorInfo` / PG `constraint_name`) for true concurrent races.

Validation Required:
- Unit/feature tests verifying exact `reason_code` (`OWNER_EMAIL_CONFLICT` vs `SLUG_CONFLICT`) for both sequential and concurrent PG18 collisions.
```

```text
Review ID: ADR34-R2-011
Title: Recovery gaps: unbounded `503` on missing checkout, incomplete `billing:replay-event` override spec, unscheduled `reconcile-checkouts`, and missing Super-Admin ops API/UI
Category: Real Design Flaw
Severity: Medium
Confidence: High
Affected ADR Section: Sections 8, 13 (also WEBHOOK-FLOW.md §2; FAILURE-RECOVERY.md; IMPLEMENTATION-PLAN.md §1)
Affected Component: BillingWebhookController, ReplayWebhookEvent, ReconcileBillingCheckouts, routes/console.php, Super-Admin API

Evidence:
- `WEBHOOK-FLOW.md:44` says return `503 RETRY_LATER` for missing local checkout `(commit race window < 1h)` without defining what happens when event age `>= 1h`.
- `ADR-0034:246` and `FAILURE-RECOVERY.md:21-22,29` say use `billing:replay-event {event_id}` to honor expired checkouts or under/overpaid reviews, without defining override flags, `--reason`, or blocking replay on already-`processed` rows.
- `FAILURE-RECOVERY.md:33` alerts on `processing > 5 min` without specifying that `processing` must never be committed outside the atomic fulfillment TX (or having a lease reaper).
- `IMPLEMENTATION-PLAN.md` omits `apps/backend/routes/console.php` (where scheduled commands live; verified current file has 6 scheduled entries and no billing reconciliation job), omits the Stripe 30-day List Events outage recovery command referenced in `FAILURE-RECOVERY.md:35`, and omits the Super-Admin view/action referenced in `ADR-0034:123`.

Why:
- Returning `503` indefinitely for an unrecognized event (e.g., staging/prod sharing a gateway account, or deleted pre-ADR checkout) triggers 3 days of retries and risks Stripe auto-disabling the webhook endpoint.
- Without explicit `--override-*` flags + guard against `status === 'processed'`, `billing:replay-event` either fails again on `CHECKOUT_EXPIRED` or risks double-fulfillment.
- Without adding the command to `routes/console.php`, reconciliation will never execute automatically in production.

Potential Impact:
- Risk of webhook endpoint disablement on Stripe, inability to actually resolve `needs_reconciliation` events via CLI/UI, and silently unscheduled reconciliation.

Recommended Change:
- Cap `503 RETRY_LATER` strictly by `event.created` / `obj.created_at` age (`< 1h` → `503` + Redis-deduped inquiry job; `>= 1h` → commit `needs_reconciliation` with `MISSING_CHECKOUT` + P1 alert + `200`).
- Specify `billing:replay-event {event_id}` contract: forbid replaying `status === 'processed'`; require `--actor`, `--reason`, and explicit flags (`--allow-expired`, `--override-amount`) recorded to `AuditLog`.
- State explicitly that `status='processing'` is never committed outside the fulfillment transaction (only used in-TX / in-memory).
- Add `routes/console.php` (`Schedule::command('billing:reconcile-checkouts')->everyFifteenMinutes()->withoutOverlapping()`), an outage-recovery command for Stripe List Events (30d), and minimal read/action Super-Admin endpoints (or explicitly defer UI to follow-up PR) to `IMPLEMENTATION-PLAN.md`.

Validation Required:
- Tests verifying `< 1h` missing checkout returns `503`, `>= 1h` missing checkout returns `200 needs_reconciliation`, `billing:replay-event` refuses `processed` rows, and honors expired checkout only with `--allow-expired --reason`.
```

```text
Review ID: ADR34-R2-012
Title: `IdentifyTenant` ignores `subscription_status` (free post-refund access!) and ADR uses `'canceled'` vs repo-standard `'cancelled'` enum
Category: Real Design Flaw
Severity: Medium
Confidence: High
Affected ADR Section: Sections 7.2, 8, 10 (also DATA-MODEL-PROPOSAL.md §1; WEBHOOK-FLOW.md §3.1-3.2)
Affected Component: BillingFulfillmentService, IdentifyTenant, AnalyticsController, tenants.subscription_status

Evidence:
- `2026_09_24_000001_add_billing_and_provisioning_to_tenants_table.php:37` defines `subscription_status` enum as `['trialing', 'active', 'grace_period', 'suspended', 'cancelled']` (British double-`l`). Confirmed in `TenantController.php:212`, `AnalyticsController.php:74`, and across the repo (`KitchenOrder`, `MaintenanceTicket`, `StockAudit`, `jobs`).
- `apps/backend/app/Http/Middleware/IdentifyTenant.php:239-266` checks `$tenant->is_active` (`L239`) and `$tenant->subscription_expires_at` / `$tenant->grace_period_expires_at` (`L254-260`), **never** `$tenant->subscription_status`.
- `apps/backend/app/Http/Controllers/AnalyticsController.php:41` includes `subscription_status IN ('active','grace_period')` with `is_active = true` in billable MRR/ARR.
- ADR-0034:242 sets `subscription_status = 'grace_period'` or `'suspended'` on full refund/dispute without mandating `is_active = false` or updating `grace_period_expires_at`.

Why:
- Setting `subscription_status = 'grace_period'` on a refunded tenant while leaving `is_active = true` and `subscription_expires_at` untouched (e.g., 11 months in the future on a yearly plan!) leaves **full paid access enabled** for the entire remaining term AND keeps counting the refunded store in MRR/ARR!
- Using `'canceled'` in `pending_platform_checkouts` while `tenants.subscription_status` uses `'cancelled'` risks `22P02 invalid input value for enum` bugs during implementation.

Potential Impact:
- Free ongoing SaaS access after full refund/chargeback, inflated MRR/ARR metrics, and enum spelling errors.

Recommended Change:
- Specify exact column updates for every billing state transition:
  - Confirmed full refund / void / lost dispute (current period): `subscription_status = 'suspended'`, `is_active = false`, `grace_period_expires_at = null` (plus optional `suspended_reason` column so won disputes know whether to restore!).
  - Temporary grace period (payment failed / dispute opened if grace-based): `subscription_status = 'grace_period'`, `is_active = true`, `grace_period_expires_at = min(existing_grace, now()->addDays(3))` (Wait: note in `IdentifyTenant.php:256`, `grace_period_expires_at` overrides `expiresAt + 3d` so setting `grace_period_expires_at = now()->addDays(3)` **immediately** limits access to 3 days even if `subscription_expires_at` is in the future!).
- Standardize `'cancelled'` vs `'canceled'` across ADR-0034 or explicitly document the intentional mapping (`pending_platform_checkouts` vs `tenants.subscription_status` enum).

Validation Required:
- Feature test confirming a fully refunded *yearly* tenant immediately receives `403 TENANT_INACTIVE` from `IdentifyTenant` and drops from `AnalyticsController` MRR.
```

```text
Review ID: ADR34-R2-013
Title: `StoreSettingsController::changePlan()` on `main` is still unguarded, and `556fe76` retains partial-refund/minor-unit residual edge cases
Category: Real Design Flaw
Severity: Medium
Confidence: High
Affected ADR Section: Sections 3, 10, 14, 16 (also IMPLEMENTATION-PLAN.md header & PR 4)
Affected Component: StoreSettingsController::changePlan(), PlatformInvoice

Evidence:
- On current `main` (`90753df`), `apps/backend/app/Http/Controllers/Api/StoreSettingsController.php:240-289` directly assigns `$tenant->plan_id` without ANY payment check.
- On `integration/phase-8-critical-remediation` (`556fe76`, lines 312-326), `changePlan()` requires `status = 'paid'`, `amount >= requiredAmount - 0.01`, `UPPER(currency)`, non-null `paid_at`, and unexpired `period_end`.
- Under ADR-0034, partial refunds only flag `needs_reconciliation` on the webhook event without marking `platform_invoices`, and `amount` is `DECIMAL(10,2)` rather than `amount_cents`.

Why:
- If someone merges or branches ADR-0034 implementation PRs from `main` instead of `556fe76`, the free self-service upgrade exploit remains live even after hardening `BillingWebhookController`.
- Even on `556fe76`, a partially refunded invoice still passes `status = 'paid'` and `amount >= requiredAmount - 0.01` in `changePlan()`, allowing activation of a disputed/partially refunded tier.

Potential Impact:
- Free plan-upgrade bypass if base branch ordering is missed; residual tier activation on partially refunded invoices.

Recommended Change:
- Promote the **`556fe76` (`2b138ab`) merge/base-branch prerequisite** into ADR-0034 Sections 11, 13, and 16 as a **hard release gate**.
- Track `refunded_amount_cents` (default `0`) or `has_open_dispute` boolean on `platform_invoices`, and promote tightening `changePlan()` (compare `amount_cents - refunded_amount_cents >= expected_cents`, reject `has_open_dispute`) from "optional PR 4" to required before closing `MO7I-SEC-007`.

Validation Required:
- Regression test proving `BillingUpgradeSecurityTest` passes on the integrated branch and a partially refunded / disputed invoice returns `402 PAYMENT_REQUIRED` on `change-plan`.
```

```text
Review ID: ADR34-R2-014
Title: Minor inconsistencies & hardening details (`is_auth` vs `is_standalone_payment`/`is_capture`, `trustProxies` vs webhook throttle, `AuditLogService` redaction keys, test count drift, PII retention)
Category: Minor Enhancement
Severity: Low
Confidence: High
Affected ADR Section: Sections 7.2, 8, 9, 12 (also WEBHOOK-FLOW.md §3.1; TEST-STRATEGY.md §4; IMPLEMENTATION-PLAN.md §3)
Affected Component: BillingWebhookController, bootstrap/app.php, AuditLogService, pending_platform_checkouts

Evidence:
- `ADR-0034:240` checks `is_auth === false` (omits `is_standalone_payment === true || is_capture === true`); `WEBHOOK-FLOW.md:65` checks `(is_standalone_payment === true || is_capture === true)` (omits `is_auth === false`).
- `bootstrap/app.php` (both `main` and `556fe76`) has no `trustProxies()` configuration; `ADR-0034:267` adds `throttle:300,1` per IP/provider on webhooks without specifying payload byte cap.
- `apps/backend/app/Services/AuditLogService.php:11-22` `REDACTED_KEYS` lacks `hmac`, `signature`, `stripe-signature`, `pan`, `card`, `api_key`, `private_key`, `authorization`, `webhook_secret`.
- `TEST-STRATEGY.md:61-69` defines 7 PG18 concurrency tests while `IMPLEMENTATION-PLAN.md:58` says "All 5".
- `DATA-MODEL-PROPOSAL.md:26` stores `onboarding_payload` PII (`owner_name`, `owner_email`, `owner_phone`) with no purge/redaction schedule.
- `PAYMOB-STRIPE-COMPATIBILITY.md:78-81` cites only root `https://developers.paymob.com/` instead of deep doc URLs.

Why:
- Behind Nginx/Cloudflare without `trustProxies`, `$request->ip()` may resolve to the proxy IP (`127.0.0.1`), causing `throttle:300,1` to throttle legitimate provider bursts globally and logging proxy IPs in `AuditLog`.
- Incomplete `AuditLogService::REDACTED_KEYS` risks accidental leakage if metadata ever passes `hmac`, `pan`, or `signature`.

Potential Impact:
- Minor implementation ambiguity, possible false `429` throttling behind proxies, and hygiene/PII-retention drift.

Recommended Change:
- Unify Paymob fulfillment predicate in both ADR-0034 and `WEBHOOK-FLOW.md` to: `type === 'TRANSACTION' && success === true && pending === false && error_occured === false && is_voided === false && is_refunded === false && is_auth === false && (is_standalone_payment === true || is_capture === true)`.
- Verify/configure `trustProxies` in `bootstrap/app.php` (or key webhook throttle by provider + endpoint rather than IP alone), and define explicit payload size cap (e.g., `256KB` / Nginx `client_max_body_size 1m` on `/api/webhooks/*`).
- Expand `AuditLogService::REDACTED_KEYS` (e.g., `hmac`, `signature`, `stripe-signature`, `pan`, `card_number`, `api_key`, `private_key`, `webhook_secret`, `authorization`).
- Align concurrency test count (`7`) across `TEST-STRATEGY.md` and `IMPLEMENTATION-PLAN.md`, add `billing:prune-checkouts` retention rule for expired unfulfilled `onboarding_payload` PII (e.g., redact after 30–90 days), and replace Paymob root links with specific doc URLs (see §4).

Validation Required:
- Unit test on `AuditLogService` redaction of `hmac`/`pan`/`stripe-signature`; payload-oversize test returning `413`; proxy header IP resolution check in staging.
```

```text
Review ID: ADR34-R2-015
Title: Unvalidated production environment dependencies (PostgreSQL 18, Redis 7, provider regions/versions, pre-flight DB duplicates, mail transport)
Category: Environment Dependency
Severity: Medium
Confidence: High
Affected ADR Section: Sections 11, 13, 14 (also blockers.md)
Affected Component: Production VPS stack, Stripe/Paymob account configuration, staging DB

Evidence:
- `security-audit/remediation/integration/blockers.md:24-31` confirms PG 18 (`B-2`), Redis 7 (`B-3`), and Docker/Gotenberg (`B-4`) have not yet been executed in sandbox (prior suite ran on PG 16.16 without Redis).
- `config/services.php` currently has zero `stripe` or `paymob` entries; `SystemSetting::getDecrypted()` (`L39-43`) still returns raw ciphertext on `DecryptException`.
- Production Stripe webhook endpoint API version (`2025-03-31.basil` vs older pinned version) and Paymob regional host (`ksa.paymob.com` vs `accept.paymob.com`) are not yet recorded.
- Read-only pre-flight duplicate SQL checks on production `platform_invoices`, `tenants`, and `users` (`LOWER(email)`) have not been executed yet.

Why:
- Behavior of `CONCURRENTLY` index creation, `LOCK FOR UPDATE`, Redis `withoutOverlapping()`/`queue`, `config:cache`, and provider API payloads depends on these unverified runtime facts.

Potential Impact:
- Migration failure on pre-existing duplicate rows, Paymob wrong-region API failures, or broken Stripe parsing if endpoint version differs.

Recommended Change:
- Record confirmed Paymob regional base URL, Stripe endpoint API version, and production `mail.default` transport in deployment checklist.
- Execute read-only pre-flight SQL checks (including `SELECT LOWER(email), COUNT(*) FROM users GROUP BY LOWER(email) HAVING COUNT(*) > 1;`) and PG 18 + Redis 7 validation (`B-2`, `B-3`) plus Paymob Sandbox / Stripe Test Mode smoke tests before production cutover.

Validation Required:
- Recorded pre-flight SQL outputs (0 duplicates), PG 18 + Redis 7 CI/staging test logs, and Sandbox/Test-Mode end-to-end webhook logs.
```

---

## 14. Remaining Assumptions

1. **Unproven — Paymob account region & integration IDs:** Assumed KSA (`ksa.paymob.com`) and/or EGY (`accept.paymob.com`); exact active `integration_id` allowlist and API auth credentials (`api_key` vs `secret_key`) are unconfirmed.
2. **Unproven — Stripe endpoint API version:** Assumed `2025-03-31.basil` (or later); must confirm the actual pinned version on the Stripe Dashboard webhook endpoint (and note `2026-10-28.endive` adds `evidence_details.submission_method` on disputes).
3. **Unproven — Production DB cleanliness:** Pre-flight duplicate checks for `platform_invoices (gateway, external_reference)`, `tenants (stripe_subscription_id)`, `tenants (paymob_order_id)`, and `users (LOWER(email))` have not been run on production data.
4. **Unproven — CI SQLite version & PG 18 runtime:** Local CI SQLite version (`>= 3.35.0` for `RETURNING`) and staging PostgreSQL 18 / Redis 7 remain unverified (`B-2`, `B-3`).
5. **Unproven — Email transport for onboarding:** Assumed production `mail.default` is configured (not `log`) for post-payment password-setup links; `PasswordResetController.php:50-53` currently logs plaintext URLs in `log` mode.
6. **Out of Scope by Design:** Paymob Subscription API callbacks (`hmac` in JSON body), self-service Customer Portal plan changes, and multi-currency FX conversion (plan currency must strictly match checkout/payment currency).

---

## 15. Required Changes

Before `ADR-0034` can move to **`APPROVED`** (and before owner authorization to touch `BillingWebhookController.php`):

### Must-Fix Before Approval (Blocking — High Severity)
1. **Fix `pending_platform_checkouts` DDL contradiction (`ADR34-R2-004`):** Replace `ON DELETE SET NULL` or adjust the `CHECK` constraint so deleting a tenant with historical upgrade/renewal checkouts cannot raise PG `23514`.
2. **Fix Stripe `2025-03-31.basil` refund/dispute correlation & lifecycle (`ADR34-R2-002`):** Replace removed `charge.invoice` with `stripe_payment_intent_id` / `GET /v1/invoice_payments`; handle `charge.dispute.closed` (`won` / `lost` / `warning_closed`), `funds_reinstated`, and exclude `warning_needs_response` inquiries from suspension; guard stale refunds/disputes against killing newer renewed periods; track repeated partial refunds via `refund.id` / `refunded_amount_cents`; explicitly handle or formally defer `customer.subscription.deleted`/`updated`.
3. **Fix Paymob refund/partial-refund & Inquiry API spec (`ADR34-R2-001`):** Handle parent (`is_refunded`/`is_voided`) + child (`has_parent_transaction`, `parent_transaction`) refund callbacks without dropping 2nd partial refunds; document `intention_order_id`, regional `PAYMOB_BASE_URL`, `api_key` → `auth_token` exchange for `transaction_inquiry`, and latest-transaction ambiguity handling.
4. **Fix `ON CONFLICT DO NOTHING` unconditional `200 duplicate` (`ADR34-R2-006`):** Inspect the conflicting row's status (`processed` vs `failed` vs `processing` vs `rejected` vs `needs_reconciliation`) and constraint (`provider_event_id` vs `business_key`) before returning `200 duplicate`. Document `INVALID` concurrent index recovery and SQLite version requirement.
5. **Prevent duplicate concurrent checkouts & late plan clobbering (`ADR34-R2-005`):** Define active-checkout reuse/expiration policy, prevent older checkout webhooks from downgrading newer active plans or stranding dual Stripe subscriptions, and explicitly state `store_manager` + `TENANT_MISMATCH` authorization on `POST /api/billing/checkout`.
6. **Resolve out-of-order Stripe `invoice.paid` vs `checkout.session.completed` (`ADR34-R2-003`):** Define correlation when `invoice.paid` arrives first (e.g., `subscription_data.metadata.checkout_reference` verified against DB, or inquiry lookup) and verify subscription `status === 'active'`.
7. **Close reserved-subdomain webhook outage, `LOWER(email)` DB race, and undefined onboarding password-setup flow (`ADR34-R2-009`):** Bypass tenant-blocking checks (or subdomain lookup) for webhook routes in `IdentifyTenant`; reserve `'cashier'` and platform subdomains across all creation paths; add PG functional unique index `users_email_lower_unique`; concretely specify (with token schema/expiry/route/email) the post-payment invitation or password-setup flow and remove plaintext `reset_url` logging.

### Should-Fix in the Same ADR Revision (Medium Severity)
8. **Close lock-order & TOCTOU races (`ADR34-R2-008`):** Require `lockForUpdate()` + re-check in `CheckTenantSubscriptions`, unlocked read → `tenants` → `platform_invoices` order for refund/dispute webhooks, and transactional/immutability guards in `PlatformInvoiceController::update()`.
9. **Fix `platform_invoices` 3-decimal currencies, `invoice_number` race, empty `external_reference`, and `amount_cents` sync (`ADR34-R2-007`).**
10. **Align `IdentifyTenant` revocation semantics & `'cancelled'` vs `'canceled'` enum (`ADR34-R2-012`):** Mandate `is_active = false` + `subscription_status = 'suspended'` (or bounded `grace_period_expires_at`) and track `suspended_reason` for won-dispute restoration.
11. **Complete failure-recovery contract (`ADR34-R2-011`):** Cap `503` retries by event age (`< 1h`), define explicit `--allow-expired`/`--override-amount`/`--reason` flags on `billing:replay-event` (and block replaying `processed`), add `routes/console.php` scheduling + Stripe 30d outage recovery command + Super-Admin reconciliation scope.
12. **Promote `556fe76` base-branch gate & `changePlan()` partial-refund/dispute guard into ADR-0034 (`ADR34-R2-013`).**

### Recommended Hygiene (Low Severity)
13. **Fix remaining minor gaps (`ADR34-R2-010`, `ADR34-R2-014`):** Typed collision exceptions; unify Paymob predicate across ADR-0034 and `WEBHOOK-FLOW.md`; `trustProxies` + payload byte cap; expand `AuditLogService::REDACTED_KEYS`; align PG18 concurrency test count (`7`); add `onboarding_payload` PII purge TTL; add deep Paymob doc URLs.

---

## 16. Final Decision

```text
CHANGES REQUIRED
```

**Rationale:** `ADR-0034`'s overarching architecture (**Option A**: `pending_platform_checkouts` + `processed_webhook_events` + partial unique index on `platform_invoices` + fail-closed isolated verifiers) is strong and correctly preserves `platform_invoices.tenant_id NOT NULL` and existing plan-gate contracts. However, independent adversarial verification against the actual codebase, PostgreSQL schema rules, and official Paymob/Stripe documentation (`2026-12-31`) uncovered **7 High-severity real design flaws** (`ADR34-R2-001` through `006`, `009`), **5 Medium-severity real design flaws** (`ADR34-R2-007`, `008`, `011`, `012`, `013`), **1 Medium environment dependency** (`ADR34-R2-015`), and **2 Low hygiene/enhancement items** (`ADR34-R2-010`, `014`). Several of these defects would cause guaranteed runtime failures (`23514` on tenant delete, broken `charge.invoice` on Stripe `2025-03-31.basil`), silent data/retry loss (`ON CONFLICT` swallowing `failed`/`rejected`, dropped 2nd partial refunds), free ongoing access (post-refund `IdentifyTenant` mismatch), or platform-wide webhook outage (`slug = 'cashier'`).

Revise `ADR-0034` and its supporting design documents to resolve items #1–#12 above (and incorporate #13), then re-submit for a quick delta sign-off before granting owner implementation authorization for `BillingWebhookController.php` (`AGENTS.md:133`).
