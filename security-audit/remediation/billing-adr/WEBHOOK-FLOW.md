# Webhook Processing Flow & Transaction Design — ADR-0034 (Rev 2.2.2)

## 1. End-to-End Checkout + Webhook + Password Setup Sequence

```mermaid
sequenceDiagram
    autonumber
    actor U as Store Owner / Visitor
    participant API as CheckoutController
    participant DB as PostgreSQL 18
    participant GW as Stripe / Paymob API
    participant MW as IdentifyTenant (Bypass)
    participant WH as BillingWebhookController
    participant V as Verifier & Normalizer
    participant F as BillingFulfillmentService
    participant Q as Queue (Post-Commit)

    U->>API: POST /api/billing/checkout (auth:sanctum, store_manager) OR /api/public/onboarding/checkout
    API->>DB: Lock tenant (if existing) -> sweep expired active checkouts (onboarding: BOTH owner_email_lower & store_slug_lower, ORDER BY id FOR UPDATE)
    alt Identical active checkout exists
        API-->>U: 200 { checkout_url, checkout_reference } (idempotent reuse)
    else Different plan/period/gateway active checkout exists
        API->>DB: Mark old checkout 'cancelled' + superseded_by_checkout_id (zero HTTP under lock!)
        DB-->>Q: DB::afterCommit dispatch durable ExpireStripeCheckoutSessionJob (retry/backoff; distinguish benign 400 vs error)
    end
    API->>DB: INSERT pending_platform_checkouts (status='initiated', expected_amount_cents)
    API->>GW: Create Session (subscription_data.metadata.checkout_reference + Idempotency-Key) / Paymob Intention
    GW-->>API: session_id (cs_...) OR intention_order_id + checkout_url
    API->>DB: UPDATE gateway_checkout_id / paymob_order_id, status='awaiting_payment'
    API-->>U: 201 { checkout_url, checkout_reference }
    U->>GW: Complete payment on hosted checkout
    GW->>MW: POST /api/webhooks/{gateway} (<= 256KB)
    MW->>WH: Reset tenant context & bypass tenant-blocking (HMAC enforces auth)
    WH->>V: Verify signature (Fail-Closed) + normalize DTO
    WH->>F: Pre-TX external HTTP verify (if needed; NEVER inside DB::transaction!)
    WH->>F: Execute idempotent DB::transaction() (max 3 deadlock retries)
    F->>DB: Claim processed_webhook_events (status='processing', ON CONFLICT DO NOTHING)
    F->>DB: If conflict -> SELECT ... ORDER BY (provider_event_id = ?) DESC LIMIT 1 FOR UPDATE
    F->>DB: Lock checkouts -> tenants -> platform_invoices (refund/dispute pre-reads tenant_id unlocked)
    F->>DB: Verify status, pii_redacted_at IS NULL, exact amount_cents, currency, plan, stale/superseded guards
    F->>DB: Apply mutation + sync platform_invoices + mark checkout fulfilled + event processed
    DB-->>Q: DB::afterCommit dispatch SendOnboardingInvitationJob (onboarding only)
    WH-->>GW: 200 OK
```

## 2. HTTP Status Code Contract (`ADR34-R2-010`, `011`, `014`, `ADR34-V21-001`, `002`, `005`)

| Scenario | HTTP Status | Response `status` / `code` | Gateway Action | Local Audit State |
|---|---:|---|---|---|
| Empty secret / invalid HMAC / stale Stripe `t` / `DecryptException` | `401` | `INVALID_WEBHOOK_SIGNATURE` | Retry / fail | Redacted security log (no DB claim to avoid unauth DB flood) |
| Request body exceeds `256KB` (Nginx `1m`) | `413` | `PAYLOAD_TOO_LARGE` | Stop | Security metric/log |
| Malformed JSON / invalid UTF-8 / non-scalar Paymob 20-field value | `400` | `MALFORMED_PAYLOAD` | Stop / alert | Redacted warning log |
| Unsupported event type (e.g., Paymob `TOKEN`, `SUBSCRIPTION`) | `200` | `ignored` | Stop | Lightweight log; no mutation |
| Duplicate `provider_event_id` in terminal status (`processed`/`ignored`/`rejected`/`needs_reconciliation`/`duplicate`) | `200` | `duplicate` | Stop | Keep original row untouched |
| Different `provider_event_id` colliding on `processed` `business_key` | `200` | `duplicate` | Stop | Insert secondary audit row (`business_key = NULL`, `BKEY_ALREADY_PROCESSED`) |
| Different `provider_event_id` colliding on non-terminal `business_key` (`rejected`/`needs_reconciliation`/`failed`) | `200` | `needs_reconciliation` | Stop | Insert secondary audit row (`business_key = NULL`, `BKEY_CONFLICT_NONTERMINAL`) + **P1 alert** |
| Existing `provider_event_id` in `processing` | `503` | `RETRY_LATER` | **Retry** | Alert P1 if `updated_at < now() - 5m` |
| External provider API failure (`429` / `5xx` / timeout / truncated Stripe refund page) during outside-TX verification | `503` | `RETRY_LATER` | **Retry** | **Never** commit partial sum or false `200`! |
| Valid payment, **missing local checkout**, event age **`< 1 hour`** | `503` | `RETRY_LATER` | **Retry** | Roll back + post-rollback Redis-deduped inquiry job |
| Valid payment, **missing local checkout**, event age **`>= 1 hour`** | `200` | `needs_reconciliation` | Stop retry storm | `INSERT ... ON CONFLICT DO NOTHING`; **emit P1 alert ONLY if affected rows === `1`** (if `0`, inspect existing row & return actual status / `200 duplicate`) |
| Valid signature, **amount / currency / `integration_id` / state mismatch** | `200` | `rejected` | Stop retry storm | `status = 'rejected'`, `reason_code`, P1 `AuditLog` |
| Valid signature, **expired/cancelled/superseded/PII-redacted checkout paid** or **owner email/slug/subdomain conflict** | `200` | `needs_reconciliation` | Stop retry storm | `status = 'needs_reconciliation'`, `reason_code` (`CHECKOUT_PII_REDACTED`, etc.), P1 alert |
| Transient DB deadlock (`40P01`) / serialization (`40001`) after 3 retries | `503` | `TRANSIENT_FAILURE` | **Retry** | Roll back cleanly; optional short TX sets `failed` (`attempt_count < 5`) |
| Unhandled server error | `500` | `PROCESSING_ERROR` | **Retry** | Roll back cleanly; never leave stuck `processing` |
| Valid event fulfilled cleanly | `200` | `success` | Stop | `processed_webhook_events.status = 'processed'` |

## 3. Provider-Isolated Processing Rules

### 3.1 Paymob Pipeline (`PaymobWebhookVerifier` → `PaymobEventNormalizer`)
1. Extract `hmac` **exclusively** from query string (`?hmac=...`); reject arrays (`?hmac[]=...`). Normalize `strtolower(trim($hmac))` and require `/^[a-f0-9]{128}$/`.
2. Require `payload.type === 'TRANSACTION'`. Ignore `TOKEN`, `DELIVERY_STATUS`, `SUBSCRIPTION` with `200 ignored`.
3. Reject non-scalar values in any of the 20 fields (`400 MALFORMED_PAYLOAD`). Compute exact 20-field concatenation (lowercase `'true'`/`'false'`), HMAC-SHA-512, `hash_equals`. **No raw-body SHA-512 fallback.**
4. Validate required typed fields (`obj.id`, `obj.order.id` strict integer/digit string, `obj.amount_cents`, `obj.currency`, `obj.integration_id`).
5. **Fail closed** if `config('services.paymob.allowed_integration_ids')` is empty or `obj.integration_id` is not allowlisted.
6. **Classify lifecycle state (`ADR34-R2-001`, `ADR34-R2-014`, `ADR34-DR-002`, `ADR34-V21-002`):**
   - **Child refund** (`has_parent_transaction === true && is_capture === false && is_auth === false && success === true && pending === false && error_occured === false`) **AND** **outside-TX** server-verified via HTTPS `GET /api/acceptance/transactions/{obj.id}` using **`Authorization: Bearer <auth_token>`** and **`Http::withoutRedirecting()`** (evict cached `auth_token` & refresh **once** on HTTP `401`; return **`503 RETRY_LATER`** on `429`/`5xx`/timeout — **never** `200`!):
     - Verify **all 8 API response fields** before entering `DB::transaction()`:
       1. `api.is_refund === true` *(for void: `api.is_void` / `api.is_voided` — confirm exact field in Sandbox!)*
       2. `api.is_capture === false && api.is_auth === false`
       3. `api.success === true && api.pending === false && api.error_occured === false`
       4. `(string) api.order.id === (string) webhook.obj.order.id === (string) invoice.paymob_order_id`
       5. `(string) api.parent_transaction === (string) invoice.paymob_transaction_id` *(for Auth→Capture orders, store the **capture** child txn ID as `invoice.paymob_transaction_id`!)*
       6. `(int) api.amount_cents === (int) webhook.obj.amount_cents`
       7. `strtoupper(api.currency) === strtoupper(invoice.currency)`
       8. `api.integration_id ∈ config('services.paymob.allowed_integration_ids')`
     - `business_key = paymob:txn:{obj.id}:refund` (**shared** across parent-first inquiry and webhook delivery!). Atomically add `amount_cents` to `refunded_amount_cents` under `tenants → platform_invoices` lock (alert `OVER_REFUND_DETECTED` if `refunded_amount_cents + child.amount_cents > invoice.amount_cents`). If `refunded_amount_cents >= amount_cents` and invoice is current → suspend (`is_active = false`, `subscription_status = 'suspended'`, `grace_period_expires_at = null`); else mark partial refund alert & block `changePlan()`.
   - **Child void** (`has_parent_transaction === true && is_voided === true && success === true && pending === false && error_occured === false` **AND** same outside-TX HTTPS 8-field verification): `payment_voided_child` (`business_key = paymob:txn:{obj.id}:void`).
   - **Parent refund notification** (`has_parent_transaction === false && is_refunded === true`): `business_key = NULL`, `provider_event_id = txn:{obj.id}:parent_refunded:{created_at}`. **Do NOT blindly set full refund** (parent `amount_cents` stays original order total!). Dispatch inquiry/flag `needs_reconciliation`; any discovered child uses the **same** `paymob:txn:{child_id}:refund` key.
   - **Parent void** (`has_parent_transaction === false && is_voided === true`): `business_key = paymob:order:{order_id}:voided`. Full reversal on current invoice (`status = 'void'`, `is_active = false`, `subscription_status = 'suspended'`).
   - `pending === true` → `payment_pending` (`business_key = NULL`).
   - `is_auth === true && is_capture === false` → `payment_authorized` (`business_key = NULL`).
   - `error_occured === true || success !== true` → `payment_failed` (`business_key = NULL`).
   - **Unified Success Predicate (`ADR34-R2-014`):**
     `type === 'TRANSACTION' && success === true && pending === false && error_occured === false && is_voided === false && is_refunded === false && is_auth === false && (is_standalone_payment === true || is_capture === true)` → `payment_succeeded` (`business_key = paymob:order:{order_id}:paid`).
7. Bind strictly via `pending_platform_checkouts.paymob_order_id = (string) $obj['order']['id']` (`intention_order_id`). **Never trust `obj.order.data` or unsigned `merchant_order_id`.**

### 3.2 Stripe Pipeline (`StripeWebhookVerifier` → `StripeEventNormalizer` — `2025-03-31.basil`)
1. Read unmodified raw body and `Stripe-Signature` header. Parse `t` (digits only) and all `v1` values. Enforce `abs(time() - (int) $t) <= 300` (never `0`). Verify `hash_hmac('sha256', "{$t}.{$rawBody}", $secret)` with `hash_equals` against any `v1`.
2. Parse JSON (`JSON_THROW_ON_ERROR`); require `id` (`evt_...`), `type`, `created`.
3. **API `2025-03-31.basil` Extraction Rules (`ADR34-R2-002`, `ADR34-V21-001`):**
   - Subscription ID from `Invoice`: require `invoice.parent.type === 'subscription_details'` → `invoice.parent.subscription_details.subscription` (legacy `invoice.subscription` fallback only with version warning if endpoint pinned pre-basil).
   - **NEVER rely on removed `charge.invoice`, `payment_intent.invoice`, or the removed `invoice.paid` boolean field!** Resolve refunds/disputes via local `platform_invoices.stripe_payment_intent_id` / `stripe_charge_id` first, then **outside-TX paginated** `GET /v1/invoice_payments?payment[type]=payment_intent&payment[payment_intent]={pi_id}`, else `needs_reconciliation`.
4. **Event Handling:**
   - `checkout.session.completed`: `payment_status === 'paid'` → `payment_succeeded` (`stripe:{invoice_id}:invoice_paid` if `session.invoice` exists, else `stripe:{session_id}:checkout_paid`); persist `stripe_payment_intent_id`, `stripe_charge_id`, `stripe_subscription_id`. If `payment_status !== 'paid'` → `awaiting_async_payment` (`business_key = NULL`).
   - `checkout.session.async_payment_succeeded` → `payment_succeeded` (same canonical `business_key`).
   - `checkout.session.async_payment_failed` → `payment_failed` (`business_key = NULL`; checkout → `failed`).
   - `checkout.session.expired` → `business_key = stripe:{session_id}:expired`; transition `initiated`/`awaiting_payment` → `expired`.
   - `invoice.paid` / `invoice.payment_succeeded`: `status === 'paid'`, **`business_key = stripe:{invoice_id}:invoice_paid`**, `external_reference = invoice.id`.
     - **Out-of-order initial `invoice.paid` (`ADR34-R2-003`):** If neither `tenants.stripe_subscription_id` nor `pending_platform_checkouts.stripe_subscription_id` matches yet, read **`invoice.parent.subscription_details.metadata.checkout_reference`** strictly as a lookup hint → call **`GET /v1/subscriptions/{sub_id}` outside `DB::transaction()`** confirming `status IN ('active','trialing')` and matching metadata → lock `pending_platform_checkouts` → verify exact amount/currency/plan! Return `503 RETRY_LATER` if Stripe GET fails. Save `stripe_subscription_id` onto checkout so later `checkout.session.completed` hits `BKEY_ALREADY_PROCESSED`.
     - Allow `amount_paid === 0` only when `amount_due === 0` and subscription is `trialing` / approved discount.
     - Use subscription charge line item `period.end` (or `invoice.period_end`), never blindly `lines.data[0].period.end`. Fallback uses `tenants.billing_period`.
   - `invoice.payment_failed`: `stripe:{invoice_id}:invoice_failed`. Out-of-order guard: ignore if `period_end <= tenant.last_paid_period_end` or invoice already `paid`. Otherwise set `subscription_status = 'grace_period'`, `is_active = true`, `grace_period_expires_at = now()->addDays(3)`.
   - **`refund.created` / `refund.updated` / `refund.failed`** (`succeeded`\|`failed`\|`canceled`\|`pending`\|`requires_action` — **`ADR34-V21-001`, `ADR34-V22-001`, `ADR34-V221-002`**): `stripe:refund:{re_id}:{status}` (incl. `stripe:refund:{re_id}:failed`!). Correlate via local `stripe_payment_intent_id` / `stripe_charge_id` → outside-TX paginated `/v1/invoice_payments`. **Include only `status === 'succeeded'` refunds** and recompute authoritative cumulative succeeded total via **paginated `GET /v1/refunds?charge={ch_id}&limit=100` (loop while `has_more === true` using `starting_after` — Stripe default is `10`!) executed outside `DB::transaction()`**. Return **`503 RETRY_LATER`** on timeout/`429`/`5xx`/truncated page (never false `200` or partial sum!). Cap/alert (`OVER_REFUND_DETECTED`) if cumulative succeeded total exceeds `invoice.amount_cents`. Full refund (`sum >= amount_cents`) on current invoice → `status = 'refunded'`, `refund_source = 'stripe_refund'`, `subscription_status = 'suspended'`, `is_active = false`, `grace_period_expires_at = null`, `suspended_reason = 'full_refund:' . invoice_id`. Partial refund (`0 < sum < amount_cents`) → `status = 'paid'`, `refund_source = 'stripe_refund'`, block `changePlan()`, P1 alert. **Async `refund.failed` reversal (`ADR34-V22-001`, `ADR34-V221-002`):** **atomic invoice-level guard `WHERE COALESCE(refund_source, '') <> 'dispute_lost'`** prevents reverting a lost-dispute invoice! Only after paginated recompute confirms `sum < amount_cents` AND `refund_source !== 'dispute_lost'`, revert prior `'refunded'` invoice to `'paid'` (keeping P1 note if `sum > 0`) and restore tenant (`active`, `is_active = true`, `suspended_reason = null`, `grace_period_expires_at = null`) **only if ALL 4 guards pass**: (1) `suspended_reason === 'full_refund:' . $invoice->id`, (2) `subscription_expires_at > now()`, (3) no other valid suspension reason, (4) no other blocking payment/refund/dispute state (otherwise stay suspended & log `refund_reversal_restore_blocked`). Out-of-order/duplicate events converge idempotently to live Stripe sum.
   - `charge.refunded`: `stripe:charge:{ch_id}:refunded_total:{amount_refunded_cents}`. Uses the same outside-TX paginated cumulative `status === 'succeeded'` recomputation. *Flap caveat (`ADR34-V21-001`):* `0 → 5000 → 0 → 5000` collides on `BKEY_ALREADY_PROCESSED`; therefore **`refund.created`/`updated`/`failed` per `re_id` are the primary triggers**.
   - **Current-Invoice Stale Guard (`ADR34-DR-004`, `ADR34-V21-004`):** If `invoice.period_end IS NOT NULL` and `tenant.last_paid_period_end IS NOT NULL`, require `invoice.period_end >= tenant.last_paid_period_end` AND no newer non-refunded `status = 'paid'` invoice. If either is `NULL`, treat as current iff no newer non-refunded `status = 'paid'` invoice exists. **Explicit `"newer"` tie-breaker:** `(COALESCE(paid_at, created_at), id)`.
   - `charge.dispute.created`:
     - `warning_needs_response` (inquiry, no funds withdrawn) → audit `DISPUTE_INQUIRY` + P1 alert; **do NOT suspend or block**.
     - `needs_response` / `under_review` (formal chargeback) → `has_open_dispute = true`, `open_dispute_id = dp_...`; if current invoice and `billing.dispute_auto_grace`, set `subscription_status = 'grace_period'`, `is_active = true`, `grace_period_expires_at = now()->addDays(3)`, `suspended_reason = 'dispute:' . dp_id`.
   - `charge.dispute.funds_withdrawn`: ensure `has_open_dispute = true` (covers inquiry escalation).
   - `charge.dispute.closed`:
     - `won` / `warning_closed` → clear `has_open_dispute`/`open_dispute_id`; restore `active` **only if** `suspended_reason === 'dispute:' . dp_id` (blocked by `'admin_manual'` and `'grace_expired'`!) AND `subscription_expires_at > now()`.
     - `lost` → if current invoice: `status = 'refunded'`, `refunded_amount_cents = amount_cents`, `refund_source = 'dispute_lost'`, `has_open_dispute = false`, `subscription_status = 'suspended'`, `is_active = false`, `grace_period_expires_at = null`, `suspended_reason = 'dispute_lost:' . dp_id`.
   - `charge.dispute.funds_reinstated`: same guarded restoration as `won`.
   - `customer.subscription.deleted`: `stripe:sub:{sub_id}:deleted`. If `sub_id === tenant.stripe_subscription_id` (and not stale event), set `subscription_status = 'cancelled'`, `is_active = false`, `grace_period_expires_at = null`, `suspended_reason = 'stripe_subscription_deleted'`.
   - `customer.subscription.updated`: `business_key = NULL`; sync non-entitlement flags only (ignore older `event.created < last_stripe_sub_event_at`); never extend expiry or upgrade plan.

## 4. Shared Atomic Lock & Conflict Decision Algorithm (`BillingFulfillmentService`)

```text
// PHASE A — OUTSIDE DB::transaction() (ZERO outbound HTTP inside DB locks! — ADR34-V21-001/002):
- Refund / Dispute pre-read (NO FOR UPDATE — prevents 40P01 lock inversion):
    preRead = SELECT id, tenant_id, paymob_order_id, paymob_transaction_id, currency, amount_cents
              FROM platform_invoices WHERE <pi/ch/order lookup>
    -> If preRead === NULL (ADR34-V22-003): NEVER dereference preRead fields!
       - Event age < 1h -> dispatch Redis-deduped inquiry (if Paymob) & return 503 RETRY_LATER
       - Event age >= 1h -> commit needs_reconciliation (INVOICE_NOT_FOUND, check affected rows before P1 alert) & return 200
- If Paymob child refund/void:
    GET /api/acceptance/transactions/{obj.id} (Bearer <auth_token>, Http::withoutRedirecting())
    -> 401: evict cache & refresh ONCE; 429/5xx/timeout -> return 503 RETRY_LATER
    -> Assert all 8 API fields match webhook + preRead invoice
- If Stripe refund.* / charge.refunded:
    Paginated GET /v1/invoice_payments (if local preRead miss; if still missing apply preRead === NULL rule above)
    Paginated GET /v1/refunds?charge={ch_id}&limit=100 (loop while has_more === true via starting_after)
    -> 429/5xx/timeout/truncation -> return 503 RETRY_LATER
    -> Sum ONLY status === 'succeeded' (cap/alert OVER_REFUND_DETECTED if > amount_cents)
- If out-of-order Stripe initial invoice.paid:
    GET /v1/subscriptions/{sub_id} -> verify status IN ('active','trialing') & metadata.checkout_reference
    -> 429/5xx/timeout -> return 503 RETRY_LATER

// PHASE B — SHORT ATOMIC TRANSACTION (zero external HTTP calls!):
BEGIN TRANSACTION (up to 3 retries on PG 40001 / 40P01; jittered 50ms/150ms/300ms)
  1. Claim row:
     claimed = DB::selectOne(
       'INSERT INTO processed_webhook_events (..., status, attempt_count) VALUES (..., ''processing'', 1)
        ON CONFLICT DO NOTHING RETURNING id', [...]
     )
     // NOTE: status='processing' is strictly in-TX and NEVER committed externally!
     IF claimed IS NULL:
       existing = SELECT id, status, provider_event_id, business_key, attempt_count
                  FROM processed_webhook_events
                  WHERE (gateway = ? AND provider_event_id = ?)
                     OR (business_key IS NOT NULL AND gateway = ? AND business_key = ?)
                  ORDER BY (provider_event_id = ?) DESC
                  LIMIT 1
                  FOR UPDATE
       - Same provider_event_id & terminal status -> return 200 duplicate
       - Same provider_event_id & status = 'failed' & attempt_count < 5 -> UPDATE status='processing', attempt_count+1 -> continue!
       - Same provider_event_id & status = 'failed' & attempt_count >= 5 -> UPDATE status='needs_reconciliation', reason_code='MAX_RETRIES_EXCEEDED' -> COMMIT -> 200
       - Same provider_event_id & status = 'processing' -> return 503 RETRY_LATER (P1 alert if > 5 min)
       - Different provider_event_id colliding on business_key:
           * existing.status = 'processed' -> INSERT audit row (business_key=NULL, status='duplicate', BKEY_ALREADY_PROCESSED) -> COMMIT -> 200
           * existing.status IN ('rejected','needs_reconciliation','failed') -> INSERT audit row (business_key=NULL, status='needs_reconciliation', BKEY_CONFLICT_NONTERMINAL) + P1 alert -> COMMIT -> 200
           * (if existing disappeared due to rollback, re-attempt claim once)

  2. If checkout flow (incl. out-of-order invoice.paid via metadata hint):
     SELECT * FROM pending_platform_checkouts WHERE ... FOR UPDATE
     -> If missing:
        ROLLBACK
        if eventAge < 1h: dispatch Redis-deduped inquiry job -> return 503 RETRY_LATER
        else:
          inserted = short TX INSERT needs_reconciliation (MISSING_CHECKOUT) ON CONFLICT DO NOTHING
          IF inserted === 1: emit P1 alert -> return 200 {status: "needs_reconciliation"}
          ELSE: SELECT existing row status -> return 200 duplicate / actual status (NO spurious P1 alert!)
     -> If onboarding AND (pii_redacted_at IS NOT NULL OR onboarding_payload IS NULL):
        mark event + checkout needs_reconciliation (CHECKOUT_PII_REDACTED) + P1 alert -> COMMIT -> 200
        (NEVER hit TenantProvisioningService.php:45 synthetic placeholder email!)
     -> Check status (cancelled/superseded/expired -> needs_reconciliation SUPERSEDED_CHECKOUT_PAID / CHECKOUT_EXPIRED)
     -> Check exact expected_amount_cents, expected_currency, active plan snapshot

  3. Lock tenant row FOR UPDATE (always AFTER checkouts, always BEFORE platform_invoices!).
     For refund/dispute: re-verify invoice.tenant_id === preRead.tenant_id after locking invoice.
     Check stale-checkout guard: if checkout.created_at < tenant.last_fulfilled_checkout_at -> needs_reconciliation (SUPERSEDED_CHECKOUT_PAID).

  4. Lock platform_invoices row FOR UPDATE (if updating existing invoice / refund / dispute).

  5. Apply mutation:
     - Onboarding: nested DB::transaction() SAVEPOINT around TenantProvisioningService::provision().
       Catch typed OwnerEmailCollisionException / SlugCollisionException / ReservedSubdomainException
       (fallback: PG 23505 constraint-name check) -> rollback savepoint -> needs_reconciliation!
     - Upgrade/Renewal: update plan_id, subscription_plan, billing_period, subscription_status='active',
       is_active=true, grace_period_expires_at=null, suspended_reason=null, subscription_expires_at,
       last_paid_period_end, last_fulfilled_checkout_at, gateway IDs (for Paymob Auth->Capture, store CAPTURE child txn ID as paymob_transaction_id!).
     - Refund/Dispute: check current-invoice guard (tie-breaker: (COALESCE(paid_at, created_at), id)) before revoking!
     - Insert/update platform_invoices using PG sequence nextval & normalized external_reference ('' -> NULL).

  6. Update pending_platform_checkouts (status='fulfilled', consumed_at=now(), linked IDs).
  7. Update processed_webhook_events (status='processed', processed_at=now(), linked IDs).
COMMIT
// Post-commit (DB::afterCommit): dispatch SendOnboardingInvitationJob (onboarding only; generates 256-bit CSPRNG token INSIDE handle(), NEVER checks users.password !== null [TenantProvisioningService.php:47 always assigns Str::random(12)]; skips iff EXISTS (SELECT 1 FROM password_setup_tokens WHERE user_id = ? AND tenant_id = ? AND used_at IS NOT NULL), and DELETEs prior used_at IS NULL tokens for (user_id, tenant_id) in a short TX [never stamps used_at!] before storing SHA-256 hash; POST /api/auth/setup-password runs atomic UPDATE ... AND email_lower = ? + users.password update inside DB::transaction() asserting $affected === 1; expired token returns 422).
```

**Universal Lock Order Guarantee:** `processed_webhook_events` → `pending_platform_checkouts` → `tenants` → `platform_invoices`. Applies identically to `BillingFulfillmentService`, `CheckTenantSubscriptions`, `PlatformInvoiceController::update()`, and `PlatformInvoiceController::recordManualPayment()` (which also advances `last_paid_period_end` monotonically to `$newExpiresAt` and clears `suspended_reason = null`). **Zero circular deadlock cycle, zero outbound HTTP inside row locks.**
