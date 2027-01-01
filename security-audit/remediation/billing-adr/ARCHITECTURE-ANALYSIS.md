# Billing Architecture Analysis — `MO7I-SEC-007` (Rev 2.2.2)

- **Status:** Discovery & Hardened Design Only (Phase 8.6.6 — No Code Modified)
- **Date:** 2027-01-01 *(initial: 2026-12-31)*
- **Required Integration Base:** `integration/phase-8-critical-remediation` @ **`556fe76`** *(NOT `main @ 90753df`!)*
- **Finding:** `MO7I-SEC-007` (Critical — CVSS 4.0: 9.1, Partially Fixed)
- **Delivery Policy:** **Single Comprehensive PR** (internal Stages 1–4 assembled into ONE PR after owner approval, authorization, full tests, and independent code review — no PR 1–4 split).

## 1. End-to-End Current Billing Lifecycle (Verified Against Real Source)

| Flow | Entry Route | Controller / Service | Current DB Effect | Security Status |
|---|---|---|---|---|
| Self-service plan change | `POST /api/store/subscription/change-plan` | `StoreSettingsController::changePlan()` | On **`main` (`90753df`)**: unguarded! On **`556fe76` (`2b138ab`)**: requires paid active `PlatformInvoice` (float `- 0.01`) | **Hardened on `556fe76` only** — needs minor-unit & partial-refund/dispute guard (`ADR34-R2-013`, `ADR34-V21-007`) |
| Stripe webhook | `POST /api/webhooks/stripe` | `BillingWebhookController::handleStripe()` | Passes through `IdentifyTenant`! Fail-open sig, mutates before idempotency | **VULNERABLE (Untouched — Protected `AGENTS.md:133`)** |
| Paymob webhook | `POST /api/webhooks/paymob` | `BillingWebhookController::handlePaymob()` | Passes through `IdentifyTenant`! Raw-body fallback, trusts unsigned `order.data` | **VULNERABLE (Untouched — Protected `AGENTS.md:133`)** |
| Tenant routing middleware | Global `api/*` prepend (`bootstrap/app.php:17-19`) | `IdentifyTenant.php` | Does NOT bypass webhooks, does NOT reserve `'cashier'`, ignores `subscription_status` | **HIGH RISK (`ADR34-R2-009`, `012`)** |
| Manual platform payment | `POST /api/super-admin/invoices/manual-payment` | `PlatformInvoiceController::recordManualPayment()` (`L190-196`) | Locks `tenants` → creates `platform_invoices` (`Str::random(4)` + `exists()` loop); **does NOT advance `last_paid_period_end` or clear `suspended_reason`** | Protected by `super_admin:owner,billing`; `invoice_number` race (`ADR34-R2-007`) + stale-refund risk (`ADR34-V21-004`) |
| Platform invoice edit | `PUT /api/super-admin/invoices/{id}` | `PlatformInvoiceController::update()` | No `DB::transaction()`, no `lockForUpdate()`, can mutate gateway invoices | **TOCTOU RISK (`ADR34-R2-008`)** |
| Tenant admin update | `PUT /api/super-admin/tenants/{id}` | `apps/backend/app/Http/Controllers/TenantController.php::update()` (`L191-257`) | Validates `is_active` & `'cancelled'`, **does NOT set/clear `suspended_reason`** or lock via `DB::transaction()`/`lockForUpdate()` | **LIFECYCLE & TOCTOU GAP (`ADR34-DR-004`, `ADR34-V21-004`, `ADR34-V221-003`)** |
| Subscription dunning | `tenants:check-subscriptions` (`routes/console.php:18`) | `CheckTenantSubscriptions::handle()` | Selects unlocked into memory, updates unconditionally | **TOCTOU RISK (`ADR34-R2-008`)** |
| Tenant deletion | `DELETE /api/super-admin/tenants/{id}` | `TenantController::destroy()` (`L283`) | Hard `$tenant->delete()` (`platform_invoices` cascades!) | Impacts checkout FK (`ADR34-R2-004`) |
| Currency helper | Internal | `CurrencyHelper::resolveCode()` (`L34`) | **Silently defaults unknown currency codes to `'SAR'`** | **COERCION TRAP (`ADR34-V21-007`)** — `CurrencyAmount` MUST NOT reuse it |
| Password reset | `POST /api/auth/forgot-password` | `PasswordResetController.php:50-53` | Logs plaintext `reset_url` when `mail.default === 'log'` | **PII/TOKEN LOG LEAK (`ADR34-R2-009`)** |
| Trial signup | `POST /api/auth/signup-trial` | `SignupController.php:21,47` | Enables `KWD`/`BHD`/`OMR`; case-sensitive `unique:users,email` | Currency & email gaps (`ADR34-R2-007`, `009`) |
| Audit logging | Internal | `AuditLogService.php:11-22` | `REDACTED_KEYS` omits `hmac`, `signature`, `pan`, `api_key`, etc. | Hygiene gap (`ADR34-R2-014`) |
| Plan feature gates (5/5) | Internal | `QuotaGuardService`, `NovaPlanGate`, `SaqrVoicePlanGate`, `WhatsAppPlanGate`, `ImageSearchPlanGate` | All read `$tenant->plan_id` | Relies on atomic `plan_id` + `subscription_plan` |
| Platform analytics | `GET /api/super-admin/analytics` | `AnalyticsController.php:41,74` | Assumes `tenant_id NOT NULL`; checks British `'cancelled'` & `is_active = true` | Keep `tenant_id NOT NULL` & `'cancelled'` (`ADR34-R2-012`) |

## 2. Summary of Missing Components
- No checkout initiation endpoints (`POST /api/billing/checkout`, `POST /api/public/onboarding/checkout`).
- No `pending_platform_checkouts`, `processed_webhook_events`, or `password_setup_tokens` tables.
- **`SendOnboardingInvitationJob.php` does NOT exist yet** on disk (`apps/backend/app/Jobs/` currently holds only unrelated WhatsApp/WebPush jobs — `ADR34-V21-006`).
- No `ExpireStripeCheckoutSessionJob.php` durable queued job yet (`ADR34-V21-005`).
- No `config/services.php` entries for `stripe` or `paymob`.
- No `DECIMAL(12,3)` precision for already-active `KWD`/`BHD`/`OMR`.
- No `users (LOWER(email))` functional unique index.
- No PG sequence for `platform_invoices.invoice_number`.
- No `billing:reconcile-checkouts`, `billing:prune-checkouts`, `billing:replay-event`, or `billing:stripe-recover-events` commands in `routes/console.php`.
- No `trustProxies` config or webhook payload byte cap (`256KB`).

## 3. Mapping to Phase 8.5 Blockers (`B-1.1`..`B-1.6`), Phase 8.6.1 & Phase 8.6.3 Findings
- **B-1.1..B-1.6:** All mapped cleanly to hardened Option A (see `ADR-0034` Rev 2.2.2 §3–§12).
- **`ADR34-R2-001`..`015`**, **`ADR34-DR-001`..`007`**, and **`ADR34-V21-001`..`007`:** All tracked individually in `REVISION-LOG.md` and cross-checked against `REV-2.1-INDEPENDENT-VERIFICATION.md` and `REVISION-AND-DELTA-REPORT.md`.
