# Paymob & Stripe Official Compatibility & Verification Matrix — ADR-0034 (Rev 2.2.2)

- **Verification Dates:** `2026-12-31` & `2027-01-01`
- **Primary Sources Verified:** Official Paymob Developer Portal (`developers.paymob.com`) and Official Stripe Documentation (`docs.stripe.com`)
- **Rule:** Zero live credentials used; zero real payments/calls made. Paymob and Stripe verification rules are strictly isolated in separate classes. **All outbound provider verification HTTP calls run strictly outside `DB::transaction()` / row locks.**

## 1. Side-by-Side Comparison

| Dimension | **Paymob (Transaction Processed Callback)** | **Stripe (Snapshot Webhook Event — `2025-03-31.basil`)** |
|---|---|---|
| HTTP Method & Format | `POST` JSON (`type: "TRANSACTION"`, `obj: {...}`) | `POST` JSON (`id: "evt_..."`, `type`, `created`, `data.object`) |
| Signature Location | **URL query string** (`?hmac=<128-hex>`) — *NOT* body or custom header | **HTTP Header** `Stripe-Signature: t=<unix>,v1=<64-hex>[,v1=...]` |
| Hash Algorithm | **HMAC-SHA-512** (lowercase hex, 128 chars) | **HMAC-SHA-256** (lowercase hex, 64 chars) |
| Signed Message | Exact **20 concatenated field values** from `obj` (no keys, no delimiter, booleans lowercase `true`/`false`) | `"{t}.{raw_request_body}"` |
| Raw Body Signed? | **NO** — `$expectedRaw512` fallback **removed** | **YES** — unmodified `$request->getContent()` |
| Timestamp Replay Window | `created_at` is inside `obj` (not delivery time). Rely on unique `obj.id` idempotency + checkout TTL + one-time consumption | Enforce **300s default tolerance** (`abs(time() - $t) <= 300`). Never `0`. |
| Secret Rotation | Single HMAC secret (optional dual-secret window if configured) | Multiple `v1=` values — accept if **any** `v1` matches via `hash_equals` |
| Unsigned Fields (DO NOT TRUST) | `obj.order.data`, `obj.order.merchant_order_id` (`special_reference`), `obj.order.shipping_data`, `payment_key_claims`, **`parent_transaction`**, **`is_refund`** | `metadata`, `subscription_data.metadata` (hint only — server-verify!), debug header tags (`v0`, `secret`, `destination`, `payload`) |
| Authoritative Correlation Key | **`obj.order.id`** (HMAC #14, returned as **`intention_order_id`** from `POST /v1/intention/`) | `session.id` (`cs_...`), `subscription` (`sub_...`), local `stripe_payment_intent_id` / `stripe_charge_id` |
| Unified Success Predicate | `type === 'TRANSACTION' && success === true && pending === false && error_occured === false && is_voided === false && is_refunded === false && is_auth === false && (is_standalone_payment === true || is_capture === true) && integration_id ∈ allowlist` | Checkout: `payment_status === 'paid'` (or `async_payment_succeeded`). Invoice: `status === 'paid'` + exact `amount_paid` minor units + currency (and `subscription.status IN ('active','trialing')` on out-of-order initial `invoice.paid` — `ADR34-V21-007`) |
| Refund Identity | Child refund txn: **`paymob:txn:{obj.id}:refund`** (`has_parent_transaction=true && is_capture=false && is_auth=false && success=true && pending=false && error_occured=false`, **outside-TX HTTPS `GET /api/acceptance/transactions/{obj.id}` w/ 8-field matrix**); parent `is_refunded = true`: `business_key = NULL` (triggers inquiry/review) | **`refund.created` / `refund.updated` / `refund.failed`** (`succeeded`\|`failed`\|`canceled`\|`pending`\|`requires_action`): **`stripe:refund:{re_id}:{status}`** (primary triggers); `charge.refunded`: **`stripe:charge:{ch_id}:refunded_total:{amount_refunded_cents}`** (recompute cumulative `status === 'succeeded'` sum via **paginated `GET /v1/refunds?charge={ch_id}&limit=100` outside TX** — `ADR34-V21-001`; async `refund.failed` reversal reverts `'refunded' → 'paid'` when `sum < amount_cents` & restores tenant only when all 4 guards pass — `ADR34-V22-001`) |
| Retry Behavior | Retries on non-`2xx` | Retries up to **3 days**; List Events API recovers up to **30 days** (`delivery_success=false`) — *NOT a permanent archive!* |
| Regional Base URLs / API Auth | Allowlisted `PAYMOB_BASE_URL`: `https://accept.paymob.com` (EGY), `https://ksa.paymob.com` (KSA), `https://uae.paymob.com` (UAE), `https://oman.paymob.com` (OMN). Intention/Refund: `Authorization: Token <secret_key>`. Inquiry: **`Authorization: Bearer <auth_token>`** from `POST /api/auth/tokens` using `api_key` (**1h expiry**; single refresh on `401`!). | Single global API (`https://api.stripe.com`); **pin & confirm** Dashboard endpoint API version (`2025-03-31.basil` or later) |

> **Currency Helper Warning (`ADR34-V21-007`):** `CurrencyAmount` **MUST NOT reuse `CurrencyHelper::resolveCode()` (`L34`)**, which silently defaults unknown currency codes to `'SAR'`. Unknown ISO-4217 codes must throw and log a warning. Note that `JOD` appears in tests as a **3-decimal ISO test-only case** (not an active signup currency in `SignupController::ALLOWED_CURRENCIES` or `CurrencyHelper::CURRENCY_MAP`).

## 2. Paymob Official 20-Field HMAC Order (Verified)

Exact lexicographical order from `payload.obj`:
1. `amount_cents`
2. `created_at`
3. `currency`
4. `error_occured` *(single `r`)*
5. `has_parent_transaction`
6. `id` (`obj.id`)
7. `integration_id`
8. `is_3d_secure`
9. `is_auth`
10. `is_capture`
11. `is_refunded`
12. `is_standalone_payment`
13. `is_voided`
14. `order.id` (`obj.order.id`)
15. `owner`
16. `pending`
17. `source_data.pan`
18. `source_data.sub_type`
19. `source_data.type`
20. `success`

**Serialization Rules:** Reject non-scalar values (`400 MALFORMED_PAYLOAD`); booleans → `'true'`/`'false'`; `null` → `''` (after validating required fields `id`, `order.id`, `amount_cents`, `currency`, `integration_id`). Reject non-string query `?hmac[]=...`; match `/^[a-f0-9]{128}$/`.

## 3. Paymob Refund, Void & Inquiry API Mechanics (`ADR34-R2-001`, `ADR34-DR-002`, `ADR34-V21-002`)

1. **Create Intention (`POST {base_url}/v1/intention/`):**
   - Header: `Authorization: Token <secret_key>`.
   - Response `201` returns **`intention_order_id`** (Paymob numeric order ID — **MUST persist into `pending_platform_checkouts.paymob_order_id` before redirect**), `id` (intention ID), and `client_secret`.
   - Pass `special_reference = checkout_reference` (returned as unsigned `obj.order.merchant_order_id`).
   - **No outbound idempotency key:** Always run Inquiry by `special_reference` before any retry after timeout.
   - **Auth→Capture Orders:** Store the **capture** child transaction ID as `invoice.paymob_transaction_id` (not the auth ID) so refund `parent_transaction` correlation matches accurately.
2. **Refund API (`POST {base_url}/api/acceptance/void_refund/refund`) & Parent/Child Callbacks:**
   - Processing a refund emits callbacks on the **parent transaction** (`has_parent_transaction: false`, `is_refunded: true`, `amount_cents` = original total) **AND** separate **child refund transactions** (`has_parent_transaction: true`, distinct `obj.id`, `parent_transaction: <parent_id>`, `amount_cents` = refunded slice).
   - **Partial Refund Safety:** Never use `paymob:txn:{obj.id}:refunded` on the parent (drops 2nd partial refund!) and never assume parent `is_refunded: true` means 100% full refund!
   - **CRITICAL HMAC SECURITY NOTE:** `is_refund` and `parent_transaction` are **NOT** in Paymob's 20-field HMAC concatenation! Require `has_parent_transaction === true && is_capture === false && is_auth === false && success === true && pending === false && error_occured === false` **AND** run **outside-TX** HTTPS `GET /api/acceptance/transactions/{obj.id}` (`Authorization: Bearer <auth_token>`, `Http::withoutRedirecting()`).
   - **Mandatory 8-Field API Response Verification Matrix:**
     1. `api.is_refund === true` *(for void: `api.is_void` / `api.is_voided` — **do NOT assume identical; confirm in Paymob Sandbox!**)*
     2. `api.is_capture === false && api.is_auth === false`
     3. `api.success === true && api.pending === false && api.error_occured === false`
     4. `(string) api.order.id === (string) webhook.obj.order.id === (string) invoice.paymob_order_id`
     5. `(string) api.parent_transaction === (string) invoice.paymob_transaction_id`
     6. `(int) api.amount_cents === (int) webhook.obj.amount_cents`
     7. `strtoupper(api.currency) === strtoupper(invoice.currency)`
     8. `api.integration_id ∈ config('services.paymob.allowed_integration_ids')`
   - Key each verified child refund on **`paymob:txn:{obj.id}:refund`** (**shared** across both parent-triggered inquiry and webhook callbacks). Parent `is_refunded: true` uses `business_key = NULL` and triggers inquiry/review if child refund hasn't reconciled.
3. **Void API:** Triggers parent callback with `is_voided: true` (`paymob:order:{order_id}:voided`) and child callback with `parent_transaction` (also require `success === true && pending === false && error_occured === false` + outside-TX HTTPS 8-field verify). **Sandbox Confirmation Item (`ADR34-R2-015`):** verify whether child void returns `is_void` or `is_voided` on the `GET /api/acceptance/transactions/{id}` payload.
4. **Transaction Inquiry APIs (Auth Token, Error Contract & Last-Transaction Caveat):**
   - **Step 1 — Authenticate:** `POST {base_url}/api/auth/tokens` with `{"api_key": "<PAYMOB_API_KEY>"}` → cache `auth_token` in Redis (45 min TTL; **tokens expire after 1 hour**; **never log**).
   - **HTTP Error Contract:** Use `Http::withoutRedirecting()` on all calls. On HTTP **`401`**, evict cached `auth_token` and refresh **once**. Treat HTTP **`429` / `5xx` / timeout** as transient → return **`503 RETRY_LATER`** (never `200`).
   - **Step 2a — By Order / Reference:** `POST {base_url}/api/ecommerce/orders/transaction_inquiry` (`auth_token` in body + `order_id` or `merchant_order_id`).
     - **CRITICAL CAVEAT:** Returns **only the latest transaction** for the order! A later failed retry masks an earlier succeeded charge, and a refund child replaces the original payment. Never downgrade a fulfilled invoice based on Inquiry returning a newer failed retry; escalate ambiguous orders to `needs_reconciliation`.
   - **Step 2b — By Exact Transaction ID:** `GET {base_url}/api/acceptance/transactions/{txn_id}` (`Authorization: Bearer <auth_token>`, `Http::withoutRedirecting()`) — preferred when verifying a known webhook `obj.id` or child refund! *(Note: standalone Paymob portal doc page for this endpoint was not directly indexed — confirm canonical endpoint/fields in Paymob Sandbox under `ADR34-R2-015`.)*
5. **Regional Base URL Allowlist (SSRF Guard):** Validate `config('services.paymob.base_url')` strictly against `['https://accept.paymob.com', 'https://ksa.paymob.com', 'https://uae.paymob.com', 'https://oman.paymob.com']`. Fail closed if misconfigured.
6. **Non-Transaction Callbacks:** `TOKEN` (query `hmac`, different 8-field list), `SUBSCRIPTION` (`hmac` in JSON body), `DELIVERY_STATUS` — all out of scope (`200 ignored`).

## 4. Stripe `2025-03-31.basil` Compatibility Rules (`ADR34-R2-002`, `003`, `ADR34-V21-001`, `005`, `007`)

1. **Removed Fields in `2025-03-31.basil` (DO NOT RELY ON):**
   - `charge.invoice` → **REMOVED**
   - `payment_intent.invoice` → **REMOVED**
   - `invoice.payment_intent`, `invoice.charge`, **`invoice.paid` *(boolean field on `Invoice` object — NOT the `invoice.paid` webhook event!)***, `invoice.paid_out_of_band`, `invoice.subscription` → **REMOVED**
   - *Note on `invoice.amount_paid`:* Starting in `2025-03-31.basil`, `invoice.amount_paid` includes **off-Stripe** / out-of-band payments as well as Stripe payments — verify Stripe-settled `invoice_payments` / expected `amount_cents` before auto-activating if partial/out-of-band invoicing is enabled.
2. **Replacement Correlation Paths:**
   - **Subscription ID on Invoice:** Verify `invoice.parent.type === 'subscription_details'` → read `invoice.parent.subscription_details.subscription`.
   - **Invoice → PaymentIntent:** Store `stripe_payment_intent_id` and `stripe_charge_id` on `platform_invoices` at fulfillment.
   - **Refund / Dispute → Invoice:** Look up local `platform_invoices` by `stripe_payment_intent_id` / `stripe_charge_id` **unlocked** first; fallback to **outside-TX paginated** `GET /v1/invoice_payments?payment[type]=payment_intent&payment[payment_intent]={pi_id}` (`has_more` + `starting_after`, verify each `Invoice` has `parent.type === 'subscription_details'`).
3. **Out-of-Order `invoice.paid` Before `checkout.session.completed`:**
   - Pass **`subscription_data.metadata.checkout_reference = checkout_reference`** when creating Checkout Session (`mode: 'subscription'`).
   - On `invoice.paid` with no local `stripe_subscription_id` match, treat `invoice.parent.subscription_details.metadata.checkout_reference` strictly as a lookup hint → call **outside-TX** `GET /v1/subscriptions/{sub_id}` confirming **`status IN ('active','trialing')`** and matching `metadata.checkout_reference`, then verify inside TX against `pending_platform_checkouts`. Return `503 RETRY_LATER` on API error.
4. **Refund Events (`2024-10-28.acacia`+ — `ADR34-V21-001`):**
   - Subscribe to **`refund.created`**, **`refund.updated`**, **`refund.failed`** (incl. async `succeeded → failed` reversals; keys `stripe:refund:{re_id}:{status}`), **and** `charge.refunded` (`stripe:charge:{ch_id}:refunded_total:{amount_refunded_cents}`).
   - **Primary vs Secondary Trigger:** Rely on `refund.created`/`updated`/`failed` per `re_id` as primary triggers because `charge.refunded`'s `business_key` can collide on a `0 → 5000 → 0 → 5000` flap (`BKEY_ALREADY_PROCESSED`).
   - **Mandatory Pagination & Outside-TX Execution:** `GET /v1/refunds?charge={ch_id}` defaults to **`limit=10`**! Always pass **`limit=100`**, loop while **`has_more === true`** using **`starting_after`**, run strictly **outside `DB::transaction()`**, count **only `status === 'succeeded'`** refunds, cap/alert (`OVER_REFUND_DETECTED`) if cumulative sum > `invoice.amount_cents`, and return **`503 RETRY_LATER`** on timeout/`429`/`5xx`/truncated page (never false `200` or partial sum!).
5. **Checkout Session Expire (`ADR34-V21-005`):**
   - Only `status === 'open'` sessions can be expired (`POST /v1/checkout/sessions/{id}/expire`). Dispatch via durable queued **`ExpireStripeCheckoutSessionJob`** (`afterCommit`, retry/backoff). Do **NOT** treat HTTP `400` as blanket success: distinguish already-`complete` / already-`expired` (specific error code or session `GET`) from malformed/other `400` errors (log + alert ops).
6. **Dispute Events:**
   - `charge.dispute.created` with `status === 'warning_needs_response'`: inquiry only, NO funds withdrawn, **do NOT suspend**.
   - `charge.dispute.created` with `needs_response`/`under_review`, or `charge.dispute.funds_withdrawn`: formal chargeback → `has_open_dispute = true`, bounded 3d grace on current invoice.
   - `charge.dispute.closed` (`won` | `warning_closed` | `lost`) & `charge.dispute.funds_reinstated`: restore **only** if suspended solely by matching `dp_id` (`suspended_reason === 'dispute:' . dp_id`) and unexpired (blocked by `'admin_manual'` and `'grace_expired'`); finalize suspension on `lost`.
7. **Subscription Lifecycle & Checkout Expiration:**
   - `checkout.session.expired` transitions open checkout to `expired`.
   - `customer.subscription.deleted` cancels matching current subscription (`subscription_status = 'cancelled'`, `is_active = false`). *Note: Stripe refund status uses US `'canceled'`; tenant/checkout status uses British `'cancelled'` (`ADR34-V21-004`).*
   - `customer.subscription.updated` syncs non-entitlement metadata only (never extends expiry / upgrades plan).
8. **3-Decimal Currencies (`KWD`, `BHD`, `OMR`):** Confirm Stripe settlement rounding rules (multiples of 10 minor units in supported charge modes) during Sandbox smoke test (`ADR34-R2-007`, `015`).

## 5. Official Documentation References & Claim-to-Source Mapping (`2026-12-31` & `2027-01-01`)

### Stripe (`docs.stripe.com`)
| Official URL | Verification Status | Specific Claim Supported |
|---|---|---|
| https://docs.stripe.com/changelog/basil/2025-03-31/add-support-for-multiple-partial-payments-on-invoices | **HTTP 200 Verified (`2027-01-01`)** | Removes `payment_intent`, `charge`, `paid` boolean field, `paid_out_of_band` from `Invoice`; removes `invoice` from `PaymentIntent`/`Charge`; `invoice.amount_paid` includes out-of-band payments. |
| https://docs.stripe.com/changelog/acacia/2024-10-28/refund-webhook-update | **HTTP 200 Verified (`2027-01-01`)** | Emits `refund.created`, `refund.updated`, **and `refund.failed`** for all refund types (incl. async reversals). |
| https://docs.stripe.com/api/refunds/list | **Verified via `search_web` (`2027-01-01`)** | `GET /v1/refunds?charge={ch_id}` `limit` ranges `1..100`, **default `10`**, cursor-paginated via `has_more` + `starting_after`. |
| https://docs.stripe.com/api/checkout/sessions/expire | **Verified via `search_web` (`2027-01-01`)** | Only `status = 'open'` Checkout Sessions can be expired (`complete`/`expired` return error). |
| https://docs.stripe.com/api/invoice_payments/list | Verified (`2026-12-31`) | Replacement correlation endpoint `GET /v1/invoice_payments`. |
| https://docs.stripe.com/api/refunds/object & https://docs.stripe.com/refunds & https://docs.stripe.com/testing | Verified (`2027-01-01`) | 5 refund statuses (`pending`, `requires_action`, `succeeded`, `failed`, `canceled`); async `succeeded → failed` emits `refund.failed`. |
| https://docs.stripe.com/api/disputes/object | Verified (`2026-12-31`) | Dispute statuses (`warning_needs_response`, `needs_response`, `under_review`, `won`, `lost`, `warning_closed`). |
| https://docs.stripe.com/webhooks & https://docs.stripe.com/webhooks/manage | Verified (`2026-12-31`) | Raw-body HMAC-SHA-256 `Stripe-Signature`, `300s` tolerance, 3-day retries, 30-day event retention. |
| https://docs.stripe.com/billing/subscriptions/webhooks & https://docs.stripe.com/checkout/fulfillment & https://docs.stripe.com/invoicing/overview & https://docs.stripe.com/api/events/types | Verified (`2026-12-31`) | Subscription webhook lifecycle, Checkout Session fulfillment, event types. |

### Paymob (`developers.paymob.com` — verified page titles & API paths)
*(Note: Paymob portal URLs were verified via `search_web` grounding redirects on `2026-12-31` and `2027-01-01`; confirm canonical deep URLs & regional endpoints in Paymob Sandbox under `ADR34-R2-015`.)*
- **HMAC Transaction Callback** — 20 lexicographical keys, query `?hmac=...`, HMAC-SHA-512
- **Create Intention API** — `POST /v1/intention/` returning `intention_order_id`, `id`, `client_secret`; `special_reference` → `obj.order.merchant_order_id`
- **Refund API** — `POST /api/acceptance/void_refund/refund` (`Authorization: Token <secret_key>`, `transaction_id`, `amount_cents`; parent `is_refunded: true` + child `parent_transaction`)
- **Void API** — `Authorization: Token <secret_key>`, `transaction_id` (parent `is_voided: true` + child `parent_transaction`; confirm child `is_void` vs `is_voided` in Sandbox)
- **Transaction Inquiry APIs** — `POST /api/ecommerce/orders/transaction_inquiry` (`auth_token` in body + `order_id`/`merchant_order_id`, returns latest txn only) & `GET /api/acceptance/transactions/{txn_id}` (`Authorization: Bearer <auth_token>`, 1h expiry — **standalone portal page unindexed, confirm in Sandbox!**)
- **Regional Base URLs** — `https://accept.paymob.com`, `https://ksa.paymob.com`, `https://uae.paymob.com`, `https://oman.paymob.com`

### PostgreSQL (`postgresql.org`)
- https://www.postgresql.org/docs/current/queries-order.html — `ORDER BY` `DESC` (`true > false`), deterministic row ordering.
- https://www.postgresql.org/docs/current/ddl-constraints.html — `CHECK` constraint `NULL` / `TRUE` evaluation semantics.
