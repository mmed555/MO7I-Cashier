# Proposed Data Model & PostgreSQL 18 DDL — ADR-0034 (Rev 2.2.2)

- **Status:** Proposed Design Only (NO migrations created or executed)
- **Target DB:** PostgreSQL 18 (production) + SQLite `>= 3.35.0` compatibility (local/CI tests; note `FOR UPDATE` is a no-op on SQLite)
- **Required Base Branch:** `integration/phase-8-critical-remediation` @ `556fe76` *(never `main @ 90753df`)*

---

## 1. Table: `pending_platform_checkouts`

Holds the **authoritative server-side payment intent** created **before** redirecting the user to Stripe or Paymob.

| Column | PG Type | Nullable | Default | Purpose / Constraint |
|---|---|---|---|---|
| `id` | `BIGSERIAL PK` | NO | — | Surrogate key |
| `checkout_reference` | `VARCHAR(64)` | NO | — | `UNIQUE`; opaque ID (`chk_<ulid>`), sent as Stripe `client_reference_id` + `subscription_data.metadata.checkout_reference` & Paymob `special_reference` |
| `gateway` | `VARCHAR(32)` | NO | — | `CHECK (gateway IN ('stripe', 'paymob'))` |
| `gateway_checkout_id` | `VARCHAR(128)` | YES | `NULL` | Stripe `cs_...` / Paymob intention `id` |
| `paymob_order_id` | `VARCHAR(64)` | YES | `NULL` | **HMAC-covered** Paymob `intention_order_id` (`obj.order.id`) saved before redirect |
| `stripe_subscription_id` | `VARCHAR(128)` | YES | `NULL` | Populated upon verified `checkout.session.completed` or out-of-order `invoice.paid` |
| `purpose` | `VARCHAR(32)` | NO | — | `CHECK (purpose IN ('onboarding', 'upgrade', 'renewal'))` |
| `tenant_id` | `BIGINT` | YES | `NULL` | **`FK -> tenants(id) ON DELETE RESTRICT`** *(fixes `ADR34-R2-004` — prevents PG `23514` crash and upgrade→onboarding drift!)*; required for `upgrade`/`renewal`, `NULL` for `onboarding` |
| `plan_id` | `BIGINT` | NO | — | `FK -> subscription_plans(id) ON DELETE RESTRICT` |
| `plan_slug_snapshot` | `VARCHAR(64)` | NO | — | Frozen plan slug at checkout creation |
| `billing_period` | `VARCHAR(16)` | NO | — | `CHECK (billing_period IN ('monthly', 'yearly'))` |
| `expected_amount_cents` | `BIGINT` | NO | — | `CHECK (expected_amount_cents > 0)` (integer minor units) |
| `expected_currency` | `VARCHAR(3)` | NO | — | ISO-4217 uppercase (`SAR`, `EGP`, `USD`, `KWD`, `BHD`, `OMR`, etc.) |
| `currency_exponent` | `SMALLINT` | NO | `2` | `CHECK (currency_exponent IN (0, 2, 3))` |
| `owner_email_lower` | `VARCHAR(255)` | YES | `NULL` | Normalized lowercase owner email for onboarding (allows PG + SQLite partial unique index without JSON operator drift) |
| `store_slug_lower` | `VARCHAR(120)` | YES | `NULL` | Normalized DNS-label slug (`^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$`, not in `RESERVED_SUBDOMAINS`) |
| `onboarding_payload` | `JSONB` | YES | `NULL` | Minimal validated fields (`store_name`, `store_slug`, `owner_name`, `owner_email`, `owner_phone`, `business_type`). **NO plaintext passwords.** PII redacted (setting `pii_redacted_at = now()` using `WHERE purpose = 'onboarding' AND pii_redacted_at IS NULL` + `FOR UPDATE SKIP LOCKED`) 30d after terminal non-fulfilled state, 90d after fulfilled (`billing:prune-checkouts`). |
| `pii_redacted_at` | `TIMESTAMPTZ` | YES | `NULL` | Set when `billing:prune-checkouts` nulls terminal `onboarding` PII (`ADR34-DR-001`, `ADR34-V21-003`, `ADR34-V22-003`). Late webhook / `--allow-expired` replay seeing `pii_redacted_at IS NOT NULL` or `onboarding_payload IS NULL` **MUST fail closed** to `needs_reconciliation` (`CHECKOUT_PII_REDACTED`). |
| `status` | `VARCHAR(32)` | NO | `'initiated'` | `CHECK (status IN ('initiated','awaiting_payment','awaiting_async_payment','fulfilled','expired','cancelled','failed','needs_reconciliation'))` *(harmonized British `'cancelled'` — `ADR34-R2-012`)* |
| `superseded_by_checkout_id` | `BIGINT` | YES | `NULL` | `FK -> pending_platform_checkouts(id) ON DELETE SET NULL` (links cancelled superseded checkouts — `ADR34-R2-005`) |
| `expires_at` | `TIMESTAMPTZ` | NO | — | Default `+30 minutes` for `onboarding`, `+24 hours` for `upgrade`/`renewal` (Stripe bounds: `30m..24h`) |
| `consumed_at` | `TIMESTAMPTZ` | YES | `NULL` | Set once when fulfilled |
| `fulfilled_tenant_id` | `BIGINT` | YES | `NULL` | `FK -> tenants(id) ON DELETE SET NULL` *(audit link only, outside `purpose`/`tenant_id` CHECK)* |
| `fulfilled_invoice_id` | `BIGINT` | YES | `NULL` | `FK -> platform_invoices(id) ON DELETE SET NULL` |
| `created_by` | `BIGINT` | YES | `NULL` | `FK -> users(id) ON DELETE SET NULL` |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | NO | — | Laravel timestamps |

**Invariant `CHECK` Constraint (Tightened for `ON DELETE RESTRICT` & `billing:prune-checkouts` PII Redaction — `ADR34-R2-004`, `ADR34-DR-001`, `ADR34-V21-003`):**
```sql
CHECK (
    (purpose = 'onboarding'
        AND tenant_id IS NULL
        AND (
            (pii_redacted_at IS NULL
                AND onboarding_payload IS NOT NULL
                AND owner_email_lower IS NOT NULL
                AND store_slug_lower IS NOT NULL)
            OR
            (pii_redacted_at IS NOT NULL
                AND onboarding_payload IS NULL
                AND owner_email_lower IS NULL
                AND store_slug_lower IS NULL
                AND status IN ('expired', 'cancelled', 'failed', 'fulfilled'))
        ))
    OR
    (purpose IN ('upgrade', 'renewal')
        AND tenant_id IS NOT NULL)
)
```

**Deletion Policy (`ADR34-R2-004`):**
- `pending_platform_checkouts.tenant_id` uses **`ON DELETE RESTRICT`**.
- `TenantController::destroy()` checks for existing `pending_platform_checkouts` (or `platform_invoices`) referencing `$tenant->id`; if present, refuses hard deletion with **`409 TENANT_HAS_BILLING_RECORDS`** and recommends deactivation (`is_active = false`, `subscription_status = 'cancelled'`).
- *Note on legacy `platform_invoices.tenant_id`:* Currently `cascadeOnDelete()` (`2026_11_24_220001_create_platform_invoices_table.php:16`). The `TenantController::destroy()` `409` guard protects it operationally; migrating `platform_invoices.tenant_id` to `RESTRICT` or introducing `SoftDeletes` is tracked as a financial-audit follow-up.

**Indexes & Active-Checkout Concurrency Guards (PostgreSQL — `ADR34-R2-005`):**
```sql
CREATE UNIQUE INDEX pending_checkouts_reference_unique
    ON pending_platform_checkouts (checkout_reference);

CREATE UNIQUE INDEX pending_checkouts_gateway_checkout_unique
    ON pending_platform_checkouts (gateway, gateway_checkout_id)
    WHERE gateway_checkout_id IS NOT NULL;

CREATE UNIQUE INDEX pending_checkouts_paymob_order_unique
    ON pending_platform_checkouts (paymob_order_id)
    WHERE paymob_order_id IS NOT NULL;

-- Note: PG forbids non-IMMUTABLE now() in partial index predicates.
-- CheckoutService sweeps expired rows to status='expired' under lock before insert,
-- and billing:prune-checkouts runs daily.
CREATE UNIQUE INDEX pending_checkouts_active_tenant_purpose_unique
    ON pending_platform_checkouts (tenant_id, purpose)
    WHERE tenant_id IS NOT NULL
      AND status IN ('initiated', 'awaiting_payment', 'awaiting_async_payment');

CREATE UNIQUE INDEX pending_checkouts_active_onboarding_email_unique
    ON pending_platform_checkouts (owner_email_lower)
    WHERE purpose = 'onboarding'
      AND owner_email_lower IS NOT NULL
      AND status IN ('initiated', 'awaiting_payment', 'awaiting_async_payment');

CREATE UNIQUE INDEX pending_checkouts_active_onboarding_slug_unique
    ON pending_platform_checkouts (store_slug_lower)
    WHERE purpose = 'onboarding'
      AND store_slug_lower IS NOT NULL
      AND status IN ('initiated', 'awaiting_payment', 'awaiting_async_payment');

CREATE INDEX pending_checkouts_tenant_status_idx
    ON pending_platform_checkouts (tenant_id, status);

CREATE INDEX pending_checkouts_status_expires_idx
    ON pending_platform_checkouts (status, expires_at);
```

---

## 2. Table: `processed_webhook_events`

Immutable replay guard and audit ledger claimed **inside `DB::transaction()` before** any financial write or tenant mutation.

| Column | PG Type | Nullable | Default | Purpose / Constraint |
|---|---|---|---|---|
| `id` | `BIGSERIAL PK` | NO | — | Surrogate key |
| `gateway` | `VARCHAR(32)` | NO | — | `CHECK (gateway IN ('stripe', 'paymob'))` |
| `provider_event_id` | `VARCHAR(191)` | NO | — | Stripe `evt_...`; Paymob `txn:{obj.id}:{state}` (parent refund flag uses `txn:{obj.id}:parent_refunded:{created_at}`) |
| `event_type` | `VARCHAR(100)` | NO | — | Raw event type |
| `provider_object_id` | `VARCHAR(191)` | YES | `NULL` | Stripe `cs_...`/`in_...`/`re_...`/`ch_...`/`dp_...`/`sub_...`; Paymob `obj.id` |
| `business_key` | `VARCHAR(255)` | YES | `NULL` | Canonical dedup key (`NULL` for non-billable/non-terminal/secondary audit rows) |
| `signature_verified` | `BOOLEAN` | NO | `false` | Always `true` past the `401` gate |
| `status` | `VARCHAR(32)` | NO | `'received'` | `CHECK (status IN ('received','processing','processed','duplicate','ignored','rejected','failed','needs_reconciliation'))` |
| `reason_code` | `VARCHAR(64)` | YES | `NULL` | e.g., `AMOUNT_MISMATCH`, `CURRENCY_MISMATCH`, `OUT_OF_ORDER_FAILURE`, `OWNER_EMAIL_CONFLICT`, `SLUG_CONFLICT`, `RESERVED_SUBDOMAIN`, `CHECKOUT_EXPIRED`, `CHECKOUT_PII_REDACTED`, `SUPERSEDED_CHECKOUT_PAID`, `MISSING_CHECKOUT`, `BKEY_ALREADY_PROCESSED`, `BKEY_CONFLICT_NONTERMINAL`, `DISPUTE_INQUIRY`, `STALE_REFUND_IGNORED_REVOCATION`, `OVER_REFUND_DETECTED`, `MAX_RETRIES_EXCEEDED` |
| `payload_sha256` | `CHAR(64)` | NO | — | SHA-256 of raw payload (never stores raw card PAN/secrets) |
| `provider_created_at` | `TIMESTAMPTZ` | YES | `NULL` | Event timestamp from gateway (used for `< 1h` `503` age cap!) |
| `period_end_at` | `TIMESTAMPTZ` | YES | `NULL` | Invoice period end when applicable |
| `attempt_count` | `INTEGER` | NO | `1` | Incremented on retries/replays (max `5` auto-retries for `failed`) |
| `last_error` | `TEXT` | YES | `NULL` | Sanitized exception/reason summary (never secrets) |
| `tenant_id` | `BIGINT` | YES | `NULL` | `FK -> tenants(id) ON DELETE SET NULL` |
| `checkout_id` | `BIGINT` | YES | `NULL` | `FK -> pending_platform_checkouts(id) ON DELETE SET NULL` |
| `platform_invoice_id` | `BIGINT` | YES | `NULL` | `FK -> platform_invoices(id) ON DELETE SET NULL` |
| `processed_at` | `TIMESTAMPTZ` | YES | `NULL` | Finalized timestamp |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | NO | — | Laravel timestamps |

**Canonical `business_key` Matrix (Rev 2.2.2):**
| Event | `business_key` | Notes |
|---|---|---|
| Stripe `checkout.session.completed` (with `session.invoice`) | `stripe:{invoice_id}:invoice_paid` | **Shared** with `invoice.paid` / `invoice.payment_succeeded` |
| Stripe `checkout.session.completed` (one-time, no `invoice`) / `async_payment_succeeded` | `stripe:{session_id}:checkout_paid` | One-time checkout only |
| Stripe `checkout.session.expired` | `stripe:{session_id}:expired` | Closes open checkout safely |
| Stripe `invoice.paid` / `invoice.payment_succeeded` | `stripe:{invoice_id}:invoice_paid` | Deduped across both Stripe events & initial checkout |
| Stripe `invoice.payment_failed` | `stripe:{invoice_id}:invoice_failed` | Also guarded by `tenants.last_paid_period_end` |
| Stripe **`refund.created` / `refund.updated` / `refund.failed`** (`succeeded`\|`failed`\|`canceled`\|`pending`\|`requires_action`) | `stripe:refund:{re_id}:{status}` | **Primary triggers** (`2024-10-28.acacia`+; incl. async `:failed`). Recompute cumulative `status === 'succeeded'` sum via **paginated `GET /v1/refunds?charge={ch_id}&limit=100` (`has_more`, `starting_after`) outside `DB::transaction()`**; `503 RETRY_LATER` on API error/truncation; cap/alert `OVER_REFUND_DETECTED` if > `invoice.amount_cents` (`ADR34-V21-001`) |
| Stripe `charge.refunded` | `stripe:charge:{ch_id}:refunded_total:{amount_refunded_cents}` | Secondary cumulative sync. *Flap caveat:* `0 → 5000 → 0 → 5000` collides on `BKEY_ALREADY_PROCESSED`, so rely on `refund.*` per `re_id` as primary triggers (`ADR34-V21-001`) |
| Stripe `charge.dispute.created` | `stripe:dispute:{dp_id}:created:{status}` | Distinguishes `warning_needs_response` vs `needs_response` |
| Stripe `charge.dispute.closed` | `stripe:dispute:{dp_id}:closed:{status}` | `won` \| `lost` \| `warning_closed` |
| Stripe `charge.dispute.funds_withdrawn` / `funds_reinstated` | `stripe:dispute:{dp_id}:funds_withdrawn` / `:funds_reinstated` | Tracks inquiry escalation & reinstatement |
| Stripe `customer.subscription.deleted` | `stripe:sub:{sub_id}:deleted` | Marks current subscription `'cancelled'` + `is_active = false` |
| Stripe `customer.subscription.updated` | `NULL` | Multiple updates allowed; deduped by `provider_event_id` |
| Paymob `TRANSACTION` succeeded | `paymob:order:{order_id}:paid` | One paid fulfillment per order |
| Paymob child refund (`has_parent_transaction=true && is_capture=false && is_auth=false && success=true && pending=false && error_occured=false`, **outside-TX** 8-field HTTPS verified) | `paymob:txn:{obj.id}:refund` | **Unique per child refund `obj.id`** — shared across parent-first inquiry & webhook (`ADR34-R2-001`, `ADR34-DR-002`, `ADR34-V21-002`) |
| Paymob child void (`has_parent_transaction=true && is_voided=true && success=true && pending=false && error_occured=false`, outside-TX HTTPS verified) | `paymob:txn:{obj.id}:void` | Distinct void transaction; confirm `is_void` vs `is_voided` in Paymob Sandbox (`ADR34-V21-002`) |
| Paymob parent void (`has_parent_transaction = false && is_voided = true`) | `paymob:order:{order_id}:voided` | Full reversal by Paymob semantics |
| Paymob parent `is_refunded = true` (`has_parent_transaction = false`) | `NULL` | Deduped by `provider_event_id`; triggers child/inquiry check — never blindly marks full refund |
| Non-billable / secondary audit rows (`pending`, `is_auth`, `failed`, `ignored`, `BKEY_*`) | `NULL` | Preserves audit visibility without blocking legitimate transitions |

**Indexes (PostgreSQL):**
```sql
CREATE UNIQUE INDEX processed_webhooks_gateway_event_unique
    ON processed_webhook_events (gateway, provider_event_id);

CREATE UNIQUE INDEX processed_webhooks_gateway_bkey_unique
    ON processed_webhook_events (gateway, business_key)
    WHERE business_key IS NOT NULL;

CREATE INDEX processed_webhooks_status_created_idx
    ON processed_webhook_events (status, created_at);

CREATE INDEX processed_webhooks_obj_idx
    ON processed_webhook_events (gateway, provider_object_id);
```

---

## 3. Table: `password_setup_tokens` (`ADR34-R2-009`, `ADR34-DR-006`, `ADR34-V21-006`)

Dedicated single-use post-payment onboarding password-setup token table (separate from 60-minute `password_reset_tokens`).

| Column | PG Type | Nullable | Default | Purpose / Constraint |
|---|---|---|---|---|
| `id` | `BIGSERIAL PK` | NO | — | Surrogate key |
| `tenant_id` | `BIGINT` | NO | — | `FK -> tenants(id) ON DELETE CASCADE` |
| `user_id` | `BIGINT` | NO | — | `FK -> users(id) ON DELETE CASCADE` |
| `email_lower` | `VARCHAR(255)` | NO | — | Normalized lowercase owner email |
| `token_hash` | `CHAR(64)` | NO | — | `UNIQUE`; SHA-256 of 256-bit CSPRNG token (raw token never stored or logged!) |
| `expires_at` | `TIMESTAMPTZ` | NO | — | Default `now() + 72 hours` (**UTC** via `Carbon::now('UTC')` / PG `TIMESTAMPTZ`) |
| `used_at` | `TIMESTAMPTZ` | YES | `NULL` | Set atomically inside `DB::transaction()` with password update |
| `created_at` | `TIMESTAMPTZ` | NO | — | Creation timestamp (UTC) |

```sql
CREATE UNIQUE INDEX password_setup_tokens_hash_unique ON password_setup_tokens (token_hash);
CREATE INDEX password_setup_tokens_email_used_idx ON password_setup_tokens (email_lower, used_at);
CREATE INDEX password_setup_tokens_user_tenant_idx ON password_setup_tokens (user_id, tenant_id);
CREATE INDEX password_setup_tokens_expires_idx ON password_setup_tokens (expires_at);
```
- **Queue, `Str::random(12)` Rule & Single-Use Hygiene (`ADR34-V21-006`, `ADR34-V22-002`):**
  - `SendOnboardingInvitationJob.php` **does NOT exist yet** on disk (`apps/backend/app/Jobs/`).
  - **NEVER check `users.password !== null`:** `TenantProvisioningService.php:47` **always** writes a random temporary password (`Str::random(12)`), unknown to the customer. The **sole authoritative completion signal** is **`EXISTS (SELECT 1 FROM password_setup_tokens WHERE user_id = ? AND tenant_id = ? AND used_at IS NOT NULL)`**. Retain `used_at IS NOT NULL` rows as audit proof.
  - Generate the 256-bit CSPRNG token **inside `handle()`** (never in queue payload). Skip minting if `used_at IS NOT NULL` already exists for `(user_id, tenant_id)`. On retry/resend, **`DELETE` prior unused tokens** (`WHERE user_id = ? AND tenant_id = ? AND used_at IS NULL` — **never** stamp `used_at` on superseded links!) in a short TX before inserting the new SHA-256 hash (UTC `72h`).
  - Consume in `POST /api/auth/setup-password` inside **`DB::transaction()`** together with `users.password` update: `UPDATE password_setup_tokens SET used_at = ? WHERE token_hash = ? AND email_lower = ? AND used_at IS NULL AND expires_at > ?` (UTC), strictly asserting **`$affected === 1`** (concurrent attempts serialize on the row lock; expired tokens fail with `422`; failed password writes roll back `used_at`).
  - Block token leakage in logs/exceptions; emit `Referrer-Policy: no-referrer` on `/setup-password` and redact `token` query param in Nginx/proxy access logs.

---

## 4. Additive Alterations to Existing Tables

### 4.1 `platform_invoices` (Preserve `tenant_id NOT NULL`)
- **Mandatory `DECIMAL(12,3)` widening (`ADR34-R2-007`):** Because `KWD`, `BHD`, and `OMR` are **already active** in `SignupController.php:21` and `CurrencyHelper.php:14-23`, widen `platform_invoices.amount` from `DECIMAL(10,2)` to **`DECIMAL(12,3)`** (and audit/widen `subscription_plans.monthly_price` / `yearly_price` to `DECIMAL(12,3)`).
- Add columns:
  - `pending_checkout_id BIGINT NULL REFERENCES pending_platform_checkouts(id) ON DELETE SET NULL`
  - `amount_cents BIGINT NULL` *(authoritative minor units; BCMath/string backfill using ISO-4217 exponent map `0`/`2`/`3` — **NEVER reuse `CurrencyHelper::resolveCode()` (`L34`)**, which defaults unknown codes to `'SAR'`!)*
  - `refunded_amount_cents BIGINT NOT NULL DEFAULT 0 CHECK (refunded_amount_cents >= 0)`
  - `refund_source VARCHAR(32) NULL CHECK (refund_source IN ('stripe_refund','paymob_refund','dispute_lost'))` *(guards `refund.failed` from reverting a lost-dispute invoice `'refunded' → 'paid'` — `ADR34-V221-002`)*
  - `has_open_dispute BOOLEAN NOT NULL DEFAULT false`
  - `open_dispute_id VARCHAR(128) NULL`
  - `stripe_payment_intent_id VARCHAR(128) NULL` *(replaces removed `charge.invoice` on `2025-03-31.basil`!)*
  - `stripe_charge_id VARCHAR(128) NULL`
  - `paymob_order_id VARCHAR(64) NULL`
  - `paymob_transaction_id VARCHAR(64) NULL` *(for Auth→Capture orders, store the **capture** child txn ID so refund `parent_transaction` matches!)*
- **Invoice Number Sequence (`ADR34-R2-007`):**
  ```sql
  CREATE SEQUENCE IF NOT EXISTS platform_invoice_number_seq START WITH 1 INCREMENT BY 1;
  ```
  Format: `INV-{YYYYMMDD}-{LPAD(nextval('platform_invoice_number_seq'), 6, '0')}`. SQLite fallback: `INV-{YYYYMMDD}-{ULID/random10}` wrapped in savepoint retry on `23505`.
- **Empty-String Normalization (`ADR34-R2-007`):** Normalize `external_reference` (`trim === ''` → `NULL`) and `gateway` (`strtolower(trim)`) in both pre-flight migration backfill and all write paths (`BillingFulfillmentService`, `PlatformInvoiceController`).
- **Indexes (`public $withinTransaction = false;`):**
  ```sql
  CREATE UNIQUE INDEX CONCURRENTLY platform_invoices_gateway_ext_ref_unique
      ON platform_invoices (gateway, external_reference)
      WHERE external_reference IS NOT NULL;

  CREATE INDEX CONCURRENTLY platform_invoices_stripe_pi_idx ON platform_invoices (stripe_payment_intent_id) WHERE stripe_payment_intent_id IS NOT NULL;
  CREATE INDEX CONCURRENTLY platform_invoices_stripe_ch_idx ON platform_invoices (stripe_charge_id) WHERE stripe_charge_id IS NOT NULL;
  CREATE INDEX CONCURRENTLY platform_invoices_paymob_order_idx ON platform_invoices (paymob_order_id) WHERE paymob_order_id IS NOT NULL;
  CREATE INDEX CONCURRENTLY platform_invoices_paymob_txn_idx ON platform_invoices (paymob_transaction_id) WHERE paymob_transaction_id IS NOT NULL;
  ```

### 4.2 `tenants`
- Add columns:
  - `last_paid_period_end TIMESTAMPTZ NULL` *(guards out-of-order `invoice.payment_failed` AND stale refunds/disputes — backfill from `MAX(period_end)` of paid `platform_invoices`; fallback to `subscription_expires_at` **excluding `trialing` tenants with zero paid invoices** — `ADR34-V21-004`! **`PlatformInvoiceController::recordManualPayment()` (`L190-196`) MUST also advance this monotonically to `$newExpiresAt`!**)*
  - `billing_period VARCHAR(16) NULL CHECK (billing_period IN ('monthly','yearly'))`
  - `suspended_reason VARCHAR(64) NULL` *(e.g., `dispute:{dp_id}`, `dispute_lost:{dp_id}`, `full_refund:{invoice_id}`, `stripe_subscription_deleted`, `grace_expired`, **`admin_manual`** — `apps/backend/app/Http/Controllers/TenantController.php::update()` (`L191-257`) runs inside `DB::transaction()` + `Tenant::lockForUpdate()->findOrFail($id)` and evaluates **effective post-update values** (`$validated[...] ?? $tenant->...`) after acquiring the lock: sets `'admin_manual'` (with `is_active=false`, `grace_period_expires_at=null`) on effective `is_active=false`, `'suspended'`, **or `'cancelled'`**, and clears both to `null` on explicit manual reactivation (`is_active=true`, `'active'`); `recordManualPayment()` also clears to `null` — `ADR34-V21-004`, `ADR34-V22-003`, `ADR34-V221-003`!)*
  - `last_fulfilled_checkout_at TIMESTAMPTZ NULL` *(prevents late superseded checkout from downgrading active plan — `ADR34-R2-005`)*
  - `last_stripe_sub_event_at TIMESTAMPTZ NULL` *(guards out-of-order `customer.subscription.updated`/`deleted`)*
- Partial unique indexes (`public $withinTransaction = false;`):
  ```sql
  CREATE UNIQUE INDEX CONCURRENTLY tenants_stripe_sub_unique
      ON tenants (stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL;

  CREATE UNIQUE INDEX CONCURRENTLY tenants_paymob_order_unique
      ON tenants (paymob_order_id) WHERE paymob_order_id IS NOT NULL;
  ```

### 4.3 `users` (`ADR34-R2-009`)
- Add functional unique index (`public $withinTransaction = false;`):
  ```sql
  CREATE UNIQUE INDEX CONCURRENTLY users_email_lower_unique
      ON users (LOWER(email));
  ```
  *(SQLite 3.8.0+ supports expression indexes without `CONCURRENTLY`.)*

---

## 5. PostgreSQL `23505` / `25P02`, `indisvalid`, and SQLite Compatibility (`ADR34-R2-006`)

1. **Conflict-Status Inspection (Never Unconditional `200 duplicate`!):**
   - Claim inside `DB::transaction()` via targetless `INSERT ... VALUES (..., 'processing', 1) ON CONFLICT DO NOTHING RETURNING id`.
   - If `RETURNING id` is `NULL`, immediately `SELECT id, status, provider_event_id, business_key, attempt_count, reason_code FROM processed_webhook_events WHERE (gateway = ? AND provider_event_id = ?) OR (business_key IS NOT NULL AND gateway = ? AND business_key = ?) FOR UPDATE` and branch per `WEBHOOK-FLOW.md` §4.
2. **Never Commit `status = 'processing'` Outside Fulfillment TX:** Keeps crashes/SIGKILL from leaving stuck rows.
3. **Nested `SAVEPOINT`:** Wrap `TenantProvisioningService::provision()` and SQLite `invoice_number` fallback in nested `DB::transaction()` so `23505` never poisons the outer TX (`25P02`). Catch typed domain exceptions first (`OwnerEmailCollisionException`, `SlugCollisionException`, `ReservedSubdomainException`), inspecting PG constraint name only for concurrent races.
4. **Failed `CREATE UNIQUE INDEX CONCURRENTLY` Recovery:**
   ```sql
   SELECT indexrelid::regclass AS index_name, indisvalid
   FROM pg_index
   JOIN pg_class ON pg_class.oid = pg_index.indexrelid
   WHERE pg_class.relname = '<index_name>' AND NOT indisvalid;
   -- If invalid row exists:
   DROP INDEX CONCURRENTLY IF EXISTS <index_name>;
   ```
5. **SQLite Version Requirement:** `ON CONFLICT DO NOTHING RETURNING id` requires **SQLite `>= 3.35.0`**. Verify CI SQLite via `php -r "echo SQLite3::version()['versionString'];"` or use driver-specific `insertOrIgnore()` + `SELECT` fallback on SQLite `< 3.35.0`. Only **PostgreSQL 18** multi-process tests prove concurrency safety (`FOR UPDATE` is a no-op on SQLite).

---

## 6. Pre-Flight Read-Only SQL Checks (Before Future Migration — `ADR34-R2-015`)

```sql
-- 1. Duplicate (gateway, external_reference) incl. empty strings
SELECT LOWER(gateway), NULLIF(TRIM(external_reference), '') AS ext_ref, COUNT(*)
FROM platform_invoices
WHERE NULLIF(TRIM(external_reference), '') IS NOT NULL
GROUP BY LOWER(gateway), NULLIF(TRIM(external_reference), '')
HAVING COUNT(*) > 1;

-- 2. Count empty/whitespace external_reference rows to normalize to NULL
SELECT COUNT(*) AS empty_ext_refs FROM platform_invoices
WHERE external_reference IS NOT NULL AND TRIM(external_reference) = '';

-- 3. Duplicate non-null gateway IDs on tenants
SELECT stripe_subscription_id, COUNT(*) FROM tenants
WHERE stripe_subscription_id IS NOT NULL GROUP BY stripe_subscription_id HAVING COUNT(*) > 1;

SELECT paymob_order_id, COUNT(*) FROM tenants
WHERE paymob_order_id IS NOT NULL GROUP BY paymob_order_id HAVING COUNT(*) > 1;

-- 4. Case-insensitive duplicate user emails
SELECT LOWER(email), COUNT(*) FROM users
GROUP BY LOWER(email) HAVING COUNT(*) > 1;

-- 5. Existing tenants colliding with expanded RESERVED_SUBDOMAINS
SELECT id, slug, subdomain, is_active FROM tenants
WHERE LOWER(slug) IN ('app','admin','api','www','localhost','landing','cashier','webhooks','webhook','billing','super-admin','superadmin','mail','smtp','status','support','docs','cdn','assets','auth','login','signup','register','pos','static','media','ns1','ns2')
   OR LOWER(subdomain) IN ('app','admin','api','www','localhost','landing','cashier','webhooks','webhook','billing','super-admin','superadmin','mail','smtp','status','support','docs','cdn','assets','auth','login','signup','register','pos','static','media','ns1','ns2');

-- 6. Invoices using 3-decimal currencies or invalid plan_id
SELECT id, currency, amount, status, plan_id FROM platform_invoices
WHERE UPPER(currency) IN ('KWD','BHD','OMR','JOD') OR (status = 'paid' AND plan_id IS NULL);
```
