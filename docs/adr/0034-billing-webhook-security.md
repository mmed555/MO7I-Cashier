# ADR-0034: Secure Billing Checkout, Webhook Verification, and Idempotent Subscription Provisioning

- **Status:** Proposed
- **Revision:** Rev 2.2.2 (Phase 8.6.6 — Final Documentation Corrections & Verification)
- **Date:** 2027-01-01 *(initial draft: 2026-12-31)*
- **Owner Approval:** Pending
- **Implementation Authorization:** Not Granted
- **Related Finding:** `MO7I-SEC-007` (Critical — CVSS 4.0: 9.1, Partially Fixed; `BillingWebhookController.php` blocked)
- **Required Base Branch & Commit:** `integration/phase-8-critical-remediation` @ **`556fe76`** *(branching from `main @ 90753df` is strictly prohibited; note `origin/main` moved to `242c511` as informational only — does NOT change the required base branch — see Sections 3, 11, 13, 16)*
- **Delivery Policy:** **Single Comprehensive PR** *(internal Stages 1–4 assembled into ONE final PR only after owner approval, authorization, full tests, and independent code review — see Sections 13, 16)*
- **Supersedes / Extends:** Extends [ADR-0011](./0011-automated-subscription-billing-and-provisioning.md) (Automated Subscription Billing and Tenant Provisioning)
- **Protected Path Notice:** `apps/backend/app/Http/Controllers/Api/BillingWebhookController.php` is protected under [`AGENTS.md:133`](../../AGENTS.md#L133) (*Direct payment webhook verification logic*). **No executable code, migration, or test has been modified by this ADR.**
- **Review History:**
  - Review #1 (Phase 8.6): `security-audit/remediation/billing-adr/INDEPENDENT-ADR-REVIEW.md`
  - Review #2 Adversarial (Phase 8.6.1): `security-audit/remediation/billing-adr/FINAL-APPROVAL-REVIEW.md` (`CHANGES REQUIRED` — 15 findings: 7 High, 5 Medium, 1 Medium Environmental, 2 Low)
  - Review #3 Independent Delta Review on Rev 2 (Phase 8.6.2): `security-audit/remediation/billing-adr/DELTA-REVIEW.md` (`READY WITH CONDITIONS` — reviewer `bd04ac83739e42f1701e0636a5ae47f5`; `11 RESOLVED`, `3 PARTIALLY RESOLVED`, `0 UNRESOLVED`, `1 ENVIRONMENTAL`; 7 findings `ADR34-DR-001`..`007` folded into `Rev 2.1`)
  - Review #4 Fresh Independent Verification on Rev 2.1 (Phase 8.6.3): `security-audit/remediation/billing-adr/REV-2.1-INDEPENDENT-VERIFICATION.md` (`APPROVED WITH CONDITIONS` — reviewer `eebefe37dbde7b300f1476f3d25a157b`; `0` Critical, `0` High, `4` Medium, `3` Low; all 7 findings `ADR34-V21-001`..`007` resolved in `Rev 2.2`)
  - Review #5 Fresh Independent Delta Review on Rev 2.2 (Phase 8.6.4): `security-audit/remediation/billing-adr/REV-2.2-DELTA-REVIEW.md` (`APPROVED WITH CONDITIONS` — reviewer `94a2fbf5715904c0704f504b9fd46248`; `0` Critical, `0` High, `0` Medium, `2` Low + `1` Low/Info)
  - Review #6 Fresh Independent Verification on Rev 2.2.1 (Phase 8.6.5): `security-audit/remediation/billing-adr/REV-2.2.1-VERIFICATION.md` (`APPROVED WITH CONDITIONS` — reviewer `d06db2aca950cfd431a4060767d9ba5c`; `0` Critical, `0` High, `0` Medium, `2` Low + `2` Info; `ADR34-V221-001`..`004` resolved in `Rev 2.2.2`, pending fresh independent Rev 2.2.2 verification)
  - Change Log: `security-audit/remediation/billing-adr/REVISION-LOG.md`
  - Consolidated Report: `security-audit/remediation/billing-adr/REVISION-AND-DELTA-REPORT.md`
- **Supporting Analysis Package:** `security-audit/remediation/billing-adr/` (local audit package, intentionally untracked in Git)

```text
Status: Proposed
Owner Approval: Pending
Implementation Authorization: Not Granted
Production Decision: NO-GO
```

---

## 1. Title

**Secure Billing Checkout, Webhook Verification, and Idempotent Subscription Provisioning**

---

## 2. Status

**`Proposed`** — Revised (`Rev 2.2.1` → `Rev 2.2.2`) to close the 2 Low + 2 Info findings from Phase 8.6.5 (`ADR34-V221-001`..`004`) while preserving the mandatory **Single-PR Policy** and all prior controls. `Rev 2.2.2` awaits a fresh independent verification, explicit owner review and approval, and separate implementation authorization for the protected webhook controller.

---

## 3. Context

During Phase 8 security remediation and Phase 8.5 controlled integration (`integration/phase-8-critical-remediation` @ `556fe76`), `MO7I-SEC-007` was split into two parts:

1. **Completed Half on Integration Branch ONLY (`2b138ab`, in `556fe76`):** `StoreSettingsController::changePlan()` enforces `402 PAYMENT_REQUIRED` unless a verified, paid, unexpired, matching-currency `PlatformInvoice` covers the requested plan and billing cycle. Covered by `BillingUpgradeSecurityTest` (3/3 passing on PostgreSQL 16.16).
   - **CRITICAL Base-Branch Warning (`ADR34-R2-013`):** On current `main` (`90753df`), `StoreSettingsController::changePlan()` (`L240-289`) is **still completely unguarded**. The single comprehensive implementation PR **must** branch from `integration/phase-8-critical-remediation` (`556fe76`), never `main @ 90753df`.
   - **Residual `changePlan()` Edge Case (`ADR34-R2-013`, `ADR34-DR-007`, `ADR34-V21-007`, `ADR34-V221-001`):** Even on `556fe76`, `changePlan()` checks `status = 'paid'` and float `amount >= requiredAmount - 0.01`, which would still accept a **partially refunded** or **disputed** invoice. Tightening `changePlan()` to check integer `amount_cents - refunded_amount_cents >= expected_cents` and `has_open_dispute = false` is **mandatory** before closing `MO7I-SEC-007`. If `amount_cents IS NULL` on a legacy unbackfilled row, compute `computed_cents` via `CurrencyAmount` **only** when `amount` is a positive exact decimal string matching the known ISO-4217 exponent (`0`/`2`/`3`, zero rounding) AND `refunded_amount_cents <= computed_cents` (equivalently fail closed `402 PAYMENT_REQUIRED` when `refunded_amount_cents > computed_cents` or `computed_cents - refunded_amount_cents < expected_cents`); never coerce `(int) null === 0`. `CurrencyAmount` **MUST NOT reuse `CurrencyHelper::resolveCode()` (`L34`)**, which silently defaults unknown currency codes to `'SAR'`. *(Example for `100.00 SAR` (`computed_cents = 10000`, `expected_cents = 10000`): partial refund `3000` → `10000 - 3000 = 7000 < 10000` blocks `changePlan()`; full refund `10000` → `status = 'refunded'` blocks `changePlan()`; failed refund (`refund.failed` live recompute `sum = 0`) → `10000 - 0 >= 10000` allows `changePlan()` if no open dispute.)*
2. **Open Blocker (`B-1`, Untouched):** `apps/backend/app/Http/Controllers/Api/BillingWebhookController.php` remains byte-for-byte untouched due to `AGENTS.md:133`. Direct inspection confirmed **10 core defects** plus **supporting-layer defects**:

| # | Defect | Exact Location | Risk |
|---|---|---|---|
| D-1 | **Fail-open webhook signatures** (`return ! app()->isProduction()`) when secret is empty | `BillingWebhookController.php:290-292, 341-343` | Complete webhook forgery in `testing`, `staging`, `local`, or misconfigured production |
| D-2 | **Paymob signature weaknesses**: accepts `hmac` from query, header, **or** body; accepts non-standard raw-body SHA-512 fallback; skips `type === 'TRANSACTION'` and lifecycle checks | `BillingWebhookController.php:181, 345-363` | Signature confusion, non-transaction processing, fulfillment on pending/voided/refunded payments |
| D-3 | **Paymob unsigned metadata forgery**: trusts `$obj['order']['data']` outside Paymob's 20-field HMAC | `BillingWebhookController.php:185-197, 365-391` | Converting a 1 SAR receipt into an Enterprise yearly subscription |
| D-4 | **No server-side pending checkout & `NOT NULL` schema constraint**: `platform_invoices.tenant_id` is `NOT NULL` and no checkout-initiation endpoint exists | `2026_11_24_220001_create_platform_invoices_table.php:16` | Blocks pre-payment binding for new-tenant onboarding |
| D-5 | **Missing PostgreSQL unique constraint**: `platform_invoices.external_reference` has only a **non-unique** `btree` index | `2026_11_24_220001_create_platform_invoices_table.php:22` | Concurrent webhook deliveries race past `first()` / `lockForUpdate()->exists()` when 0 rows exist |
| D-6 | **Stripe `checkout.session.completed` gaps**: skips `payment_status === 'paid'`, `amount_total`, and `currency` checks; trusts `metadata['plan_id'] ?? 1`; provisions **before** idempotency | `BillingWebhookController.php:42-86` | Unpaid fulfillment, underpayment, arbitrary plan selection, infinite replay |
| D-7 | **Stripe `invoice.payment_succeeded` bugs**: always adds `addMonth()`, ignores period end and `amount_paid`, updates tenant **before** idempotency, ignores `event.id` | `BillingWebhookController.php:88-128` | Replay extensions, yearly downgrade to 1 month, double-counting |
| D-8 | **Stripe `invoice.payment_failed` out-of-order hazard**: no idempotency or period guard | `BillingWebhookController.php:130-160` | Late/replayed failure downgrades a newly renewed `active` tenant to `grace_period` |
| D-9 | **Existing-tenant upgrade bug**: `provisionTenantFromPayment()` never updates `plan_id` or `subscription_plan`, and uses an unsafe `orWhere` closure | `BillingWebhookController.php:233-261` | Paid upgrades silently fail to unlock quotas across all 5 plan gates |
| D-10 | **Config caching & secret fallback hazards**: direct `env()` calls return `null` when `config:cache` is active; `SystemSetting::getDecrypted()` returns raw ciphertext on `DecryptException` | `BillingWebhookController.php:286-287, 337-338`; `config/services.php`; `SystemSetting.php:39-43` | Broken production secret resolution and degraded secret hygiene |

**Supporting-Layer Defects Directly Verified in Code:**
- **`TenantProvisioningService::provisionOwnerUser()` (`L244-247`):** Silently returns any existing `User` matching `email` without checking `tenant_id`/`user_type` (cross-tenant account hijack vector).
- **`IdentifyTenant.php` & `bootstrap/app.php:17-19` (`ADR34-R2-009`, `ADR34-R2-012`):** `IdentifyTenant` is prepended to **all** `api/*` routes including `api/webhooks/stripe` and `api/webhooks/paymob`; **`'cashier'`** (`cashier.muqtaren.com`) and platform subdomains are **not reserved** in `IdentifyTenant` or `TenantProvisioningService`; and `IdentifyTenant` checks `is_active` / `grace_period_expires_at` rather than `subscription_status`.
- **`users.email` case-sensitive uniqueness (`0001_01_01_000000_create_users_table.php:17`):** No PG functional unique index `ON users (LOWER(email))`; `SignupController.php:47` uses case-sensitive `unique:users,email`.
- **`PasswordResetController.php:50-53`:** Logs plaintext `reset_url` when `mail.default === 'log'`.
- **`platform_invoices.amount` (`DECIMAL(10,2)`) vs active 3-decimal currencies (`ADR34-R2-007`):** `SignupController.php:21` and `CurrencyHelper.php:14-23` **already enable `KWD`, `BHD`, and `OMR`**.
- **`invoice_number` race (`BillingWebhookController.php:444-446`, `PlatformInvoiceController.php:249-251`):** `INV-Ymd-{4-char}` with non-atomic `exists()` loop risks `23505` / poisoned PG tx (`25P02`).
- **Concurrency gaps (`ADR34-R2-008`):** `CheckTenantSubscriptions.php:36-96` updates tenants unlocked (TOCTOU lost update); `PlatformInvoiceController::update()` (`L112-159`) has no `DB::transaction()` or `lockForUpdate()`.
- **`TenantController::destroy()` (`L283`):** Performs hard `$tenant->delete()` (impacts `pending_platform_checkouts` FK design — `ADR34-R2-004`).
- **`AuditLogService.php:11-22`:** `REDACTED_KEYS` omits `hmac`, `signature`, `stripe-signature`, `pan`, `card_number`, `api_key`, `private_key`, `webhook_secret`, `auth_token`, `authorization`.
- **Enum spelling (`2026_09_24_000001_add_billing_and_provisioning_to_tenants_table.php:37`):** Database enum uses British **`'cancelled'`** (confirmed in `TenantController.php:212`, `AnalyticsController.php:74`).

**Official Provider Documentation Verified (`2026-12-31` & `2027-01-01`):**
- **Paymob:** Transaction Processed Callback (`POST`, `type: "TRANSACTION"`) sends `hmac` in query parameter (`?hmac=...`, HMAC-SHA-512 over 20 lexicographically sorted `obj` fields, lowercase booleans). `POST /v1/intention/` returns **`intention_order_id`** (the HMAC-covered `obj.order.id`). Refund API (`POST /api/acceptance/void_refund/refund`) triggers callbacks on parent (`is_refunded: true`) **and** child refund transactions (`has_parent_transaction: true`, `parent_transaction: <parent_id>`). Transaction Inquiry (`POST /api/ecommerce/orders/transaction_inquiry`) requires a **separate `auth_token`** (from `api_key`, **1h expiry**), regional `PAYMOB_BASE_URL` (`accept`/`ksa`/`uae`/`oman`), and returns **only the latest transaction**. Exact transaction lookup uses `GET /api/acceptance/transactions/{id}` with `Authorization: Bearer <auth_token>` *(standalone portal page & child void `is_void` vs `is_voided` remain Paymob Sandbox verification items under `ADR34-R2-015`)*.
- **Stripe (`2025-03-31.basil`):** Raw-body `Stripe-Signature` (`t`, multi-`v1`, HMAC-SHA-256, `300s` tolerance). **`2025-03-31.basil` REMOVED `charge.invoice`, `payment_intent.invoice`, and the `invoice.paid` boolean field** *(distinct from the `invoice.paid` webhook event!)*, replacing invoice correlation with **`GET /v1/invoice_payments?payment[type]=payment_intent&payment[payment_intent]=...`**; subscription ID moved to `invoice.parent.subscription_details.subscription` (when `parent.type === 'subscription_details'`). `invoice.amount_paid` includes out-of-band payments. `refund.created`, `refund.updated`, **and `refund.failed`** (`2024-10-28.acacia`+) expose unique `re_...` IDs; `GET /v1/refunds?charge={ch_id}` defaults to **`limit=10`** (max `100`, cursor-paginated via `has_more` + `starting_after`). `charge.dispute.created` fires for both formal disputes and `warning_needs_response` inquiries (no funds withdrawn); `charge.dispute.closed` emits `won` / `lost` / `warning_closed`; `charge.dispute.funds_withdrawn` / `funds_reinstated` track fund movement.

---

## 4. Decision Drivers

1. **Security (Fail-Closed):** Zero unauthenticated webhook acceptance in any environment; strict provider-specific cryptographic verification.
2. **Financial Integrity:** Authoritative integer minor-unit (`amount_cents`) and ISO-4217 currency verification (including `0`, `2`, and `3`-decimal currencies); zero float math for financial comparisons.
3. **Multi-Tenant Isolation:** Strict binding of every payment to its owning tenant; no reserved-subdomain webhook takeover; case-insensitive `LOWER(email)` uniqueness; zero cross-tenant user attachment.
4. **PostgreSQL 18 Native Integrity:** Atomic transactions, universal lock ordering, **zero outbound HTTP inside `DB::transaction()` / row locks**, savepoint-safe `23505` handling, valid `CHECK`/`FK` invariants, and concurrent index recovery (`indisvalid`).
5. **Strict Idempotency Without Silent Event Loss:** At-most-once fulfillment **plus** conflict-status inspection so `failed`, `processing`, `rejected`, and `needs_reconciliation` events are never silently swallowed.
6. **Accurate Refund, Dispute & Out-of-Order Lifecycles:** Distinct keys per partial refund; paginated refund recomputation + `refund.failed`; safe dispute inquiry vs formal chargeback vs `won`/`lost` handling; stale-refund protection (incl. manual renewals); out-of-order `invoice.paid` correlation.
7. **Backward Compatibility:** Preserve `platform_invoices.tenant_id NOT NULL` for `AnalyticsController`, `PlatformInvoiceController`, manual payments, and Super-Admin UI; preserve existing plan gates.
8. **Operational Recoverability:** Bounded `503` retries (`< 1h`), explicit `billing:replay-event` override contract (blocked on PII-redacted checkouts), scheduled reconciliation/pruning, durable queued jobs, and Stripe 30-day outage recovery.
9. **Minimal Complexity:** Zero new Composer dependencies (`hash_hmac` + Laravel `DB` + HTTP client).

---

## 5. Considered Options

| Criterion | **Option A: `pending_platform_checkouts` + `processed_webhook_events` + Partial UNIQUE on `platform_invoices`** *(Recommended — Retained)* | Option B: Reuse `platform_invoices` as-is | Option C: Alter `platform_invoices.tenant_id` Nullable |
|---|---|---|---|
| New-tenant onboarding (`tenant_id NULL` pre-payment) | Cleanly supported in `pending_platform_checkouts` | **Impossible** (`tenant_id NOT NULL`) | Breaks `tenant_id NOT NULL` invariant |
| `AnalyticsController` / `PlatformInvoiceController` impact | **None** (`platform_invoices` stays clean) | None | High (every query must guard `NULL tenant_id`) |
| 0-row PG race & event-level dedup | **Closed** by unique indexes + conflict-status inspection | **Broken** | Incomplete |
| Partial refunds, disputes & non-terminal audit trail | **Complete** (`refunded_amount_cents`, `has_open_dispute`, `processed_webhook_events`) | None | Pollutes core ledger |
| Post-payment password setup | Dedicated `password_setup_tokens` (72h UTC single-use, hashed) | Missing | Missing |
| Migration risk | Additive only (no destructive changes on core ledger) | None (unsafe) | Destructive alteration |

**Decision:** **Option A** is retained and hardened to resolve every Phase 8.6.1, 8.6.2, and 8.6.3 finding.

---

## 6. Proposed Decision

Adopt **hardened Option A** with a strictly isolated, fail-closed pipeline:

1. **Authoritative Pre-Payment Checkouts (`pending_platform_checkouts`):**
   - `POST /api/billing/checkout` (middleware: `auth:sanctum`, `store_manager`, `throttle:10,1`): derives `tenant_id` **strictly** from `$request->user()->tenant_id` (ignoring client-supplied `tenant_id`); enforces `TENANT_REQUIRED` (`403`) and `TENANT_MISMATCH` (`403`) if `current_tenant_id !== $user->tenant_id` (for non-super-admins).
   - `POST /api/public/onboarding/checkout` (throttled public route): validates DNS-label slug regex (`/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/`), rejects `RESERVED_SUBDOMAINS` (including `'cashier'`), normalizes `owner_email_lower = strtolower(trim($email))` and `store_slug_lower`, checks collisions against `users`/`tenants`/active checkouts, and stores minimal PII (no plaintext passwords).
   - **Active-Checkout Idempotency & Superseding (`ADR34-R2-005`, `ADR34-DR-005`, `ADR34-V21-005`):**
     - Active = `status IN ('initiated','awaiting_payment','awaiting_async_payment') AND expires_at > now()`.
     - Same `(tenant_id, purpose, plan_id, billing_period, gateway)` → **reuse** existing active checkout (`200 OK`).
     - Different plan/period/gateway → under `tenants FOR UPDATE` (or advisory lock), mark prior local row `'cancelled'` with `superseded_by_checkout_id`, issue the new checkout, commit, and dispatch **durable queued `ExpireStripeCheckoutSessionJob`** `afterCommit` (with retry/backoff — never an inline closure, never holding `tenants FOR UPDATE` across HTTP). Do **NOT** treat HTTP `400` as blanket success: distinguish already-`complete` / already-`expired` (specific Stripe error code or session `GET`) from malformed/unexpected `400` errors (log + alert ops). For `onboarding`, sweep expired active rows matching **both** `owner_email_lower` and `store_slug_lower` using deterministic **`ORDER BY id`** (`FOR UPDATE`) to prevent deadlock. Any late payment on a superseded/older checkout routes to `needs_reconciliation` (`SUPERSEDED_CHECKOUT_PAID`) without downgrading an active newer plan or overwriting `stripe_subscription_id`.
   - **TTL Policy:** `30 minutes` for `onboarding` (prevents slug/email squatting), `24 hours` for `upgrade`/`renewal` (Stripe Checkout Session bounds: `30m` min, `24h` max).
   - **Gateway Identifiers Persisted Before Redirect:**
     - **Stripe:** `gateway_checkout_id = cs_...`, `client_reference_id = checkout_reference`, **`subscription_data.metadata.checkout_reference = checkout_reference`** (and `metadata.checkout_reference`) for out-of-order `invoice.paid` correlation (`ADR34-R2-003`).
     - **Paymob:** `paymob_order_id = intention_order_id` (returned by `POST /v1/intention/` — **the only order identifier covered by Paymob's 20-field HMAC!**) + `special_reference = checkout_reference`.
2. **Webhook Routing Isolation (`ADR34-R2-009`):**
   - `IdentifyTenant` resets container/config tenant context and **explicitly skips** tenant lookup, `KillSwitch` tenant-blocking, `is_active`, and `subscription_expires_at` checks for `api/webhooks/stripe` and `api/webhooks/paymob` (while enforcing fail-closed HMAC verification in `BillingWebhookController`).
   - Expand shared `RESERVED_SUBDOMAINS` constant (`'cashier'`, `'webhooks'`, `'webhook'`, `'billing'`, `'super-admin'`, `'superadmin'`, `'mail'`, `'smtp'`, `'status'`, `'support'`, `'docs'`, `'cdn'`, `'assets'`, `'auth'`, `'login'`, `'signup'`, `'register'`, `'pos'`, `'static'`, `'media'`, `'ns1'`, `'ns2'`, plus existing 6) across `IdentifyTenant`, `CheckoutService`, `SignupController`, `TenantProvisioningService`, and `TenantController`.
3. **Provider-Isolated Verifiers & Normalizers:**
   - `StripeWebhookVerifier` + `StripeEventNormalizer` (pure PHP, zero `stripe/stripe-php` dependency, `2025-03-31.basil` compliant, `refund.created`/`updated`/`failed` + paginated `/v1/refunds`)
   - `PaymobWebhookVerifier` + `PaymobEventNormalizer` (20-field HMAC-SHA-512, query-only `hmac`, parent/child refund separation + outside-TX 8-field HTTPS verify)
   - `NormalizedWebhookEvent` (immutable DTO)
   - `BillingFulfillmentService` (atomic TX, zero outbound HTTP inside locks, conflict-status inspection, universal lock ordering, savepoint safety, stale & PII-redaction guards)
   - `CurrencyAmount` (exact integer minor units using ISO-4217 exponent map `0`/`2`/`3`; zero float math; **MUST NOT reuse `CurrencyHelper::resolveCode()` (`L34`)**, which silently defaults unknown currency codes to `'SAR'` — throw & log warning on unknown codes! — `ADR34-V21-007`)
4. **Fail-Closed Secret Resolution & `config/services.php`:**
   - Add `services.stripe.*` (`secret_key`, `webhook_secret`, `tolerance_seconds`, `api_version`) and `services.paymob.*` (`secret_key`, `api_key`, `hmac_secret`, `allowed_integration_ids`, `base_url` allowlist: `accept`/`ksa`/`uae`/`oman`).
   - Fix `SystemSetting::getDecrypted()` to log alert and return `null` on `DecryptException` (never raw ciphertext).
   - Empty/missing secret returns `401` in **all** environments.
5. **Post-Payment Password Setup Flow (`ADR34-R2-009`, `ADR34-DR-006`, `ADR34-V21-006`, `ADR34-V22-002`):**
   - Dedicated `password_setup_tokens` table (hashed token, `tenant_id FK CASCADE`, `email_lower`, `72h` **UTC** TTL via `Carbon::now('UTC')` / PG `TIMESTAMPTZ`, single-use `used_at`, index `(user_id, tenant_id)`).
   - **Critical `Str::random(12)` Rule (`ADR34-V22-002`):** `TenantProvisioningService.php:47` **always** populates `users.password` with a random temporary password (`Str::random(12)`), unknown to the customer. Therefore `users.password !== null` **MUST NEVER** be treated as onboarding completion! The **sole authoritative completion signal** is `EXISTS (SELECT 1 FROM password_setup_tokens WHERE user_id = ? AND tenant_id = ? AND used_at IS NOT NULL)` (rows with `used_at IS NOT NULL` are retained as audit proof).
   - On onboarding fulfillment, `DB::afterCommit` dispatches queued **`SendOnboardingInvitationJob`** *(**new — does NOT exist yet** on disk in `apps/backend/app/Jobs/`)*, which: (a) checks `EXISTS (... WHERE user_id = ? AND tenant_id = ? AND used_at IS NOT NULL)` and skips cleanly if already completed (safe for at-least-once queue redelivery), (b) inside a short TX **`DELETE`s prior unused tokens** (`WHERE user_id = ? AND tenant_id = ? AND used_at IS NULL` — **never** sets `used_at` on revoked/superseded links, keeping `used_at IS NOT NULL` strictly pure!), (c) generates the 256-bit CSPRNG token **inside `handle()`** (keeping raw tokens off Redis/`jobs`/`failed_jobs` payloads) and stores only the SHA-256 `token_hash` (UTC `72h`), and (d) sends `/setup-password?token=...&email=...` (emit **`Referrer-Policy: no-referrer`** on `/setup-password` and redact `token` query param in Nginx/proxy access logs).
   - `POST /api/auth/setup-password` wraps atomic `UPDATE password_setup_tokens SET used_at = ? WHERE token_hash = ? AND email_lower = ? AND used_at IS NULL AND expires_at > ?` AND `users.password` update inside **`DB::transaction()`**, strictly asserting **`$affected === 1`** (UTC timestamps). Expired tokens fail with `$affected === 0` (`422 SETUP_TOKEN_INVALID_OR_EXPIRED`); concurrent consumers race on the same row lock so at most one succeeds; failed password saves roll back `used_at`. Expired invites use a safe rate-limited resend flow that deletes prior `used_at IS NULL` tokens (never reveals account existence).
   - Block token leakage in logs & exceptions; fix `PasswordResetController.php:50-53` so plaintext `reset_url` / `setup_url` is **never logged** in staging/production (`mail.default === 'log'` emits redacted metadata only).
6. **Hardening Supporting Writers & `changePlan()` (`ADR34-R2-007`, `008`, `012`, `013`, `ADR34-DR-004`, `007`, `ADR34-V21-004`, `007`, `ADR34-V22-003`):**
   - `TenantProvisioningService::provisionOwnerUser()` throws typed `OwnerEmailCollisionException` (and `resolveSlugAndSubdomain()` throws `SlugCollisionException` / `ReservedSubdomainException`); never falls back to synthetic `"owner-{$slug}@mo7i.local"` (`L45`) on PII-redacted checkouts.
   - `CheckTenantSubscriptions::handle()` locks each tenant (`FOR UPDATE`), re-verifies expiry conditions inside `DB::transaction()`, and **overwrites `suspended_reason = 'grace_expired'`** when grace lapses (explicitly blocking auto-restore after dispute grace expires).
   - `PlatformInvoiceController` normalizes `external_reference` (`''` → `NULL`) and lowercase `gateway`, replaces `Str::random(4)` with PG sequence `platform_invoice_number_seq`, syncs `amount_cents`, locks `tenants` → `platform_invoices` on `update()`, and forbids mutating gateway-sourced invoice core columns. **`PlatformInvoiceController::recordManualPayment()` (`L190-196`)** MUST also advance **`last_paid_period_end`** monotonically to `$newExpiresAt` and clear **`suspended_reason = null`** so a prior gateway invoice refund cannot falsely suspend a manually renewed tenant (`ADR34-V21-004`).
   - `StoreSettingsController::changePlan()` compares integer `amount_cents - refunded_amount_cents >= expected_cents` (if `amount_cents IS NULL`, compute via `CurrencyAmount` **only** when `amount` is a positive exact decimal string matching known ISO-4217 exponent with zero rounding and `refunded_amount_cents <= computed_cents`; otherwise **fail closed `402 PAYMENT_REQUIRED`**) and rejects `has_open_dispute = true` / `refunded` / `void` invoices.
   - `TenantController::destroy()` refuses hard deletion (`409 TENANT_HAS_BILLING_RECORDS`) if any `pending_platform_checkouts` row references the tenant (`ON DELETE RESTRICT`). **`TenantController::update()` (`L191-257`)** — because `is_active` and `subscription_status` use `'sometimes'` — evaluates **effective post-update values** (`$effectiveIsActive = $validated['is_active'] ?? $tenant->is_active; $effectiveStatus = $validated['subscription_status'] ?? $tenant->subscription_status;`): if `$effectiveIsActive === false` or `in_array($effectiveStatus, ['suspended', 'cancelled'], true)`, force `is_active = false`, `grace_period_expires_at = null`, and `suspended_reason = 'admin_manual'`; on explicit manual reactivation (`$effectiveIsActive === true && $effectiveStatus === 'active'` from a previously suspended/cancelled/inactive state), **clear `suspended_reason = null` and `grace_period_expires_at = null`** (`ADR34-V22-003`).

---

## 7. Data Model

*(Proposed only — NOT yet created or migrated. Full DDL & pre-flight SQL in `security-audit/remediation/billing-adr/DATA-MODEL-PROPOSAL.md`.)*

### 7.1 Entity Relationship Diagram

```mermaid
erDiagram
    TENANTS ||--o{ PLATFORM_INVOICES : "billed via"
    TENANTS ||--o{ PENDING_PLATFORM_CHECKOUTS : "upgrades/renews (RESTRICT)"
    TENANTS ||--o{ PASSWORD_SETUP_TOKENS : "onboarding invite"
    SUBSCRIPTION_PLANS ||--o{ PENDING_PLATFORM_CHECKOUTS : "snapshots (RESTRICT)"
    SUBSCRIPTION_PLANS ||--o{ PLATFORM_INVOICES : "references"
    PENDING_PLATFORM_CHECKOUTS ||--o| PLATFORM_INVOICES : "fulfilled into"
    PENDING_PLATFORM_CHECKOUTS ||--o| PENDING_PLATFORM_CHECKOUTS : "superseded_by"
    PROCESSED_WEBHOOK_EVENTS }o--o| PENDING_PLATFORM_CHECKOUTS : "correlates"
    PROCESSED_WEBHOOK_EVENTS }o--o| PLATFORM_INVOICES : "creates/updates"
    PROCESSED_WEBHOOK_EVENTS }o--o| TENANTS : "affects"
```

### 7.2 New Table: `pending_platform_checkouts`
- **Core keys:** `id`, `checkout_reference` (`VARCHAR(64) UNIQUE`), `gateway` (`stripe`|`paymob`), `gateway_checkout_id` (`VARCHAR(128) NULL`), `paymob_order_id` (`VARCHAR(64) NULL`), `stripe_subscription_id` (`VARCHAR(128) NULL`).
- **Binding & Snapshot:** `purpose` (`onboarding`|`upgrade`|`renewal`), `tenant_id` (`BIGINT NULL FK -> tenants(id) ON DELETE RESTRICT` — **fixes `ADR34-R2-004`!**), `plan_id` (`BIGINT NOT NULL FK -> subscription_plans(id) ON DELETE RESTRICT`), `plan_slug_snapshot`, `billing_period` (`monthly`|`yearly`), `expected_amount_cents` (`BIGINT NOT NULL CHECK > 0`), `expected_currency` (`VARCHAR(3) NOT NULL`), `currency_exponent` (`SMALLINT NOT NULL DEFAULT 2`), `owner_email_lower` (`VARCHAR(255) NULL`), `store_slug_lower` (`VARCHAR(120) NULL`), `onboarding_payload` (`JSONB NULL` — minimal fields, no plaintext passwords, purged on TTL), `pii_redacted_at` (`TIMESTAMPTZ NULL` — set when `billing:prune-checkouts` redacts terminal `onboarding` PII, **`ADR34-DR-001`**).
- **Lifecycle (British `'cancelled'` harmonized — `ADR34-R2-012`):** `status` (`initiated`|`awaiting_payment`|`awaiting_async_payment`|`fulfilled`|`expired`|`cancelled`|`failed`|`needs_reconciliation`), `superseded_by_checkout_id` (`BIGINT NULL FK -> pending_platform_checkouts(id) ON DELETE SET NULL`), `expires_at` (`TIMESTAMPTZ`), `consumed_at` (`TIMESTAMPTZ NULL`), `fulfilled_tenant_id` (`FK -> tenants ON DELETE SET NULL`), `fulfilled_invoice_id` (`FK -> platform_invoices ON DELETE SET NULL`), `created_by` (`FK -> users ON DELETE SET NULL`), `timestamps`.
- **Invariant Check (Tightened for `ON DELETE RESTRICT` & `billing:prune-checkouts` — `ADR34-R2-004`, `ADR34-DR-001`, `ADR34-V21-003`):**
  ```sql
  CHECK (
    (purpose = 'onboarding' AND tenant_id IS NULL AND (
      (pii_redacted_at IS NULL AND onboarding_payload IS NOT NULL AND owner_email_lower IS NOT NULL AND store_slug_lower IS NOT NULL)
      OR (pii_redacted_at IS NOT NULL AND onboarding_payload IS NULL AND owner_email_lower IS NULL AND store_slug_lower IS NULL AND status IN ('expired', 'cancelled', 'failed', 'fulfilled'))
    ))
    OR (purpose IN ('upgrade', 'renewal') AND tenant_id IS NOT NULL)
  )
  ```
- **FK Deletion Policy Comparison (`ADR34-R2-004`):**

| Policy | PG `23514` Safe? | Audit Integrity | Prevents Upgrade→Onboarding Drift? | Verdict |
|---|---|---|---|---|
| **`ON DELETE RESTRICT`** *(Chosen)* | **Yes** | **Full** | **Yes** | **Recommended** (blocks hard delete of billed tenants with `409 TENANT_HAS_BILLING_RECORDS`; deactivate via `is_active = false`, `subscription_status = 'cancelled'`) |
| `ON DELETE SET NULL` | **NO** (`23514` violation!) | Broken | NO | Rejected |
| `ON DELETE CASCADE` | Yes | **Lost** (wipes checkout audit) | Yes | Rejected |
| Soft Delete (`tenants.deleted_at`) | Yes | Full | Yes | Compatible future enhancement (no immediate scope creep across `TenantScope`) |

- **Unique Constraints & Partial Active Indexes (`ADR34-R2-005`):**
  - `UNIQUE (checkout_reference)`
  - `UNIQUE (gateway, gateway_checkout_id) WHERE gateway_checkout_id IS NOT NULL`
  - `UNIQUE (paymob_order_id) WHERE paymob_order_id IS NOT NULL`
  - `UNIQUE (tenant_id, purpose) WHERE tenant_id IS NOT NULL AND status IN ('initiated','awaiting_payment','awaiting_async_payment')` *(note: no `now()` in PG partial index; expired rows swept to `'expired'` before insert & via cron)*
  - `UNIQUE (owner_email_lower) WHERE purpose = 'onboarding' AND owner_email_lower IS NOT NULL AND status IN ('initiated','awaiting_payment','awaiting_async_payment')`
  - `UNIQUE (store_slug_lower) WHERE purpose = 'onboarding' AND store_slug_lower IS NOT NULL AND status IN ('initiated','awaiting_payment','awaiting_async_payment')`
  - `INDEX (tenant_id, status)`, `INDEX (status, expires_at)`

### 7.3 New Table: `processed_webhook_events`
- **Columns:** `id`, `gateway` (`stripe`|`paymob`), `provider_event_id` (`VARCHAR(191) NOT NULL`), `event_type` (`VARCHAR(100) NOT NULL`), `provider_object_id` (`VARCHAR(191) NULL`), `business_key` (`VARCHAR(255) NULL`), `signature_verified` (`BOOLEAN NOT NULL DEFAULT false`), `status` (`received`|`processing`|`processed`|`duplicate`|`ignored`|`rejected`|`failed`|`needs_reconciliation`), `reason_code` (`VARCHAR(64) NULL`), `payload_sha256` (`CHAR(64) NOT NULL`), `provider_created_at` (`TIMESTAMPTZ NULL`), `period_end_at` (`TIMESTAMPTZ NULL`), `attempt_count` (`INTEGER NOT NULL DEFAULT 1`), `last_error` (`TEXT NULL`), `tenant_id`, `checkout_id`, `platform_invoice_id`, `processed_at`, `timestamps`.
- **Canonical `business_key` Matrix (Rev 2.2.2 — Distinct Partial Refunds, `refund.failed` & Reversals):**
  - Stripe `checkout.session.completed` (with `session.invoice`) / `invoice.paid` / `invoice.payment_succeeded`: **`stripe:{invoice_id}:invoice_paid`**
  - Stripe `checkout.session.completed` (no `invoice`, one-time) / `async_payment_succeeded`: **`stripe:{session_id}:checkout_paid`**
  - Stripe `checkout.session.expired`: **`stripe:{session_id}:expired`**
  - Stripe `invoice.payment_failed`: **`stripe:{invoice_id}:invoice_failed`**
  - Stripe **`refund.created` / `refund.updated` / `refund.failed`** (`succeeded`\|`failed`\|`canceled`\|`pending`\|`requires_action`): **`stripe:refund:{re_id}:{status}`** *(primary triggers; recompute cumulative `status === 'succeeded'` sum via **paginated** `GET /v1/refunds?charge={ch_id}&limit=100` using `has_more` + `starting_after` **outside `DB::transaction()`** — `ADR34-V21-001`)*
  - Stripe `charge.refunded`: **`stripe:charge:{ch_id}:refunded_total:{amount_refunded_cents}`** *(secondary cumulative sync; flap caveat: `0 → 5000 → 0 → 5000` collides on `BKEY_ALREADY_PROCESSED`, so rely on `refund.*` per `re_id` as primary trigger!)*
  - Stripe `charge.dispute.created`: **`stripe:dispute:{dp_id}:created:{status}`**
  - Stripe `charge.dispute.closed`: **`stripe:dispute:{dp_id}:closed:{status}`** (`won` | `lost` | `warning_closed`)
  - Stripe `charge.dispute.funds_withdrawn` / `funds_reinstated`: **`stripe:dispute:{dp_id}:funds_withdrawn`** / **`:funds_reinstated`**
  - Stripe `customer.subscription.deleted`: **`stripe:sub:{sub_id}:deleted`**
  - Stripe `customer.subscription.updated`: `NULL` (deduped by `provider_event_id`)
  - Paymob `TRANSACTION` succeeded: **`paymob:order:{order_id}:paid`**
  - Paymob child refund (`has_parent_transaction=true && is_capture=false && is_auth=false && success=true && pending=false && error_occured=false`, **outside-TX** 8-field HTTPS verified): **`paymob:txn:{obj.id}:refund`** *(distinct per child refund `obj.id`; shared across parent-first inquiry & webhook — `ADR34-V21-002`)*
  - Paymob child void (`has_parent_transaction=true && is_voided=true && success=true && pending=false && error_occured=false`, outside-TX HTTPS verified; confirm `is_void` vs `is_voided` in Sandbox): **`paymob:txn:{obj.id}:void`**
  - Paymob parent void (`has_parent_transaction = false && is_voided = true`): **`paymob:order:{order_id}:voided`**
  - Paymob parent `is_refunded = true` notification (`has_parent_transaction = false`): `NULL` (deduped by `provider_event_id = txn:{obj.id}:parent_refunded:{created_at}`; triggers child check / inquiry — never blindly sets full refund!)
  - Non-billable (`pending`, `is_auth`, `failed`, `ignored`): `NULL`
- **Unique Indexes:** `UNIQUE (gateway, provider_event_id)`, `UNIQUE (gateway, business_key) WHERE business_key IS NOT NULL`.

### 7.4 New Table: `password_setup_tokens` (`ADR34-R2-009`, `ADR34-DR-006`, `ADR34-V21-006`)
- `id BIGSERIAL PK`, `tenant_id BIGINT NOT NULL FK -> tenants(id) ON DELETE CASCADE`, `user_id BIGINT NOT NULL FK -> users(id) ON DELETE CASCADE`, `email_lower VARCHAR(255) NOT NULL`, `token_hash CHAR(64) NOT NULL UNIQUE` (SHA-256 of 256-bit CSPRNG token generated **inside** `SendOnboardingInvitationJob::handle()`, which **does NOT exist yet** on disk; **never** check `users.password !== null` due to `TenantProvisioningService.php:47` `Str::random(12)` — check **`EXISTS (... WHERE user_id = ? AND tenant_id = ? AND used_at IS NOT NULL)`** instead; prior unused tokens **`DELETE`d** per `(user_id, tenant_id)` on retry/resend so `used_at IS NOT NULL` stays strictly pure — `ADR34-V22-002`), `expires_at TIMESTAMPTZ NOT NULL` (**UTC** `now() + 72h`), `used_at TIMESTAMPTZ NULL`, `created_at TIMESTAMPTZ NOT NULL`. Index: `password_setup_tokens_user_tenant_idx (user_id, tenant_id)`. *(Retain `used_at IS NOT NULL` rows as onboarding completion proof.)*
- Indexes: `INDEX (email_lower, used_at)`, `INDEX (expires_at)`.
- Consumption wrapped in `DB::transaction()` binding **`AND email_lower = ?`**, updating `users.password`, and asserting **`$affected === 1`** (UTC timestamps).

### 7.5 Additive Alterations to Existing Tables
- **`platform_invoices`** *(keep `tenant_id NOT NULL`)*:
  - **Mandatory (`ADR34-R2-007`):** Widen `amount` from `DECIMAL(10,2)` to **`DECIMAL(12,3)`** (because `KWD`/`BHD`/`OMR` are already active in `SignupController.php:21` and `CurrencyHelper.php:14-23`!). Also audit/widen `subscription_plans.monthly_price` and `yearly_price` to `DECIMAL(12,3)`.
  - Add: `pending_checkout_id BIGINT NULL FK -> pending_platform_checkouts(id) ON DELETE SET NULL`, `amount_cents BIGINT NULL` (authoritative minor units, currency-aware PHP backfill using string/BCMath parsing — never `CurrencyHelper::resolveCode()`), `refunded_amount_cents BIGINT NOT NULL DEFAULT 0` (`CHECK (refunded_amount_cents >= 0)`), `refund_source VARCHAR(32) NULL CHECK (refund_source IN ('stripe_refund','paymob_refund','dispute_lost'))` *(explicit DB marker distinguishing a final lost dispute from a reversible Stripe/Paymob refund — `ADR34-V221-002`)*, `has_open_dispute BOOLEAN NOT NULL DEFAULT false`, `open_dispute_id VARCHAR(128) NULL`, `stripe_payment_intent_id VARCHAR(128) NULL`, `stripe_charge_id VARCHAR(128) NULL`, `paymob_order_id VARCHAR(64) NULL`, `paymob_transaction_id VARCHAR(64) NULL` *(for Auth→Capture orders, store the **capture** child txn ID!)*.
  - Add PG sequence: `CREATE SEQUENCE IF NOT EXISTS platform_invoice_number_seq;` (replaces `INV-Ymd-{random4}` + `exists()` loop!).
  - Replace non-unique index (`public $withinTransaction = false;`):
    `CREATE UNIQUE INDEX CONCURRENTLY platform_invoices_gateway_ext_ref_unique ON platform_invoices (gateway, external_reference) WHERE external_reference IS NOT NULL;`
    *(Normalize `external_reference` `''` → `NULL` and lowercase `gateway` in app code & pre-flight backfill!)*
  - Non-unique lookup indexes: `(stripe_payment_intent_id)`, `(stripe_charge_id)`, `(paymob_order_id)`, `(paymob_transaction_id)`.
  - *Note on `platform_invoices.tenant_id` FK:* Currently `cascadeOnDelete()` (`2026_11_24_220001_create_platform_invoices_table.php:16`); `TenantController::destroy()` now blocks deleting tenants with billing records (`409`). Changing `platform_invoices.tenant_id` to `RESTRICT` is tracked as a recommended financial-audit follow-up.
- **`tenants`:**
  - Add `last_paid_period_end TIMESTAMPTZ NULL` (**backfill from `MAX(period_end)` of paid `platform_invoices`; fallback to `subscription_expires_at` **excluding `trialing` tenants with zero paid invoices** — `ADR34-V21-004`!**), `billing_period VARCHAR(16) NULL CHECK (billing_period IN ('monthly','yearly'))`, `suspended_reason VARCHAR(64) NULL` (incl. `'admin_manual'` on suspend/cancel & `'grace_expired'`; cleared to `null` by `recordManualPayment()` & manual reactivation!), `last_fulfilled_checkout_at TIMESTAMPTZ NULL`, `last_stripe_sub_event_at TIMESTAMPTZ NULL`.
  - Partial unique indexes (`$withinTransaction = false;`): `stripe_subscription_id` & `paymob_order_id` (`WHERE ... IS NOT NULL`).
- **`users` (`ADR34-R2-009`):**
  - Add PG functional unique index (`$withinTransaction = false;`):
    `CREATE UNIQUE INDEX CONCURRENTLY users_email_lower_unique ON users (LOWER(email));`
    *(SQLite equivalent without `CONCURRENTLY`; run pre-flight duplicate check first!)*

---

## 8. Webhook Processing

```mermaid
sequenceDiagram
    autonumber
    participant G as Gateway (Stripe / Paymob)
    participant MW as IdentifyTenant (Webhook Bypass)
    participant C as BillingWebhookController
    participant V as ProviderVerifier
    participant N as EventNormalizer
    participant F as BillingFulfillmentService
    participant DB as PostgreSQL 18

    G->>MW: POST /api/webhooks/{gateway} (size cap <= 256KB)
    MW->>C: Bypass tenant blocking (reset context; HMAC enforces auth)
    C->>V: verify(Request) [Fail-Closed]
    alt Invalid / missing secret / bad sig / stale t
        V-->>C: false
        C-->>G: 401 INVALID_WEBHOOK_SIGNATURE
    end
    C->>N: normalize(Request)
    alt Malformed JSON / non-scalar 20 fields
        N-->>C: MalformedPayloadException
        C-->>G: 400 MALFORMED_PAYLOAD
    else Unsupported event type
        N-->>C: IgnoredEvent
        C-->>G: 200 {status: "ignored"}
    end
    C->>F: process(NormalizedWebhookEvent)
    F->>DB: BEGIN TX (max 3 retries on 40001 / 40P01)
    F->>DB: INSERT processed_webhook_events (status='processing') ON CONFLICT DO NOTHING RETURNING id
    alt Conflict (RETURNING id is NULL)
        F->>DB: SELECT conflicting row(s) FOR UPDATE
        alt Same event_id & terminal (processed/ignored/rejected/needs_reconciliation)
            F-->>C: 200 {status: "duplicate"}
        else Same event_id & failed (attempt_count < 5)
            F->>DB: UPDATE status='processing', attempt_count+1 & continue
        else Same event_id & processing
            F-->>C: 503 RETRY_LATER (alert if > 5 min)
        else Different event_id colliding on business_key
            F->>DB: Insert audit row (business_key=NULL): duplicate OR BKEY_CONFLICT_NONTERMINAL + P1 alert
            F-->>C: 200
        end
    end
    F->>DB: Lock pending_platform_checkouts -> tenants -> platform_invoices (refund/dispute pre-reads invoice.tenant_id unlocked!)
    alt Missing checkout
        F->>DB: ROLLBACK
        alt Event age < 1h
            C->>C: Dispatch Redis-deduped inquiry job
            C-->>G: 503 RETRY_LATER
        else Event age >= 1h
            C->>DB: Commit needs_reconciliation (MISSING_CHECKOUT) + P1 alert
            C-->>G: 200 {status: "needs_reconciliation"}
        end
    else Valid event
        F->>DB: Apply mutation + sync amount_cents/refunded_amount_cents/has_open_dispute
        F->>DB: Mark checkout fulfilled + event processed
        F->>DB: COMMIT (+ DB::afterCommit SendOnboardingInvitationJob)
        C-->>G: 200 {status: "success"}
    end
```

### Universal Lock Ordering & Zero Outbound HTTP Inside Locks (`ADR34-R2-008`, `ADR34-V21-001`, `002`)
1. `processed_webhook_events` → 2. `pending_platform_checkouts` → 3. `tenants` → 4. `platform_invoices`
- **Hard Rule — Zero Outbound HTTP Inside `DB::transaction()`:** All external API calls (`GET /v1/refunds`, `GET /v1/invoice_payments`, `GET /v1/subscriptions/{id}`, Paymob `GET /api/acceptance/transactions/{obj.id}`, and auth token refresh) **must** execute **outside** database transactions and **before** acquiring `FOR UPDATE` row locks (Phase A HTTP → Phase B short atomic TX). Any timeout/`429`/`5xx`/truncated pagination returns **`503 RETRY_LATER`** (never `200`, never commits `0` or a partial page sum).
- **Refund / Dispute:** Read `platform_invoices` (`id`, `tenant_id`, ...) **unlocked** first → **if `preRead === NULL`**, **never** dereference its fields! If event age `< 1h`, return **`503 RETRY_LATER`** (and dispatch Redis-deduped inquiry if Paymob); if event age `>= 1h`, record `needs_reconciliation` (`INVOICE_NOT_FOUND`, checking affected row count before P1 alert) and return `200` (`ADR34-V22-003`). Otherwise run required outbound HTTP outside TX → lock `tenants FOR UPDATE` → lock `platform_invoices FOR UPDATE` → re-check `invoice.tenant_id === $tenantId`.
- **`CheckTenantSubscriptions::handle()`:** Wraps each tenant in `DB::transaction()` + `lockForUpdate()` + re-checks expiry predicates; sets `suspended_reason = 'grace_expired'` on expired grace periods (explicitly blocking auto-restore on later `won` disputes).
- **`PlatformInvoiceController::update()` / `recordManualPayment()`:** Locks `tenants` → `platform_invoices`. `recordManualPayment()` **must** also advance `tenants.last_paid_period_end` (`GREATEST` / max with `$newExpiresAt` when higher) and clear `suspended_reason = null` (`ADR34-V21-004`).
- **`apps/backend/app/Http/Controllers/TenantController.php::update()` (`L191-257`):** Wrap the update in `DB::transaction()` (with deadlock retry ×3 on `40P01`/`40001`, zero outbound HTTP inside TX) and lock `Tenant::lockForUpdate()->findOrFail($id)` following the universal lock order (`events → checkouts → tenants → invoices`) to prevent TOCTOU races with concurrent `refund.failed` / `dispute.closed: won` webhooks (`ADR34-V221-003`). **After** acquiring the lock, because `is_active` and `subscription_status` use `'sometimes'`, evaluate **effective post-update values** (`$effectiveIsActive = $validated['is_active'] ?? $tenant->is_active; $effectiveStatus = $validated['subscription_status'] ?? $tenant->subscription_status;`): if `$effectiveIsActive === false` or `in_array($effectiveStatus, ['suspended', 'cancelled'], true)`, force `is_active = false`, `grace_period_expires_at = null`, and `suspended_reason = 'admin_manual'`; on explicit manual reactivation (`$effectiveIsActive === true && $effectiveStatus === 'active'` from a previously suspended/cancelled/inactive state), **clear `suspended_reason = null` and `grace_period_expires_at = null`** (`ADR34-V21-004`, `ADR34-V22-003`).
- **Dual-Column Onboarding Sweep:** Sweep expired onboarding rows across both `owner_email_lower` and `store_slug_lower` using a single deterministic `UPDATE ... WHERE id IN (SELECT id ... ORDER BY id FOR UPDATE)` to prevent cross-pair deadlocks (`ADR34-V21-005`).

### Canonical Paymob Success Predicate (Unified Across All Docs — `ADR34-R2-014`)
```text
payload.type === 'TRANSACTION'
  AND obj.success === true
  AND obj.pending === false
  AND obj.error_occured === false
  AND obj.is_voided === false
  AND obj.is_refunded === false
  AND obj.is_auth === false
  AND (obj.is_standalone_payment === true OR obj.is_capture === true)
  AND obj.integration_id ∈ config('services.paymob.allowed_integration_ids') (non-empty fail-closed!)
```

### Stripe `2025-03-31.basil` Refund, Dispute & Out-of-Order Rules (`ADR34-R2-002`, `003`, `ADR34-V21-001`, `002`, `ADR34-V22-001`)
- **Correlation (NO `charge.invoice`!):** Match `platform_invoices.stripe_payment_intent_id` / `stripe_charge_id` locally first; fallback to paginated `GET /v1/invoice_payments?payment[type]=payment_intent&payment[payment_intent]={pi_id}` (**outside** TX); else `needs_reconciliation`.
- **Disputes:**
  - `warning_needs_response` inquiry → audit + P1 alert, **never** suspend or block.
  - Formal chargeback (`needs_response` / `under_review` / `funds_withdrawn`) on **current** invoice → `has_open_dispute = true`, `open_dispute_id = dp_...`; bounded grace (`subscription_status = 'grace_period'`, `is_active = true`, `grace_period_expires_at = now()->addDays(3)`, `suspended_reason = 'dispute:' . dp_id`).
  - `charge.dispute.closed` (`won` / `warning_closed`) & `funds_reinstated` → clear `has_open_dispute`; restore `active` **only** if `suspended_reason === 'dispute:' . dp_id` AND `subscription_expires_at > now()`.
  - `charge.dispute.closed` (`lost`) on **current** invoice → `status = 'refunded'`, `refunded_amount_cents = amount_cents`, **`refund_source = 'dispute_lost'`**, **`has_open_dispute = false`** *(dispute is closed)*, `subscription_status = 'suspended'`, **`is_active = false`**, `grace_period_expires_at = null`, `suspended_reason = 'dispute_lost:' . dp_id`.
- **Partial vs Full Refunds (Zero Double-Count, Safe Unwind, Paginated — `ADR34-DR-002`, `003`, `ADR34-V21-001`, `002`, `ADR34-V22-001`, `ADR34-V221-002`):**
  - Stripe handles **`refund.created`**, **`refund.updated`**, **and `refund.failed`** (all `2024-10-28.acacia` refund events, incl. async `succeeded → failed` reversals!) plus `charge.refunded`. **Include only `status === 'succeeded'`** refunds (ignoring `pending`/`requires_action`/`failed` and Stripe's US-spelled literal **`'canceled'`** — distinct from tenant/checkout British **`'cancelled'`**!). Recompute authoritative cumulative succeeded total **outside `DB::transaction()`** via **paginated** `GET /v1/refunds?charge={ch_id}&limit=100` looping `has_more` + `starting_after` (Stripe default `limit` is `10`!). Return `503 RETRY_LATER` on timeout/`429`/`5xx`/truncated pagination (never single `$refund->amount`, never commit `0` or partial page!). If computed total `> invoice.amount_cents`, emit `OVER_REFUND_DETECTED` P1 alert and cap/flag `needs_reconciliation`. **Flap caveat:** `charge.refunded` key `stripe:charge:{ch_id}:refunded_total:{amount_refunded_cents}` can collide on `0 → 5000 → 0 → 5000` transitions; always rely on `refund.created`/`updated`/`failed` events alongside `charge.refunded` rather than `charge.refunded` alone.
  - **Explicit Invoice / Dispute / Tenant Separation & Transition Matrix (`ADR34-V22-001`, `ADR34-V221-002`):**
    - *Schema note:* `partially_refunded` and `dispute_lost` below are **design-only logical states** (NOT new values in the existing `platform_invoices.status` enum). In DB: `partially_refunded` = `status = 'paid'` with `0 < refunded_amount_cents < amount_cents`; `dispute_lost` = `status = 'refunded'` with `refund_source = 'dispute_lost'`.
    - **Invoice-Level Atomic Guard (in addition to Tenant guard!):** On any `refund.failed` (or refund recompute), **NEVER revert `invoice.status` from `'refunded'` to `'paid'`** if `invoice.refund_source === 'dispute_lost'`. Enforce atomically via `WHERE id = ? AND COALESCE(refund_source, '') <> 'dispute_lost'`.
    | Previous Logical State | Incoming Event | Dispute State (`has_open_dispute`) | Resulting Invoice State (`status` / `refunded_amount_cents` / `refund_source`) | Tenant State |
    |---|---|---|---|---|
    | `paid` | `refund.failed` (`sum === 0`) | unchanged (`false`/`true`) | Remain `paid`, `0`, `NULL` (no-op) | Unchanged |
    | `paid` | `refund.updated` / `refund.failed` (`0 < sum < amount_cents`) | unchanged | `paid` (`partially_refunded` logical), `sum`, `'stripe_refund'` + P1 (`changePlan()` blocked) | Unchanged |
    | `partially_refunded` *(design)* | `refund.failed` (`sum === 0`) | unchanged | `paid`, `0`, `NULL` | Unchanged |
    | `partially_refunded` *(design)* | `charge.dispute.closed` (`lost`) | `false` (closed) | `refunded`, `amount_cents`, `'dispute_lost'` | If current invoice → `suspended`, `is_active=false`, `suspended_reason='dispute_lost:' . dp_id` |
    | `refunded` (`refund_source='stripe_refund'`) | `refund.failed` (`0 < sum < amount_cents`) | `false` | Revert to `paid` (`partially_refunded` logical), `sum`, `'stripe_refund'` + P1 (`changePlan()` blocked) | Auto-restore **only** if ALL 4 guards pass |
    | `refunded` (`refund_source='stripe_refund'`) | `refund.failed` (`sum === 0`) | `false` | Revert to `paid`, `0`, `NULL` | Auto-restore **only** if ALL 4 guards pass |
    | `refunded` (`refund_source='stripe_refund'`) | `refund.created`/`updated` (`sum >= amount_cents`) | unchanged | Remain `refunded`, `min(sum, amount_cents)`, `'stripe_refund'` (+ `OVER_REFUND_DETECTED` if `>`) | Stay/set `suspended` (`'full_refund:' . $invoice->id`) |
    | `dispute_lost` *(design: `refunded` + `'dispute_lost'`)* | Late `refund.failed` (`sum === 0` or `< amount_cents`) | `false` (closed) | **BLOCKED — Remain `refunded`, `amount_cents`, `'dispute_lost'`** | **Stay `suspended` (`'dispute_lost:' . dp_id`)** |
    | `dispute_lost` *(design: `refunded` + `'dispute_lost'`)* | Late `refund.updated` (`succeeded`) | `false` (closed) | Remain `refunded`, `amount_cents`, `'dispute_lost'` + `OVER_REFUND_DETECTED` P1 | Stay `suspended` (`'dispute_lost:' . dp_id`) |
    | `paid` / `partially_refunded` *(design)* | `charge.dispute.closed` (`won` / `warning_closed`) | `false` (closed) | Unchanged | Restore `active` **only** if `suspended_reason === 'dispute:' . dp_id` AND `subscription_expires_at > now()` |
    - **4-Condition Tenant Auto-Restore Guard (ALL required simultaneously; otherwise leave suspended & log `refund_reversal_restore_blocked`):**
      1. `tenant.suspended_reason === 'full_refund:' . $invoice->id` *(never clears `'admin_manual'`, `'grace_expired'`, `'dispute:*'`, `'dispute_lost:*'`, `'stripe_subscription_deleted'`, or another invoice's `'full_refund:*'`!)*
      2. `tenant.subscription_expires_at > now()` (UTC)
      3. No other valid suspension reason exists (enforced strictly by exact match in condition 1)
      4. No other blocking payment/refund/dispute state (`invoice.has_open_dispute === false`, no other refunded/voided current-period invoice, and `invoice` is still current under the stale-refund guard).
    - **Worked Examples:**
      - *Full reversal (clean tenant):* `10000` paid → `re_1 (10000)` `succeeded` (`'refunded'`, `'full_refund:42'`) → `refund.failed` (`re_1`) → live sum `= 0` → invoice reverts `'refunded' → 'paid'`, `refunded_amount_cents = 0`; all 4 guards pass → tenant restored (`'active'`, `is_active = true`, `suspended_reason = null`, `grace_period_expires_at = null`).
      - *Partial reversal (tenant also banned by admin):* `10000` paid → `re_1 (3000)` + `re_2 (7000)` `succeeded` (`'refunded'`, `'full_refund:42'`) → admin bans (`'admin_manual'`) → `refund.failed` (`re_2`) → live sum `= 3000` → invoice reverts `'refunded' → 'paid'` with `refunded_amount_cents = 3000` + P1 alert (`changePlan()` still blocked); condition 1 fails (`'admin_manual' !== 'full_refund:42'`) → tenant stays **`suspended` (`'admin_manual'`)**.
      - *Out-of-order / duplicate `refund.failed`:* `refund.failed` arrives twice or before `refund.updated (succeeded)` → duplicate returns `200 duplicate`; distinct event recomputes live Stripe truth (`GET /v1/refunds`), converging idempotently on the exact authoritative sum.
  - Paymob child refund (`has_parent_transaction=true && is_capture=false && is_auth=false && success=true && pending=false && error_occured=false`) triggers **outside-TX** HTTPS verification via `GET /api/acceptance/transactions/{obj.id}` using **`Authorization: Bearer <auth_token>`** (distinct from `Token <secret_key>`), **`Http::withoutRedirecting()`**, strict HTTPS + allowlisted `PAYMOB_BASE_URL` host. **Auth/error contract:** on `401`, evict cached `auth_token` (1h TTL; 45m Redis cache) and refresh **once**; on `429`/`5xx`/timeout, return **`503 RETRY_LATER`**. Verify all **8 API response fields**: (1) `api.is_refund === true` (or `api.is_void === true` for void — confirm `is_void` vs `is_voided` in Paymob sandbox per `ADR34-R2-015`), (2) `api.is_capture === false && api.is_auth === false`, (3) `api.success === true && api.pending === false && api.error_occured === false`, (4) `(string) api.order.id === (string) webhook.obj.order.id === (string) invoice.paymob_order_id`, (5) `(string) api.parent_transaction === (string) invoice.paymob_transaction_id` *(for Auth→Capture, store the **capture** child txn ID as `invoice.paymob_transaction_id`, not the auth ID!)*, (6) `(int) api.amount_cents === (int) webhook.obj.amount_cents`, (7) `strtoupper(api.currency) === strtoupper(invoice.currency)`, (8) `api.integration_id ∈ config('services.paymob.allowed_integration_ids')`. Add `amount_cents` guarded by shared unique **`paymob:txn:{obj.id}:refund`** (across parent-first inquiry & webhook); emit `OVER_REFUND_DETECTED` P1 alert if cumulative sum exceeds `invoice.amount_cents`. Parent `is_refunded = true` triggers inquiry/review (`business_key = NULL`) without blindly marking full refund. Child void similarly requires `success && !pending && !error_occured` + outside-TX HTTPS verify.
  - Full refund (`refunded_amount_cents >= amount_cents`) on **current** invoice → `status = 'refunded'`, `subscription_status = 'suspended'`, **`is_active = false`**, `grace_period_expires_at = null`, `suspended_reason = 'full_refund:' . invoice_id`.
  - Partial refund → keep `status = 'paid'`, update `refunded_amount_cents`, flag `needs_reconciliation` + P1 alert, **block `changePlan()` from activating higher tier**; do NOT silently revoke active tenant.
- **Stale Refund / Dispute Guard (`ADR34-DR-004`, `ADR34-V21-004`):** When both `invoice.period_end` and `tenant.last_paid_period_end` are non-null, only revoke/suspend if `invoice.period_end >= tenant.last_paid_period_end` AND no newer non-refunded `status = 'paid'` invoice exists. If either is `NULL` (manual/one-time invoice or legacy unbackfilled tenant), treat the invoice as current iff no newer non-refunded `status = 'paid'` invoice exists. **Canonical `"newer"` tie-breaker:** `(COALESCE(paid_at, created_at), id)` strictly greater than the refunded/disputed invoice's `(COALESCE(paid_at, created_at), id)`. Older refunded invoices update financial columns + alert ops only.
- **Out-of-Order `invoice.paid` Before `checkout.session.completed`:** Match `subscription_data.metadata.checkout_reference` (in `invoice.parent.subscription_details.metadata`) strictly as a lookup hint, verified against `pending_platform_checkouts` (`expected_amount_cents`, `currency`, `plan_id`) AND **outside-TX** authenticated `GET /v1/subscriptions/{sub_id}` confirming `status IN ('active','trialing')`.
- **Typed Domain Exceptions (`ADR34-R2-010`):** `OwnerEmailCollisionException` (`OWNER_EMAIL_CONFLICT`), `SlugCollisionException` (`SLUG_CONFLICT`), `ReservedSubdomainException` (`RESERVED_SUBDOMAIN`); fallback to PG `23505` **constraint-name** inspection inside `SAVEPOINT`.

### Entitlement Revocation & `IdentifyTenant` Alignment (`ADR34-R2-012`)
- **All transitions write consistent columns:** `is_active = false` + `subscription_status = 'suspended'|'cancelled'` + `grace_period_expires_at = null` on revocation (drops from `AnalyticsController` MRR immediately!).
- **Defense-in-depth in `IdentifyTenant`:** Explicitly reject `in_array($tenant->subscription_status, ['suspended', 'cancelled'], true)` with `403 TENANT_INACTIVE`.
- **Canonical spelling:** British **`'cancelled'`** everywhere for internal tenant & checkout statuses (`tenants.subscription_status`, `pending_platform_checkouts.status`); US **`'canceled'`** appears **only** when matching Stripe's external refund API literal.

### Operational Recovery (`ADR34-R2-011`, `ADR34-V21-003`, `005`, `006`, `ADR34-V22-003`)
- **`status = 'processing'`** is strictly in-TX (never committed outside fulfillment TX). On transient crash/rollback, optional separate short TX writes `status = 'failed'` (max `5` attempts) so retries resume safely via conflict-status inspection (`ORDER BY (provider_event_id = ?) DESC LIMIT 1` on conflict `SELECT ... FOR UPDATE`; `ON CONFLICT DO NOTHING` on post-rollback `MISSING_CHECKOUT` — **check affected row count**: emit P1 `MISSING_CHECKOUT` alert **only** when `affected === 1`; if `0`, inspect existing row status and return actual/duplicate response without spurious P1 alert!).
- **Stripe Session Expiration (`ExpireStripeCheckoutSessionJob`):** When superseding/cancelling an existing Stripe checkout, mark `'cancelled'` locally, commit, and dispatch a **durable queued job** (with retry/backoff) rather than an inline `DB::afterCommit` closure. Handle Stripe **`400` (`invalid_request_error`)** gracefully when the session is already `complete` or `expired` (`open` only).
- **`billing:replay-event {event_id}`:** Refuses `status === 'processed'`; requires `--actor` & `--reason`; supports `--allow-expired`, `--override-amount`, `--dry-run`; **even with `--allow-expired`, fail closed with `CHECKOUT_PII_REDACTED` (never reach `TenantProvisioningService.php:45` placeholder email!) when `pii_redacted_at IS NOT NULL` or onboarding PII is `NULL`**; writes full `AuditLog`.
- **Scheduled commands in `apps/backend/routes/console.php`:**
  - `billing:reconcile-checkouts` (`everyFifteenMinutes()->withoutOverlapping()`)
  - `billing:prune-checkouts` (`daily()` — expires stale checkouts & nulls terminal `onboarding` PII while setting **`pii_redacted_at = now()`** after 30d non-fulfilled / 90d fulfilled; **must** filter `WHERE purpose = 'onboarding' AND pii_redacted_at IS NULL AND status IN ('expired','cancelled','failed','fulfilled')` and lock batches with **`FOR UPDATE SKIP LOCKED`** so upgrade/renewal rows are never needlessly stamped and re-runs stay idempotent without racing late webhooks!)
- **Outage recovery:** `billing:stripe-recover-events` (Stripe 30-day List Events API — **not** a permanent archive).
- **Super-Admin API (`super_admin:owner,billing`):** `GET /api/super-admin/billing/webhook-events`, `GET /api/super-admin/billing/checkouts`, `POST /api/super-admin/billing/webhook-events/{id}/replay`.

---

## 9. Security Controls

| Control | Vulnerability / Finding | CWE |
|---|---|---|
| Fail-closed secret resolution (`config/services.php` + `DecryptException` → `null`) | D-1, D-10 | CWE-345 |
| Strict Paymob 20-field HMAC-SHA-512 (query-only, scalar-only, hex-128, no raw-body fallback, fail-closed `integration_id`) | D-2, `ADR34-R2-001`, `014` | CWE-345 |
| Strict Stripe `t`/`v1` raw-body HMAC-SHA-256 (`300s` tolerance, multi-`v1` rotation) | D-6 | CWE-345, CWE-294 |
| Authoritative `pending_platform_checkouts` + active-checkout dedup/superseding + `store_manager`/`TENANT_MISMATCH` | D-3, D-6, `ADR34-R2-005` | CWE-840, CWE-284 |
| Exact integer minor units (`amount_cents`, `DECIMAL(12,3)` for `KWD`/`BHD`/`OMR`) + ISO currency check | D-3, D-6, D-7, `ADR34-R2-007` | CWE-840 |
| `processed_webhook_events` conflict-status inspection + distinct refund/dispute `business_key`s + non-terminal conflict audit | D-6..D-8, `ADR34-R2-001`, `002`, `003`, `006` | CWE-294, CWE-362 |
| Universal lock order (`events → checkouts → tenants → invoices`) + unlocked refund pre-read + `CheckTenantSubscriptions` locking | D-5, `ADR34-R2-008` | CWE-362 |
| Webhook bypass in `IdentifyTenant` + expanded `RESERVED_SUBDOMAINS` (`'cashier'`, etc.) + DNS-label regex | `ADR34-R2-009` | CWE-284, CWE-400 |
| PG `users_email_lower_unique` + typed `OwnerEmailCollisionException` + single-use 72h `password_setup_tokens` + no plaintext `reset_url` logs | `ADR34-R2-009`, `010` | CWE-284, CWE-532 |
| Explicit `trustProxies` allowlist + `256KB` webhook payload cap + `throttle:300,1` (keyed by gateway + IP) | `ADR34-R2-010`, `014` | CWE-770, CWE-290 |
| Expanded `AuditLogService::REDACTED_KEYS` + `onboarding_payload` PII purge TTL (`billing:prune-checkouts`) | `ADR34-R2-014` | CWE-532, CWE-359 |
| `changePlan()` minor-unit check rejecting `refunded`/`void`/`refunded_amount_cents > 0`/`has_open_dispute` | `ADR34-R2-013` | CWE-840 |
| `PlatformInvoiceController::update()` TX/locking + immutability on gateway invoices + `''` → `NULL` `external_reference` | `ADR34-R2-007`, `008` | CWE-840, CWE-362 |

---

## 10. Backward Compatibility

- **Existing Paymob Tenants:** `tenants.paymob_order_id` preserved. Future renewals create `pending_platform_checkouts`.
- **New Store Registration:** Requires server-side onboarding checkout first, followed by queued `password_setup_tokens` email invitation (`/setup-password`). No ad-hoc unauthenticated webhook provisioning.
- **Existing Stripe Subscriptions:** Recurring `invoice.paid` / `invoice.payment_succeeded` / `invoice.payment_failed` continue matching `tenants.stripe_subscription_id` with strict amount/currency/idempotency/out-of-order checks.
- **Existing `platform_invoices`:** `tenant_id` remains `NOT NULL`; `AnalyticsController`, `PlatformInvoiceController`, manual payments, and `/super-admin/billing` continue working (with `DECIMAL(12,3)` widening, sequence invoice numbers, and `''` → `NULL` normalization).
- **Plan Gates (5/5):** `QuotaGuardService`, `NovaPlanGate`, `SaqrVoicePlanGate`, `WhatsAppPlanGate`, `ImageSearchPlanGate` read `$tenant->plan_id` — fixed atomically with zero gate changes.
- **Enum Spelling:** Unified on British **`'cancelled'`** matching DB enum `2026_09_24_000001_add_billing_and_provisioning_to_tenants_table.php:37`.

---

## 11. Migration Strategy & Environment Validation Gate

*(Design only — NO migrations created or executed. Base branch: **`integration/phase-8-critical-remediation` @ `556fe76`**.)*

### 11.1 Pre-Flight Read-Only SQL Audit (`ADR34-R2-015`)
1. Duplicate `(gateway, external_reference)` in `platform_invoices` (including empty string `''` count!).
2. Duplicate non-null `stripe_subscription_id` / `paymob_order_id` in `tenants`.
3. Duplicate `LOWER(email)` in `users`.
4. Existing tenants whose `slug` or `subdomain` collides with expanded `RESERVED_SUBDOMAINS` (especially `'cashier'`).
5. Paid `platform_invoices` with null/invalid `plan_id` or 3-decimal currencies (`KWD`/`BHD`/`OMR`).

### 11.2 Additive Migration Sequence
1. `pending_platform_checkouts` (`ON DELETE RESTRICT` on `tenant_id`, `'cancelled'` enum, active-checkout partial unique indexes, `owner_email_lower`, `store_slug_lower`).
2. `processed_webhook_events` (`UNIQUE (gateway, provider_event_id)`, partial `UNIQUE (gateway, business_key)`).
3. `password_setup_tokens` (`72h` TTL, hashed token).
4. `platform_invoices` (`public $withinTransaction = false;`): widen `amount` to `DECIMAL(12,3)` (and `subscription_plans.*_price`), add `pending_checkout_id`, `amount_cents`, `refunded_amount_cents`, `has_open_dispute`, `open_dispute_id`, `stripe_payment_intent_id`, `stripe_charge_id`, `paymob_order_id`, `paymob_transaction_id`, create PG sequence `platform_invoice_number_seq`, normalize `''` → `NULL`, currency-aware BCMath backfill, `CREATE UNIQUE INDEX CONCURRENTLY`.
5. `tenants` (`public $withinTransaction = false;`): add `last_paid_period_end`, `billing_period`, `suspended_reason`, `last_fulfilled_checkout_at`, `last_stripe_sub_event_at`, partial unique indexes on `stripe_subscription_id` & `paymob_order_id`.
6. `users` (`public $withinTransaction = false;`): `CREATE UNIQUE INDEX CONCURRENTLY users_email_lower_unique ON users (LOWER(email));`.

**`CONCURRENTLY` Failure Recovery (`ADR34-R2-006`):** Check `pg_index.indisvalid = false`; if found, run `DROP INDEX CONCURRENTLY IF EXISTS <index_name>;` before re-running.

### 11.3 Architecturally Validated vs Environment Validated (`ADR34-R2-015`)
| Item | Architectural Status | Environment Status |
|---|---|---|
| Option A schema, lock order, outside-TX HTTP, verifiers, lifecycle rules | **Architecturally Validated (Rev 2.2.2)** | Pending final closure verification, approval, implementation & test |
| PostgreSQL 18 (`B-2`) | Designed | **Needs Environment Validation** *(prior suite ran on PG 16.16)* |
| Redis 7 (`B-3`) | Designed | **Needs Environment Validation** *(not installed in sandbox)* |
| Gotenberg 8.29 (`B-4`) | Unrelated to webhooks; release blocker | **Needs Environment Validation** *(Docker daemon stopped)* |
| Paymob regional `PAYMOB_BASE_URL`, `PAYMOB_ALLOWED_INTEGRATION_IDS`, standalone `GET /api/acceptance/transactions/{id}` & child void `is_void` vs `is_voided` | Allowlist & 8-field matrix designed | **Needs Environment Validation** *(confirm EGY/KSA/UAE/OMN & sandbox `is_void`/`is_voided` field parity)* |
| Stripe webhook endpoint pinned API version | `2025-03-31.basil` + `2024-10-28.acacia` (`refund.failed`) designed | **Needs Environment Validation** *(confirm Dashboard pin & webhook event list)* |
| Production `mail.default` (non-`log`) & reverse-proxy `/setup-password` `token` redaction | Password setup, `Referrer-Policy: no-referrer` & redacted logs designed | **Needs Environment Validation** |
| CI SQLite version (`>= 3.35.0` for `RETURNING`) | Documented + fallback noted | **Needs Environment Validation** |
| Production pre-flight SQL duplicates | Queries documented | **Needs Environment Validation** |

---

## 12. Testing Strategy

*(Full matrix in `security-audit/remediation/billing-adr/TEST-STRATEGY.md` — aligned 1:1 with `IMPLEMENTATION-PLAN.md`.)*

- **Unit Tests:** `StripeWebhookVerifierTest`, `PaymobWebhookVerifierTest`, `CurrencyAmountTest` (`0`/`2`/`3`-decimal exact math, `KWD`/`BHD`/`OMR`, **`JOD` test-only note**, **rejects unknown ISO-4217 currency without `CurrencyHelper::resolveCode()` `'SAR'` fallback**), `AuditLogServiceRedactionTest`.
- **Legacy Updates:** Fix 4 unsigned tests in `BillingWebhookTest.php` (preserve test 5) and `SuperAdminBillingAndCmsTest.php:200-402`.
- **Security Suite (`BillingWebhookSecurityTest.php` — `28` tests):** Covers fail-closed secrets, unsigned `order.data`/`merchant_order_id`, Paymob unified predicate, **parent + child partial refunds (2 consecutive)**, **Paymob 8-field API mismatch / `401` single token refresh / `429`/`5xx` → `503` / Auth→Capture `paymob_transaction_id`**, **Stripe `2025-03-31.basil` missing `charge.invoice`**, **12-refund pagination (`has_more`/`starting_after`), `refund.failed` async reversal (`'refunded' → 'paid'` + 4-condition restore guard blocking `'admin_manual'`/`'grace_expired'`), `503` on truncated pagination, `charge.refunded` flap caveat, `OVER_REFUND_DETECTED`**, **dispute inquiry vs formal vs `won`/`lost`/`funds_reinstated`**, **stale Month 1 refund after Month 2 renewal + `recordManualPayment()` advancing `last_paid_period_end` + `trialing` backfill exclusion**, **admin cancel/reactivate (`TenantController::update()` partial payload effective values)**, **out-of-order `invoice.paid` before `checkout.session.completed`**, **active-checkout reuse/supersede/`ExpireStripeCheckoutSessionJob` `400` handling/late downgrade block**, **reserved subdomain `'cashier'` rejection + webhook bypass**, **PG `LOWER(email)` collision + `OwnerEmailCollisionException`**, **post-payment password-setup token single-use/72h + `used_at IS NOT NULL` completion check (ignores `Str::random(12)`!) + retry `DELETE` of unused tokens + TX rollback + cross-email rejection + no plaintext log**, **`CHECKOUT_PII_REDACTED` on late pay & `--allow-expired`**, **double-run `billing:prune-checkouts` (`purpose = 'onboarding'`) + `FOR UPDATE SKIP LOCKED`**, **`ON CONFLICT` status inspection + `MISSING_CHECKOUT` affected-row alert check + Phase A `preRead === NULL` + cross-pair `ORDER BY id` sweep**, **`503` `< 1h` vs `>= 1h` cap**, **`billing:replay-event` guards**, **`changePlan()` rejecting partial refund/open dispute & malformed `amount`/`amount_cents IS NULL`**, **`IdentifyTenant` post-refund `403 TENANT_INACTIVE`**, `413` oversize payload, and `TenantController::destroy()` `409`.
- **PostgreSQL 18 Multi-Process Concurrency Suite (`10` Tests):** Exact parity across `TEST-STRATEGY.md` and `IMPLEMENTATION-PLAN.md` (duplicate Stripe, duplicate Paymob, `checkout.session.completed` + `invoice.paid` same-time, **out-of-order `invoice.paid` strictly before `checkout.session.completed`**, `invoice.paid` + `invoice.payment_succeeded`, duplicate onboarding `slug`/`LOWER(email)` + cross-pair `ORDER BY id` sweep, webhook + manual payment, **renewal webhook + `tenants:check-subscriptions`**, **refund webhook + renewal webhook (no `40P01`)**, concurrent `invoice_number` sequence + `PlatformInvoiceController::update()` + `pg_indexes` assertion).

---

## 13. Rollout & Rollback

### Single Comprehensive PR Policy (`POLICY-SINGLE-PR`)
Implementation is organized into **4 Internal Stages** (for clean engineering sequence and commit hygiene) that **MUST** be delivered as **ONE single comprehensive Pull Request** — **do NOT split into PR 1–4**.

- **Hard Gate 0:** Base branch **must** be `integration/phase-8-critical-remediation` (`556fe76`) — **NOT** `main` (`90753df`).
- **Hard Gate 1:** Complete pre-flight read-only SQL audit + Staging PG 18 + Redis 7 + SQLite `>= 3.35.0` checks + Paymob/Stripe Test-Mode smoke tests (incl. `is_void` vs `is_voided` & pinned `2025-03-31.basil`).
- **Internal Stages (inside ONE Single Comprehensive PR):**
  1. **Internal Stage 1 (Schema & Security Foundation):** Additive migrations (incl. tightened `pending_platform_checkouts` `CHECK` + `pii_redacted_at`, `password_setup_tokens (user_id, tenant_id)` index), `DECIMAL(12,3)`, sequence, `config/services.php`, `SystemSetting` fix, `IdentifyTenant` bypass + `RESERVED_SUBDOMAINS`, `AuditLogService` redaction, `Referrer-Policy: no-referrer` + Nginx `token` query-param redaction.
  2. **Internal Stage 2 (Services, Jobs & Hardening):** Verifiers, normalizers, `CurrencyAmount` (no `CurrencyHelper::resolveCode()` fallback), `BillingFulfillmentService` (Phase A outside-TX HTTP + `preRead === NULL` guard → Phase B short TX + `refund.failed` reversal matrix), `CheckoutService`, `ExpireStripeCheckoutSessionJob`, `SendOnboardingInvitationJob` *(new — absent on disk; checks `password_setup_tokens.used_at IS NOT NULL`, `DELETE`s unused tokens)*, `CheckTenantSubscriptions` / `PlatformInvoiceController` (`update()` + `recordManualPayment()`) / `TenantController::update()` (effective post-update values) / `changePlan()` hardening, CLI commands + `routes/console.php` schedule (`billing:prune-checkouts` with `AND purpose = 'onboarding'`), Super-Admin read/replay endpoints.
  3. **Internal Stage 3 (Protected Cutover):** `BillingWebhookController.php` cutover (**requires explicit `AGENTS.md:133` owner sign-off**) + `routes/api.php` `throttle:300,1` & `256KB` cap + full `28` security + `10` PG18 concurrency test suite.
  4. **Internal Stage 4 (Web Checkout & Onboarding UI):** `apps/web` checkout redirect + `/setup-password` page (`Referrer-Policy: no-referrer`) + optional Super-Admin reconciliation UI.
- **9 Prerequisites Before Opening the Single Comprehensive PR (aligned with `IMPLEMENTATION-PLAN.md`):**
  1. Repository Owner approves `ADR-0034 Rev 2.2.2` *(after clean independent Rev 2.2.2 verification)*.
  2. Explicit Implementation Authorization granted (incl. explicit `AGENTS.md:133` sign-off lifting protection for `BillingWebhookController.php` **only**, branching strictly from `integration/phase-8-critical-remediation @ 556fe76`).
  3. All approved edits across Internal Stages 1–4 completed cleanly inside that single branch *(incl. `SendOnboardingInvitationJob`, `ExpireStripeCheckoutSessionJob`, `recordManualPayment()`, `TenantController::update()`, Nginx `token` redaction)*.
  4. All required unit, **`28`** security, and **`10`** PG18 multi-process concurrency tests passing (plus regression suite + frontend checks).
  5. Independent code review of the combined diff passing.
  6. Zero open Critical/High findings.
  7. Environmental validation complete/documented (`ADR34-R2-015`: PG 18, Redis 7, Paymob regional URL/`integration_id`/`is_void` vs `is_voided`, Stripe `2025-03-31.basil` + `refund.failed`, non-`log` `mail.default`, `trustProxies`, Nginx `token` redaction, pre-flight SQL).
  8. Combined diff reviewed for stray files, untracked `security-audit/` artifacts, or secrets.
  9. Explicit owner approval to **create** the single PR (**separate** explicit Owner Merge Authorization required after PR review).
- **Rollback:** Revert application code release while **preserving** all additive tables (`pending_platform_checkouts`, `processed_webhook_events`, `password_setup_tokens`, `platform_invoices`). **Never drop/truncate payment tables and never re-enable fail-open signatures.**

---

## 14. Security Impact

- **Closed by This Design (Pending Rev 2.2.2 Verification, Authorization & Implementation):**
- `MO7I-SEC-007` complete webhook attack surface (D-1 through D-10), plus all 14 architectural/hygiene findings from Phase 8.6.1 (`ADR34-R2-001`..`014`), all 7 Phase 8.6.2 deltas (`ADR34-DR-001`..`007`), all 7 Phase 8.6.3 verification findings (`ADR34-V21-001`..`007`), all 3 Phase 8.6.4 delta-review findings (`ADR34-V22-001`..`003`), and all **4 Phase 8.6.5 verification findings (`ADR34-V221-001`..`004`)**.
- Reserved-subdomain webhook outage (`cashier`), `LOWER(email)` case-sensitivity race, cross-tenant owner attachment, locked-out paid onboarding customers, post-refund free access, stale refund suspension, dropped 2nd partial refunds, Stripe `2025-03-31.basil` incompatibility, `23514` tenant-delete crash, duplicate active checkouts, and `CheckTenantSubscriptions` / `PlatformInvoiceController` TOCTOU races.

**Remaining Open / Out of Scope:**
- Environmental runtime validation (`ADR34-R2-015`: PG 18, Redis 7, Gotenberg 8, provider region/API version, Paymob sandbox `is_void`/`is_voided`, prod `mail.default`, Nginx log redaction, pre-flight SQL).
- Paymob Subscription API callbacks (`hmac` in JSON body).
- Soft-delete alignment for `platform_invoices.tenant_id` (currently mitigated by `TenantController::destroy()` `409` check).
- `MO7I-SEC-007` **cannot** be closed until Owner Approval is granted, the single comprehensive PR merges from `556fe76`, and all PG 18 gates pass.

---

## 15. Consequences

### Positive
- Eliminates forged callbacks, amount/currency tampering, infinite replays, silent event loss, dropped partial refunds, wrongful dispute suspensions, duplicate checkouts, and platform-wide `cashier` subdomain outages.
- Preserves clean financial ledger (`platform_invoices.tenant_id NOT NULL`), 5/5 plan gates, and British `'cancelled'` repo convention.
- Full audit trail, deterministic lock order, zero outbound HTTP inside locks, and bounded operational recovery without double-charging.

### Negative / Trade-Offs
- Requires 6 additive migrations (3 new tables + columns/indexes on `platform_invoices`, `tenants`, `users`) and a PostgreSQL sequence.
- Mandatory `DECIMAL(12,3)` widening touches `platform_invoices.amount` (and `subscription_plans.*_price`).
- Requires wiring `SendOnboardingInvitationJob`, `ExpireStripeCheckoutSessionJob`, `/setup-password` email/UI flow, Nginx `token` log redaction, and `routes/console.php` scheduled jobs alongside checkout initiation.
- Blocks hard-deleting tenants that have billing history (`409 TENANT_HAS_BILLING_RECORDS`).

---

## 16. Approval

```text
Status: Proposed
Owner Approval: Pending
Implementation Authorization: Not Granted
Production Decision: NO-GO
Required Base Branch: integration/phase-8-critical-remediation @ 556fe76
Delivery Policy: Single Comprehensive PR (Internal Stages 1–4; NO PR 1–4 split)
Protected File Sign-Off Needed: apps/backend/app/Http/Controllers/Api/BillingWebhookController.php (AGENTS.md:133)
```

*No executable code, migration, test, or protected file may be modified until: (1) a fresh independent reviewer completes the Rev 2.2.2 verification cleanly, (2) the repository owner accepts `ADR-0034 Rev 2.2.2` (including `ADR34-V221-001`..`004` and the Single-PR Policy), (3) explicit implementation authorization is granted from `556fe76`, and (4) the repository owner grants explicit sign-off lifting `AGENTS.md:133` for `BillingWebhookController.php` only (other protected files remain strictly untouched).*
