# Test Strategy — ADR-0034 (Rev 2.2.2 — Design Only, Not Executed)

- **Status:** Planned (No test files modified or created in Phase 8.6.6)
- **Target Environments:** SQLite `>= 3.35.0` `:memory:` (fast CI) + **PostgreSQL 18** (authoritative CI/staging & multi-process concurrency)
- **Required Base Branch:** `integration/phase-8-critical-remediation` @ `556fe76` *(single comprehensive PR policy)*

## 1. Unit Tests

### `tests/Unit/Billing/StripeWebhookVerifierTest.php`
1. Accepts valid `Stripe-Signature` (`t` within `300s`, `v1` HMAC-SHA-256 over `"{t}.{rawBody}"`).
2. Accepts rotated secret when **second** `v1` matches.
3. Rejects missing header, malformed `t`, missing `v1`, tampered body, expired `t` (`> 300s` past), future `t` (`> 300s` ahead).
4. Rejects empty/missing secret in `local`, `testing`, `staging`, and `production` (**fail-closed**).
5. Rejects when `SystemSetting::getDecrypted()` fails (`DecryptException` returns `null`, never ciphertext).
6. Confirms tolerance constant is positive (`300`), never `0`.
7. Ignores unknown/debug header tags (`v0`, `secret`, `destination`, `payload`).

### `tests/Unit/Billing/PaymobWebhookVerifierTest.php`
1. Matches official Paymob 20-field lexicographical concatenation vector (HMAC-SHA-512, lowercase hex).
2. Accepts `hmac` **only** from query string (`?hmac=...`); rejects header/body `hmac` and array `?hmac[]=...`.
3. Rejects raw-body SHA-512 HMAC (`$expectedRaw512` removed) and non-hex/wrong-length `hmac` (`!== 128`).
4. Rejects non-scalar values in any of the 20 fields (`400 MALFORMED_PAYLOAD`).
5. Formats booleans lowercase `'true'`/`'false'`; handles `null` fields cleanly.
6. Rejects empty/missing secret in **all** environments (**fail-closed**).
7. Rejects empty or non-allowlisted `integration_id`.
8. Ignores non-`TRANSACTION` `type` (`TOKEN`, `DELIVERY_STATUS`, `SUBSCRIPTION`).
9. Enforces unified Paymob success predicate (`is_auth === false && (is_standalone_payment === true || is_capture === true)`).

### `tests/Unit/Billing/CurrencyAmountTest.php`
1. Exact integer minor-unit conversions for `0`-decimal (`JPY`), `2`-decimal (`SAR`, `EGP`, `AED`, `QAR`, `USD`, `EUR`), and `3`-decimal (`KWD`, `BHD`, `OMR`, plus **`JOD` as a test-only 3-decimal ISO case** — *not* an active signup currency in `SignupController::ALLOWED_CURRENCIES` or `CurrencyHelper::CURRENCY_MAP`!) with zero float drift.
2. String/BCMath backfill round-trip for `1.235 KWD` → `1235` minor units (no truncation to `1.24`).
3. Rejects negative/overflow amounts, non-exact/rounding strings, and **unknown/invalid ISO-4217 codes** (throws & logs warning — explicitly verifies `CurrencyAmount` does **NOT** reuse `CurrencyHelper::resolveCode()` defaulting to `'SAR'`! — `ADR34-V21-007`).

### `tests/Unit/Security/AuditLogServiceRedactionTest.php`
1. Verifies `REDACTED_KEYS` masks `hmac`, `signature`, `stripe-signature`, `x-paymob-hmac`, `pan`, `card`, `card_number`, `masked_pan`, `cvv`, `api_key`, `private_key`, `secret_key`, `webhook_secret`, `auth_token`, `client_secret`, `authorization`, `reset_url`, `setup_url`.

## 2. Existing Test Suite Updates (Blocker `B-1.6`)

- **`apps/backend/tests/Feature/BillingWebhookTest.php`:** Update Tests 1–4 to seed `pending_platform_checkouts`, valid signatures, exact integer amounts, currencies, `payment_status: 'paid'`, `type: 'TRANSACTION'`, and `event.id`. Preserve Test 5 (`tenants:check-subscriptions`).
- **`apps/backend/tests/Feature/SuperAdminBillingAndCmsTest.php` (`L200-402`):** Update webhook fixtures to pre-seed checkouts and bind strictly via DB keys (not unsigned `order.data`).

## 3. New Security Regression Suite: `apps/backend/tests/Feature/Security/BillingWebhookSecurityTest.php` (28 Tests)

1. **Fail-Closed Empty Secrets** (all envs + `config:cache` simulation).
2. **Paymob Unsigned `order.data` Forgery** (1.00 SAR HMAC + Enterprise `order.data` → `rejected`).
3. **Paymob Unsigned `merchant_order_id` Forgery** (strict binding by `intention_order_id`).
4. **Paymob Lifecycle Guards** (`pending`, `error_occured`, `is_voided`, `is_refunded`, `is_auth` alone).
5. **Paymob Amount & Currency Mismatch** (underpay, overpay, `EGP` vs `SAR`).
6. **Paymob Parent + 2 Child Partial Refunds, 8-Field API Matrix & Forged `is_refund` Guard** (`has_parent_transaction=true`, `is_capture=false && is_auth=false && success && !pending && !error_occured` + outside-TX HTTPS `GET /api/acceptance/transactions/{obj.id}` w/ `Authorization: Bearer <auth_token>` & `Http::withoutRedirecting()`; distinct `paymob:txn:{obj.id}:refund`; 2nd partial refund NOT dropped; forged unsigned `is_refund: true` capture rejected; **mismatched API `order.id`/`parent_transaction`/`amount_cents`/`currency`/`integration_id` rejected**; **Auth→Capture `parent_transaction` matches stored capture child txn ID**; parent-first inquiry + child webhook zero double-add — `ADR34-V21-002`).
7. **Paymob Inquiry API Regional Auth Flow & Error Contract** (`api_key` → `auth_token`, allowlisted `PAYMOB_BASE_URL`, SSRF host rejection, **`401` evict + single refresh retry**, **`429`/`5xx`/timeout → `503 RETRY_LATER`** never `200`, latest-transaction failed-after-paid caveat — `ADR34-V21-002`).
8. **Stripe `checkout.session.completed` Async Flow** (`payment_status: 'unpaid'` → `awaiting_async_payment`, `async_payment_succeeded`, `async_payment_failed`, `checkout.session.expired`).
9. **Stripe Metadata Tampering** (client `metadata.plan_id` ignored).
10. **Stripe Replay & Dual-Event Dedup** (`checkout.session.completed` + `invoice.paid` + `invoice.payment_succeeded` share `stripe:{invoice_id}:invoice_paid`).
11. **Stripe Yearly Renewal Period** (uses subscription line item `period.end`, never `addMonth()`).
12. **Stripe Out-of-Order `invoice.payment_failed`** (guarded by `last_paid_period_end`; **`trialing` tenant with zero paid invoices NOT wrongly suppressed by backfill** — `ADR34-V21-004`).
13. **Stripe `2025-03-31.basil` Payload Without `charge.invoice`** (refund/dispute correlated via `stripe_payment_intent_id` / mocked outside-TX paginated `/v1/invoice_payments`).
14. **Stripe Partial/Full Refunds, 12-Refund Pagination, `refund.failed` Reversal & `dispute_lost` Guard** (`refund.created`/`updated`/`failed` cumulative `status === 'succeeded'` recompute via **paginated `GET /v1/refunds?charge={ch_id}&limit=100` (`has_more`, `starting_after`) outside `DB::transaction()`**; **mock 12-refund 2-page response sums all pages**; **async `refund.failed` (`stripe:refund:{re_id}:failed`) follows reversal transition matrix with atomic invoice-level guard `WHERE COALESCE(refund_source, '') <> 'dispute_lost'` — reverts `'refunded'` invoice to `'paid'` (keeping P1 alert if `sum > 0`) only when recomputed `sum < amount_cents` AND `refund_source !== 'dispute_lost'`, and auto-restores tenant ONLY when all 4 guards pass (`suspended_reason === 'full_refund:' . $invoice->id`, `subscription_expires_at > now()`, no other valid suspension reason, no other blocking payment/refund/dispute state; otherwise stays suspended & logs `refund_reversal_restore_blocked`)**; **required sub-cases (`ADR34-V221-002`)**: (a) `refund.failed` after `dispute_lost` (invoice stays `'refunded'`/`'dispute_lost'`, tenant stays `'suspended'`), (b) `refund.failed` before dispute outcome arrives, (c) `dispute.closed: lost` after partial refund (`has_open_dispute = false`, `refund_source = 'dispute_lost'`), (d) `dispute.closed: won` after prior suspension, (e) older event arriving after newer event, (f) duplicate `refund.failed`, (g) `refund.updated (succeeded)` after `dispute_lost` (keeps `'dispute_lost'`, emits `OVER_REFUND_DETECTED`), (h) multiple invoices with different `suspended_reason` values; **`/v1/refunds` timeout/`5xx`/truncated page returns `503 RETRY_LATER` with zero partial write**; **over-refund sum > `amount_cents` triggers `OVER_REFUND_DETECTED`**; **`charge.refunded` `0→5000→0→5000` flap handled via `refund.*` primary triggers** — `ADR34-V21-001`, `ADR34-V22-001`, `ADR34-V221-002`).
15. **Stripe Dispute Lifecycle & Admin Suspend/Cancel/Reactivate Guard** (`warning_needs_response` inquiry does NOT suspend; formal `needs_response` sets 3d bounded grace; `closed: won` restores **only** when `suspended_reason === 'dispute:' . dp_id` and unexpired; **`apps/backend/app/Http/Controllers/TenantController.php::update()` (`L191-257`, `'sometimes'` rules) runs inside `DB::transaction()` + `lockForUpdate()` and evaluates effective post-update values on partial payloads — setting `suspended_reason = 'admin_manual'` when effective `is_active === false` OR `subscription_status ∈ {'suspended','cancelled'}`** so won dispute never reactivates; **manual reactivation clears `suspended_reason = null` & `grace_period_expires_at = null` only when effective `is_active === true` AND `subscription_status === 'active'`**; **`CheckTenantSubscriptions` overwrites `'grace_expired'` blocking post-lapse auto-restore** — `ADR34-V21-004`, `ADR34-V22-003`, `ADR34-V221-003`).
16. **Stale Month-1 Refund After Month-2 Gateway/Manual Renewal & `NULL` `period_end` Case** (Month 1 invoice updated, Month 2 tenant remains `active`; **bank-transfer renewal via `PlatformInvoiceController::recordManualPayment()` advances `last_paid_period_end` & clears `suspended_reason` so prior Month 1 Stripe refund MUST keep tenant `active`!**; manual/one-time invoice with `period_end = NULL` uses explicit `(COALESCE(paid_at, created_at), id)` tie-breaker — `ADR34-V21-004`).
17. **Stripe `customer.subscription.deleted` & `updated`** (matches current `stripe_subscription_id`, sets `'cancelled'` + `is_active = false`; `updated` never extends expiry).
18. **Existing-Tenant Upgrade Binding (`B-1.5`)** (updates `plan_id` + `subscription_plan` + `billing_period`; unlocks all 5 plan gates).
19. **Active-Checkout Reuse, Supersede, `ExpireStripeCheckoutSessionJob` & Auth** (`store_manager` + `TENANT_MISMATCH`; double-click returns same checkout; switching plan cancels locally & dispatches durable queued `ExpireStripeCheckoutSessionJob` `afterCommit` — **HTTP `400` already-`complete`/`expired` handled gracefully while unexpected `400` logs + alerts ops!**; late payment on superseded checkout → `SUPERSEDED_CHECKOUT_PAID` without downgrade — `ADR34-V21-005`).
20. **Reserved Subdomain `'cashier'` Rejection & Webhook Bypass** (`store_slug = 'cashier'` rejected at checkout; `POST /api/webhooks/stripe` on `Host: cashier.muqtaren.com` succeeds even if a legacy `cashier` tenant is suspended!).
21. **Case-Insensitive `LOWER(email)` Collision & Typed Exception** (`Admin@Example.com` vs `admin@example.com` throws `OwnerEmailCollisionException`, exact `reason_code = OWNER_EMAIL_CONFLICT`, never attaches existing user).
22. **Post-Payment Password Setup Flow** (CSPRNG token generated **inside** `SendOnboardingInvitationJob::handle()`, **NEVER checks `users.password !== null` (`TenantProvisioningService.php:47` always assigns `Str::random(12)`)**; **skips iff `EXISTS (SELECT 1 FROM password_setup_tokens WHERE user_id = ? AND tenant_id = ? AND used_at IS NOT NULL)`**; **job retry/resend `DELETE`s prior `used_at IS NULL` tokens for `(user_id, tenant_id)` in a short TX (never stamps `used_at`!) before inserting SHA-256 hash**, UTC `72h` TTL, **atomic `UPDATE ... WHERE token_hash = ? AND email_lower = ? AND used_at IS NULL AND expires_at > ?` wrapped in `DB::transaction()` with password save asserting `$affected === 1`**, **expired token returns `422`**, **failed password save rolls back `used_at`**, **cross-email token reuse rejected**, `PasswordResetController` does NOT log plaintext `reset_url` in non-local envs — `ADR34-V21-006`, `ADR34-V22-002`).
23. **`ON CONFLICT` Conflict-Status Inspection** (conflicts against `processed`, `rejected`, `needs_reconciliation`, `failed` retry resume `< 5`, `processing` `503`, distinct `evt_2` colliding on `rejected` `business_key` creates `BKEY_CONFLICT_NONTERMINAL`).
24. **Bounded `503` Missing Checkout Age Cap & Row-Count Alert Guard** (`< 1h` → `503`; `>= 1h` → `200 needs_reconciliation MISSING_CHECKOUT` w/ `ON CONFLICT DO NOTHING` — **spurious P1 alert suppressed when affected row count === `0`** because concurrent worker committed `processed` — `ADR34-V21-005`).
25. **`billing:replay-event` Guards & PII-Redacted Fail-Closed** (refuses `processed`, requires `--actor`/`--reason`, honors expired unredacted checkout only with `--allow-expired`, **fails closed `CHECKOUT_PII_REDACTED` on `pii_redacted_at !== null` even with `--allow-expired`** — `ADR34-V21-003`, writes `AuditLog`).
26. **`IdentifyTenant` Post-Refund Revocation & `AnalyticsController` MRR** (fully refunded yearly tenant immediately gets `403 TENANT_INACTIVE` and drops from MRR).
27. **`StoreSettingsController::changePlan()` Hardening** (partially refunded invoice `refunded_amount_cents > 0`, `has_open_dispute = true`, **legacy `amount_cents IS NULL` with malformed/non-exact `amount` or `refunded_amount_cents > computed_cents` (equivalently `computed_cents - refunded_amount_cents < expected_cents`) failing closed `402`**, and unknown currency rejection; `BillingUpgradeSecurityTest` stays green — `ADR34-V21-007`, `ADR34-V221-001`).
28. **Hygiene, PII Pruning Idempotency & Deletion Guards** (`413` oversize; `400` malformed JSON; empty `external_reference` → `NULL`; **`billing:prune-checkouts` selects `WHERE purpose = 'onboarding' AND pii_redacted_at IS NULL` (never stamps non-onboarding `upgrade`/`renewal` checkouts!), sets `pii_redacted_at` and nulls all 3 PII columns (enforced by tightened `CHECK`) without PG `23514`, AND double-run preserves original `pii_redacted_at`** — `ADR34-V21-003`, `ADR34-V22-003`; `TenantController::destroy()` returns `409 TENANT_HAS_BILLING_RECORDS`).

## 4. PostgreSQL 18 Multi-Process Concurrency Tests (10 Tests — Exact Parity with `IMPLEMENTATION-PLAN.md`)

1. **4 Parallel Duplicate Stripe Webhooks (0 Pre-Existing Rows):** Exactly 1 tenant, 1 invoice, 1 `processed_webhook_events` row (`processed`), zero `25P02`.
2. **4 Parallel Duplicate Paymob Webhooks (0 Pre-Existing Rows):** Exactly 1 invoice and 1 period extension.
3. **Concurrent `checkout.session.completed` + `invoice.paid` (Same Time):** Exactly 1 `platform_invoices` row and 1 activation via `stripe:{invoice_id}:invoice_paid`.
4. **Out-of-Order `invoice.paid` Strictly BEFORE `checkout.session.completed` (Onboarding & Upgrade):** Exactly 1 tenant, 1 invoice, 1 activation (`ADR34-R2-003`).
5. **Concurrent `invoice.paid` + `invoice.payment_succeeded`:** Distinct `evt_...` for same `in_...` → 1 extension.
6. **Concurrent Onboarding Checkouts With Duplicate `store_slug` / `LOWER(email)` (Cross-Pair `(email1,slug2)` vs `(email2,slug1)`):** Deterministic `ORDER BY id` sweep prevents deadlock; partial active unique index blocks duplicate initiation; fulfillment savepoint catches `23505` cleanly (`ADR34-R2-005`, `009`, `ADR34-V21-005`).
7. **Concurrent Webhook Fulfillment + Super-Admin Manual Payment:** Universal lock order (`events → checkouts → tenants → invoices`) → zero `40P01` deadlocks.
8. **Concurrent Renewal Webhook + `tenants:check-subscriptions`:** `FOR UPDATE` + re-check ensures freshly renewed tenant is NEVER clobbered to `grace_period`/`suspended` (`ADR34-R2-008`).
9. **Concurrent Refund Webhook + Renewal Webhook on Same Tenant:** Unlocked `invoice.tenant_id` pre-read + outside-TX HTTP + `tenants → invoices` lock → zero `40P01` deadlocks (`ADR34-R2-008`, `ADR34-V21-001`, `002`).
10. **Concurrent `invoice_number` Sequence + `PlatformInvoiceController::update()` + `billing:prune-checkouts` (`FOR UPDATE SKIP LOCKED`) vs Late Webhook + `pg_indexes` Check:** Zero `23505`/`25P02`/`23514` collisions; late webhook transitioning `expired → needs_reconciliation` never races with PII redaction (`ADR34-V21-003`); asserts `platform_invoices_gateway_ext_ref_unique`, `processed_webhooks_gateway_event_unique`, `pending_checkouts_paymob_order_unique`, `pending_checkouts_active_tenant_purpose_unique`, and `users_email_lower_unique` exist and are valid (`indisvalid = true`).
