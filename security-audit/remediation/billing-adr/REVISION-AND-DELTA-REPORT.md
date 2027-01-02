# ADR-0034 Revision & Independent Delta Review Report — Phase 8.6.2 (`MO7I-SEC-007`)

> **Project:** MUQTAREN Cashier (`MO7I-Cashier`)
> **Target ADR:** [`docs/adr/0034-billing-webhook-security.md`](../../../docs/adr/0034-billing-webhook-security.md) (**Rev 2.1**)
> **Finding:** `MO7I-SEC-007` (Critical — CVSS 4.0: 9.1, **Partially Fixed / Open**)
> **Delta Review Final Decision (on Rev 2):** **`READY WITH CONDITIONS`**
> **Governance Status:** `Status: Proposed` · `Owner Approval: Pending` · `Implementation Authorization: Not Granted`

---

## 1. Executive Summary

During **Phase 8.6.2**, **ADR-0034** (*Option A: `pending_platform_checkouts` + `processed_webhook_events` + partial unique indexes on `platform_invoices`*) was revised from **Rev 1** to **Rev 2** to address all **15 findings** (`ADR34-R2-001`..`015`) raised by the Phase 8.6.1 Fresh Independent Adversarial Review ([`FINAL-APPROVAL-REVIEW.md`](./FINAL-APPROVAL-REVIEW.md)).

A fresh, independent adversarial subagent (`bd04ac83739e42f1701e0636a5ae47f5`) then audited **Rev 2** against real source code, migrations, `git show 556fe76`, and live official Paymob/Stripe documentation ([`DELTA-REVIEW.md`](./DELTA-REVIEW.md), `2027-01-01T11:25:21Z`). It issued **`READY WITH CONDITIONS`** with:
- **`11 RESOLVED`** (`003`, `005`–`014`)
- **`3 PARTIALLY RESOLVED`** (`001`, `002`, `004`)
- **`0 UNRESOLVED`**
- **`1 ENVIRONMENTAL`** (`015` — staging/prod runtime validation)

The Delta Review also surfaced **7 surgical findings** (`ADR34-DR-001`..`007`: 1 High, 3 Medium, 3 Low), none requiring architectural rework. All 7 were subsequently folded into **Rev 2.1** across ADR-0034 and its supporting documents. **Honesty note:** the Rev 2.1 surgical edits were applied by the author session *after* `DELTA-REVIEW.md` and have **not** yet undergone a second independent subagent spot-check.

Zero executable code, migrations, tests, or protected files were modified; `BillingWebhookController.php` remains byte-for-byte untouched vs `6198e4c`.

---

## 2. Review Scope

### Documents Revised & Reviewed
- [`docs/adr/0034-billing-webhook-security.md`](../../../docs/adr/0034-billing-webhook-security.md) (Rev 2 → Rev 2.1)
- [`security-audit/remediation/billing-adr/DATA-MODEL-PROPOSAL.md`](./DATA-MODEL-PROPOSAL.md)
- [`security-audit/remediation/billing-adr/WEBHOOK-FLOW.md`](./WEBHOOK-FLOW.md)
- [`security-audit/remediation/billing-adr/PAYMOB-STRIPE-COMPATIBILITY.md`](./PAYMOB-STRIPE-COMPATIBILITY.md)
- [`security-audit/remediation/billing-adr/FAILURE-RECOVERY.md`](./FAILURE-RECOVERY.md)
- [`security-audit/remediation/billing-adr/TEST-STRATEGY.md`](./TEST-STRATEGY.md)
- [`security-audit/remediation/billing-adr/IMPLEMENTATION-PLAN.md`](./IMPLEMENTATION-PLAN.md)
- [`security-audit/remediation/billing-adr/ARCHITECTURE-ANALYSIS.md`](./ARCHITECTURE-ANALYSIS.md)
- [`security-audit/remediation/billing-adr/REVISION-LOG.md`](./REVISION-LOG.md)
- [`security-audit/remediation/billing-adr/DELTA-REVIEW.md`](./DELTA-REVIEW.md) *(created by independent reviewer)*

### Repository & Git References Verified
- `main` (`HEAD`): `90753df47a4f7a25236c302076c2172f57a343ca` (`StoreSettingsController::changePlan()` still unguarded)
- `origin/main`: `6198e4c470839b34ee7d4d94d0bd133d8a5b14ad`
- `integration/phase-8-critical-remediation`: `556fe76c5cdd64909fe54403866742c601b32ce9` (`changePlan()` hardened via `2b138ab`)
- Protected file `apps/backend/app/Http/Controllers/Api/BillingWebhookController.php`: **untouched** (`git diff 6198e4c..HEAD` empty).
- Tracked repository working tree: **0 tracked modifications** (`git diff --stat` empty).

### Strict Out-of-Scope Boundaries Enforced
- No Controller, Service, Model, Middleware, Migration, Test, Config, `composer.json`/`composer.lock`, or `AGENTS.md` file was edited.
- No Git commit, push, merge, or branch switch occurred.
- `security-audit/` remains intentionally untracked.
- `MO7I-SEC-007` remains open (`Partially Fixed`).

---

## 3. Findings Inventory

### Phase 8.6.1 Adversarial Review Findings (15)
| Severity | Count | IDs |
|---|---:|---|
| High | 7 | `ADR34-R2-001`, `002`, `003`, `004`, `005`, `006`, `009` |
| Medium | 5 | `ADR34-R2-007`, `008`, `011`, `012`, `013` |
| Medium (Environmental) | 1 | `ADR34-R2-015` |
| Low | 2 | `ADR34-R2-010`, `014` |

### Phase 8.6.2 Independent Delta Review New Findings (7)
| Severity | Count | IDs |
|---|---:|---|
| High | 1 | `ADR34-DR-002` (Paymob unsigned `is_refund` + missing `success/pending/error_occured` + inquiry dedup) |
| Medium | 3 | `ADR34-DR-001` (`billing:prune-checkouts` PG `23514`), `ADR34-DR-003` (Stripe `GREATEST` unwind / cumulative source), `ADR34-DR-004` (`NULL` `period_end` stale guard + manual suspend `suspended_reason`) |
| Low | 3 | `ADR34-DR-005` (lock/sweep/conflict polish), `ADR34-DR-006` (CSPRNG-in-job token hygiene), `ADR34-DR-007` (doc/URL/`amount_cents IS NULL` polish) |

---

## 4. High Findings Corrections

1. **`ADR34-R2-001` (Paymob Refunds & Inquiry):** Separated parent `is_refunded=true` notification (`business_key = NULL`) from child refund callbacks (`paymob:txn:{obj.id}:refund`); documented `intention_order_id`, `api_key` → cached `auth_token`, allowlisted regional `PAYMOB_BASE_URL`, `GET /api/acceptance/transactions/{id}`, and latest-transaction caveat. *(Rev 2.1 closed `ADR34-DR-002`: require `is_capture === false && is_auth === false && success === true && pending === false && error_occured === false` + HTTPS verify + shared dedup across parent-first inquiry and webhook.)*
2. **`ADR34-R2-002` (Stripe `2025-03-31.basil`, Refunds, Disputes, Subscriptions):** Replaced removed `charge.invoice` with local `stripe_payment_intent_id`/`stripe_charge_id` + paginated `GET /v1/invoice_payments`; separated `warning_needs_response` inquiries from formal disputes; added `charge.dispute.closed` (`won`/`warning_closed`/`lost`), `funds_reinstated`, `refund.created`/`updated`, stale-refund guard, `customer.subscription.deleted`/`updated`, and `checkout.session.expired`. *(Rev 2.1 closed `ADR34-DR-003` & `004`.)*
3. **`ADR34-R2-003` (Out-of-Order `invoice.paid`):** Passes `subscription_data.metadata.checkout_reference` as untrusted lookup hint verified against `pending_platform_checkouts` and authenticated `GET /v1/subscriptions/{sub_id}` (`status IN ('active','trialing')`); records `BKEY_CONFLICT_NONTERMINAL` on non-terminal collisions.
4. **`ADR34-R2-004` (PG `23514` Tenant Delete):** Changed `pending_platform_checkouts.tenant_id` FK to `ON DELETE RESTRICT` with `TenantController::destroy()` returning `409 TENANT_HAS_BILLING_RECORDS`. *(Rev 2.1 closed `ADR34-DR-001` regression from `billing:prune-checkouts` via `pii_redacted_at`.)*
5. **`ADR34-R2-005` (Concurrent Active Checkouts & Auth):** Reuse identical active checkout; supersede/cancel (`superseded_by_checkout_id`) + expire old Stripe session on switch; partial unique active indexes without `now()`; `30m`/`24h` TTL; `last_fulfilled_checkout_at` blocks late downgrade; `auth:sanctum` + `store_manager` + `TENANT_REQUIRED`/`TENANT_MISMATCH`. *(Rev 2.1 moved Stripe expire HTTP call post-commit via `DB::afterCommit` & swept both onboarding columns — `ADR34-DR-005`.)*
6. **`ADR34-R2-006` (`ON CONFLICT` Status Inspection & `indisvalid`):** Inspect conflicting row via `SELECT ... FOR UPDATE` when `RETURNING id IS NULL`; resume `failed` (`< 5` attempts); `503` on `processing`; preserve `BKEY_CONFLICT_NONTERMINAL`; never commit `processing` outside TX; added `pg_index.indisvalid` recovery SQL and SQLite `>= 3.35.0` check. *(Rev 2.1 added `ORDER BY (provider_event_id = ?) DESC LIMIT 1` & `ON CONFLICT DO NOTHING` on `MISSING_CHECKOUT` — `ADR34-DR-005`.)*
7. **`ADR34-R2-009` (Webhook Bypass, `'cashier'`, `LOWER(email)`, Password Setup):** Bypassed `IdentifyTenant` blocking on both webhook routes; centralized expanded `TenantSubdomain::RESERVED_SUBDOMAINS` (incl. `'cashier'`) + DNS-label regex; added PG `users_email_lower_unique`; specified dedicated 72h single-use `password_setup_tokens` + `SendOnboardingInvitationJob` + `/setup-password`; removed plaintext `reset_url`/`setup_url` logging. *(Rev 2.1 generates raw CSPRNG token inside `handle()` + atomic single-use `UPDATE` — `ADR34-DR-006`.)*

---

## 5. Medium Findings Corrections

1. **`ADR34-R2-007` (Currencies, Invoice Sequence, Empty Ref, `amount_cents`):** Mandatory `DECIMAL(12,3)` widening on `platform_invoices.amount` and `subscription_plans.*_price` (since `KWD`/`BHD`/`OMR` are active in `SignupController.php:21` & `CurrencyHelper.php:14-23`); PG sequence `platform_invoice_number_seq` (+ SQLite savepoint fallback); `''` → `NULL` `external_reference` & lowercase `gateway`; write-time `amount_cents` sync. *(Rev 2.1 added `changePlan()` `amount_cents IS NULL` handling — `ADR34-DR-007`.)*
2. **`ADR34-R2-008` (Lock Order & TOCTOU):** Universal lock order `processed_webhook_events → pending_platform_checkouts → tenants → platform_invoices`; unlocked `invoice.tenant_id` pre-read on refund/dispute; per-tenant TX + `lockForUpdate()` + re-check in `CheckTenantSubscriptions`; TX + lock + gateway-invoice immutability in `PlatformInvoiceController::update()`.
3. **`ADR34-R2-011` (Recovery & Ops):** Capped `503` missing checkout strictly to event age `< 1h` (`>= 1h` → `200 needs_reconciliation MISSING_CHECKOUT`); complete `billing:replay-event` CLI contract; `routes/console.php` schedule for `billing:reconcile-checkouts` & `billing:prune-checkouts`; `billing:stripe-recover-events` (30d window); `super_admin:owner,billing` reconciliation APIs.
4. **`ADR34-R2-012` (Entitlement Revocation & Enum):** Harmonized British **`'cancelled'`** everywhere (zero `'canceled'` in active Rev 2/2.1 specs); mandated `is_active = false` + `grace_period_expires_at = null` on revocation; bounded 3d grace on formal disputes; defense-in-depth `IdentifyTenant` deny (`403 TENANT_INACTIVE`); `tenants.suspended_reason`.
5. **`ADR34-R2-013` (Base-Branch Gate & `changePlan()`):** Promoted `integration/phase-8-critical-remediation @ 556fe76` mandatory gate into ADR-0034 header, §3, §11, §13, §16, and `IMPLEMENTATION-PLAN.md`; tightened `changePlan()` to check integer `amount_cents - refunded_amount_cents >= expected_cents` and reject `has_open_dispute`/`refunded`/`void`.
6. **`ADR34-R2-015` (Environmental — Open):** Honestly left unvalidated runtime dependencies separated in `Architecturally Validated` vs `Needs Environment Validation` table with 6 read-only pre-flight SQL checks.

---

## 6. Low Findings Corrections

- **`ADR34-R2-010`:** Typed exceptions (`OwnerEmailCollisionException`, `SlugCollisionException`, `ReservedSubdomainException`, `MalformedWebhookPayloadException`), PG `23505` constraint-name fallback inside `SAVEPOINT`, explicit `400`/`401`/`413`/`503`/`500` table, explicit `trustProxies` allowlist, `256KB` webhook cap.
- **`ADR34-R2-014`:** Unified Paymob success predicate across all docs; expanded `AuditLogService::REDACTED_KEYS`; aligned test counts (`28` security + `10` PG18 concurrency); added `billing:prune-checkouts` PII retention TTL; replaced Paymob root links with verified paths/titles & added deep Stripe URLs.
- **Rev 2.1 Low Polish (`ADR34-DR-005`, `006`, `007`):** Non-blocking Stripe session expire via `DB::afterCommit`; dual-column onboarding expiry sweep; conflict `SELECT` `ORDER BY (provider_event_id = ?) DESC LIMIT 1`; `ON CONFLICT DO NOTHING` on post-rollback `MISSING_CHECKOUT`; CSPRNG setup token generated inside queued job + atomic single-use `UPDATE`; fixed Stripe changelog URL typo (`adds-` → `add-`); clarified `invoice.paid` boolean field vs webhook event & `amount_paid` off-Stripe note; created this report (`REVISION-AND-DELTA-REPORT.md`).

---

## 7. Paymob Design Changes

- Query-only `?hmac=<128-hex>` (HMAC-SHA-512 over exact 20 lexicographical scalar fields; no raw-body fallback; reject `?hmac[]=...`).
- Authoritative correlation strictly via HMAC-covered `obj.order.id` (`intention_order_id` saved before redirect); ignore `obj.order.data` & unsigned `merchant_order_id`.
- Fail-closed `PAYMOB_ALLOWED_INTEGRATION_IDS` and allowlisted regional `PAYMOB_BASE_URL` (`accept`/`ksa`/`uae`/`oman`).
- Unified success predicate identical across `ADR-0034`, `WEBHOOK-FLOW.md`, `PAYMOB-STRIPE-COMPATIBILITY.md`, and `TEST-STRATEGY.md`.
- **Child Refund/Void Hardening (`ADR34-DR-002`):** Because `is_refund` and `parent_transaction` are **not** HMAC-signed, require `has_parent_transaction === true && is_capture === false && is_auth === false && success === true && pending === false && error_occured === false` **plus** HTTPS verification via `GET /api/acceptance/transactions/{obj.id}` (`auth_token` from `POST /api/auth/tokens` using `api_key`). Child void also checks `success && !pending && !error_occured` + HTTPS verify.
- Key child refunds on `paymob:txn:{obj.id}:refund` (**shared** between parent-first inquiry and webhook callbacks); parent `is_refunded=true` keeps `business_key = NULL`.
- Inquiry caveat documented: `POST /api/ecommerce/orders/transaction_inquiry` returns **only the latest transaction**.

---

## 8. Stripe Design Changes

- Raw-body `Stripe-Signature` (`t` within `300s`, multi-`v1` rotation, HMAC-SHA-256, `hash_equals`; never `0` tolerance).
- Full `2025-03-31.basil` compliance: removed `charge.invoice`/`payment_intent.invoice` and removed `invoice.paid` **boolean field** (clarified distinct from `invoice.paid` webhook event); `invoice.amount_paid` off-Stripe payment caveat noted.
- Local `stripe_payment_intent_id`/`stripe_charge_id` lookup + paginated `GET /v1/invoice_payments` fallback; subscription ID extracted from `invoice.parent.subscription_details.subscription`.
- Out-of-order initial `invoice.paid` correlated via `subscription_data.metadata.checkout_reference` hint verified vs DB + `GET /v1/subscriptions/{id}` (`status IN ('active','trialing')`).
- Fixed changelog URL: `https://docs.stripe.com/changelog/basil/2025-03-31/add-support-for-multiple-partial-payments-on-invoices`.
- Handles `checkout.session.expired`, `customer.subscription.deleted`, and `customer.subscription.updated` (non-entitlement sync only).

---

## 9. PostgreSQL Data Integrity

- **Tables:** `pending_platform_checkouts`, `processed_webhook_events`, `password_setup_tokens` (additive; `platform_invoices.tenant_id` remains `NOT NULL`).
- **`ON DELETE RESTRICT` + `pii_redacted_at` (`ADR34-R2-004`, `ADR34-DR-001`):** `pending_platform_checkouts.tenant_id` uses `ON DELETE RESTRICT` (zero `23514` on tenant delete), and the `CHECK` constraint explicitly permits `NULL` `onboarding_payload`, `owner_email_lower`, and `store_slug_lower` when `pii_redacted_at IS NOT NULL AND status IN ('expired','cancelled','failed','fulfilled')`.
- **Active-Checkout Partial Unique Indexes:** No non-`IMMUTABLE` `now()` in predicates; dual-column expiry sweep before insert + daily cron.
- **Invoice Numbers & Empty Refs:** `platform_invoice_number_seq` sequence eliminates `23505`/`25P02` races; `''` → `NULL` normalization prevents manual-payment collisions.
- **Functional Email Uniqueness:** `CREATE UNIQUE INDEX CONCURRENTLY users_email_lower_unique ON users (LOWER(email));`.
- **Universal Lock Order:** `events → checkouts → tenants → invoices`, with unlocked pre-read on refund/dispute and zero outbound HTTP under `tenants FOR UPDATE`.
- **`CONCURRENTLY` Recovery:** `pg_index.indisvalid = false` check + `DROP INDEX CONCURRENTLY IF EXISTS`.
- **SQLite Compatibility:** `ON CONFLICT DO NOTHING RETURNING id` requires SQLite `>= 3.35.0` (with fallback noted); multi-process concurrency proof remains PG 18 only.

---

## 10. Refund and Dispute Lifecycle

- **Stripe Refunds (`ADR34-DR-003`):** Distinct `stripe:refund:{re_id}:{status}` (`succeeded`|`failed`|`canceled`|`pending`|`requires_action`). Only `status === 'succeeded'` refunds count toward `refunded_amount_cents`; recompute authoritative cumulative succeeded total via `GET /v1/refunds?charge={ch_id}` (or verified charge sum) — **never** pass a single `$refund->amount`. Allows safe unwind of `pending` → `failed`/`canceled`.
- **Paymob Refunds (`ADR34-DR-002`):** HTTPS-verified successful child refund keyed `paymob:txn:{obj.id}:refund`, shared across inquiry & webhook.
- **Full vs Partial Refund:** Full (`refunded_amount_cents >= amount_cents`) on current invoice → `status = 'refunded'`, `subscription_status = 'suspended'`, `is_active = false`, `grace_period_expires_at = null`, `suspended_reason = 'full_refund:{invoice_id}'`. Partial → keep `paid`, update `refunded_amount_cents`, block `changePlan()` higher-tier activation, alert ops.
- **Disputes (`ADR34-R2-002`, `ADR34-DR-004`):** `warning_needs_response` → audit only (no suspension). Formal dispute → `has_open_dispute = true`, bounded 3d grace (`suspended_reason = 'dispute:{dp_id}'`). `closed: won`/`warning_closed`/`funds_reinstated` restore **only** if `suspended_reason === 'dispute:{dp_id}'` and unexpired. `TenantController::update()` sets `suspended_reason = 'admin_manual'` on manual suspend/deactivate so a won dispute cannot auto-reactivate an admin-banned tenant. `CheckTenantSubscriptions` sets `suspended_reason = 'grace_expired'` when grace lapses. `closed: lost` → full suspension (`is_active = false`).
- **Stale Refund Guard (`ADR34-DR-004`):** Backfill `tenants.last_paid_period_end` from `MAX(period_end)` of paid invoices (fallback `subscription_expires_at`). When either `invoice.period_end` or `tenant.last_paid_period_end` is `NULL`, treat as current iff no newer non-refunded `status = 'paid'` invoice exists.

---

## 11. Pending Checkout Lifecycle

- **Authenticated Upgrade/Renewal:** `POST /api/billing/checkout` (`auth:sanctum`, `store_manager`, `throttle:10,1`); ignores client `tenant_id`; enforces `TENANT_REQUIRED` / `TENANT_MISMATCH`.
- **Public Onboarding:** `POST /api/public/onboarding/checkout`; validates DNS-label slug regex, rejects `RESERVED_SUBDOMAINS` (incl. `'cashier'`), normalizes `owner_email_lower` & `store_slug_lower`, checks collisions, stores minimal PII (no plaintext passwords).
- **Idempotency & Supersede:** Reuse identical active checkout (`200`). On switch, mark old checkout `'cancelled'` with `superseded_by_checkout_id` locally, commit, and expire old Stripe session via `DB::afterCommit` / job (`ADR34-DR-005`). Late payment on superseded checkout → `needs_reconciliation` (`SUPERSEDED_CHECKOUT_PAID`).
- **TTL & PII Scrub:** `30m` onboarding / `24h` upgrade/renewal; `billing:prune-checkouts` sweeps expired rows and sets `pii_redacted_at = now()` when nulling PII 30d post-terminal / 90d post-fulfilled (`ADR34-DR-001`).

---

## 12. Recovery Architecture

- **21-scenario matrix** in [`FAILURE-RECOVERY.md`](./FAILURE-RECOVERY.md).
- **In-TX `processing`:** Never committed outside fulfillment TX; transient crashes optionally record `status = 'failed'` (max `5` auto-retries).
- **Bounded `503` Missing Checkout:** `< 1h` returns `503 RETRY_LATER` (+ Redis-deduped inquiry job); `>= 1h` inserts `needs_reconciliation` (`MISSING_CHECKOUT`) with `ON CONFLICT DO NOTHING` (`200 OK`) to stop Stripe endpoint disablement.
- **Scheduled (`routes/console.php`):** `billing:reconcile-checkouts` (`everyFifteenMinutes()->withoutOverlapping()`) and `billing:prune-checkouts` (`daily()`).
- **Operator CLI:** `billing:replay-event {event_id}` (requires `--actor` & `--reason`; supports `--allow-expired`, `--override-amount`, `--dry-run`; strictly refuses `processed`); `billing:stripe-recover-events` (30-day List Events API window).
- **Super-Admin API (`super_admin:owner,billing`):** `GET /api/super-admin/billing/webhook-events`, `GET /api/super-admin/billing/checkouts`, `POST /api/super-admin/billing/webhook-events/{id}/replay`.

---

## 13. Backward Compatibility

- Preserves `platform_invoices.tenant_id NOT NULL` for `AnalyticsController`, `PlatformInvoiceController`, manual payments, and Super-Admin UI.
- Preserves existing `tenants.paymob_order_id`, `tenants.stripe_subscription_id`, and all 5 plan gates (`QuotaGuardService`, `NovaPlanGate`, `SaqrVoicePlanGate`, `WhatsAppPlanGate`, `ImageSearchPlanGate`).
- Preserves British `'cancelled'` enum convention matching `2026_09_24_000001_add_billing_and_provisioning_to_tenants_table.php:37`.
- Legacy `platform_invoices` with `amount_cents IS NULL` handled in `changePlan()` via `CurrencyAmount` computation from `amount` + `currency` or fail-closed `402`.

---

## 14. Migration Proposal

6 additive migrations (NOT yet created or executed; branch strictly from `556fe76`):
1. `create_pending_platform_checkouts_table` (`ON DELETE RESTRICT`, British `'cancelled'`, `pii_redacted_at` + updated `CHECK`, partial active unique indexes).
2. `create_processed_webhook_events_table` (`UNIQUE (gateway, provider_event_id)`, partial `UNIQUE (gateway, business_key)`).
3. `create_password_setup_tokens_table` (72h TTL, SHA-256 `token_hash`).
4. `harden_platform_invoices_billing_constraints` (`$withinTransaction = false;`, mandatory `DECIMAL(12,3)` widening on `platform_invoices.amount` & `subscription_plans.*_price`, `platform_invoice_number_seq`, `''` → `NULL` normalization, BCMath backfill, `CONCURRENTLY` indexes).
5. `add_billing_guards_to_tenants_table` (`$withinTransaction = false;`, `last_paid_period_end` + backfill from `MAX(period_end)` / fallback `subscription_expires_at`, `billing_period`, `suspended_reason`, `last_fulfilled_checkout_at`, `last_stripe_sub_event_at`, partial unique indexes).
6. `add_users_email_lower_unique_index` (`$withinTransaction = false;`, `users_email_lower_unique`).

All 6 pre-flight read-only SQL checks are documented in [`DATA-MODEL-PROPOSAL.md` §6](./DATA-MODEL-PROPOSAL.md).

---

## 15. Delta Review Matrix

### 15.1 All 15 Phase 8.6.1 Findings (Verbatim Status from `DELTA-REVIEW.md` on Rev 2)

| Review ID | Original Severity | Delta Review Status (Rev 2) | Rev 2.1 Disposition |
|---|---|---|---|
| `ADR34-R2-001` | High | `PARTIALLY RESOLVED` | Hardened via `ADR34-DR-002` (unsigned `is_refund`, `success/!pending/!error_occured`, HTTPS verify, shared inquiry dedup) |
| `ADR34-R2-002` | High | `PARTIALLY RESOLVED` | Hardened via `ADR34-DR-003` (cumulative succeeded refund recompute) & `ADR34-DR-004` (`NULL` `period_end`, `admin_manual`) |
| `ADR34-R2-003` | High | `RESOLVED` | Preserved in Rev 2.1 |
| `ADR34-R2-004` | High | `PARTIALLY RESOLVED` | Regression fixed via `ADR34-DR-001` (`pii_redacted_at` + `CHECK`) |
| `ADR34-R2-005` | High | `RESOLVED` | Further polished via `ADR34-DR-005` (non-blocking Stripe expire, dual-column sweep) |
| `ADR34-R2-006` | High | `RESOLVED` | Further polished via `ADR34-DR-005` (`ORDER BY` conflict, `ON CONFLICT DO NOTHING`) |
| `ADR34-R2-007` | Medium | `RESOLVED` | Further polished via `ADR34-DR-007` (`changePlan()` `amount_cents IS NULL`) |
| `ADR34-R2-008` | Medium | `RESOLVED` | Preserved in Rev 2.1 |
| `ADR34-R2-009` | High | `RESOLVED` | Further polished via `ADR34-DR-006` (CSPRNG inside job + atomic `UPDATE`) |
| `ADR34-R2-010` | Low | `RESOLVED` | Preserved in Rev 2.1 |
| `ADR34-R2-011` | Medium | `RESOLVED` | Preserved in Rev 2.1 |
| `ADR34-R2-012` | Medium | `RESOLVED` | Clarified `CheckTenantSubscriptions` `'grace_expired'` (`ADR34-DR-004`) |
| `ADR34-R2-013` | Medium | `RESOLVED` | Clarified `amount_cents IS NULL` (`ADR34-DR-007`) |
| `ADR34-R2-014` | Low | `RESOLVED` | Fixed URL typo & created this report (`ADR34-DR-007`) |
| `ADR34-R2-015` | Medium (Env) | `ENVIRONMENTAL` | Remains open pre-cutover environment validation gate |

**Rev 2 Matrix Summary (verbatim from `DELTA-REVIEW.md`):** `11 RESOLVED` · `3 PARTIALLY RESOLVED` (`001`, `002`, `004`) · `0 UNRESOLVED` · `1 ENVIRONMENTAL` (`015`).

### 15.2 Rev 2.1 Disposition of All 7 Delta Review Findings
| Delta ID | Severity | Rev 2.1 Status | Independent Re-Check |
|---|---|---|---|
| `ADR34-DR-001` | Medium | Folded into Rev 2.1 | Not yet re-reviewed independently |
| `ADR34-DR-002` | High | Folded into Rev 2.1 | Not yet re-reviewed independently |
| `ADR34-DR-003` | Medium | Folded into Rev 2.1 | Not yet re-reviewed independently |
| `ADR34-DR-004` | Medium | Folded into Rev 2.1 | Not yet re-reviewed independently |
| `ADR34-DR-005` | Low | Folded into Rev 2.1 | Not yet re-reviewed independently |
| `ADR34-DR-006` | Low | Folded into Rev 2.1 | Not yet re-reviewed independently |
| `ADR34-DR-007` | Low | Folded into Rev 2.1 | Not yet re-reviewed independently |

---

## 16. Fresh Independent Review

- **Reviewer Subagent ID:** `bd04ac83739e42f1701e0636a5ae47f5` (fresh `self` context)
- **Independence:** Completely separate from the ADR author, Phase 8.6 reviewer (`2abc82f83d94247ce7388cdb264fa1b0`), and Phase 8.6.1 reviewer (`022cf672a7379a8bc1a67e374638ac30`).
- **Timestamp (UTC):** `2027-01-01T11:25:21Z`
- **Decision Issued (on Rev 2):** **`READY WITH CONDITIONS`**
- **Governance Checks Passed:** ADR status unchanged (`Proposed`/`Pending`/`Not Granted`), `BillingWebhookController.php` byte-for-byte untouched, British `'cancelled'` harmonized (`0` `'canceled'`), test counts aligned (`28` security + `10` PG18 concurrency), Paymob predicate unified, `556fe76` base-branch gate enforced, `ADR34-R2-015` honestly marked environmental.
- **Rev 2.1 Independence Honesty Statement:** The 7 surgical edits (`ADR34-DR-001`..`007`) applied after `DELTA-REVIEW.md` were authored in the parent session and have **not** been independently re-reviewed yet. We recommend either a quick spot-check delta review of Rev 2.1 or direct owner verification before authorizing PR 1–3.

---

## 17. Remaining Blockers

| Blocker | Description | Gate |
|---|---|---|
| **`B-1`** | `BillingWebhookController.php` remains untouched & vulnerable (`MO7I-SEC-007` open) | Requires Owner Approval + `AGENTS.md:133` sign-off |
| **`B-2` (`ADR34-R2-015`)** | PostgreSQL 18 not yet validated (prior suite ran on PG 16.16) | Pre-cutover CI/staging gate |
| **`B-3` (`ADR34-R2-015`)** | Redis 7 not installed in sandbox | Pre-cutover CI/staging gate |
| **`B-4` (`ADR34-R2-015`)** | Gotenberg 8.29 not running (Docker daemon stopped; release blocker outside webhook scope) | Release gate |
| **Provider & App Env (`ADR34-R2-015`)** | Confirm Paymob `PAYMOB_BASE_URL` + `PAYMOB_ALLOWED_INTEGRATION_IDS`, Stripe Dashboard API version (`2025-03-31.basil`), prod `mail.default` (non-`log`), CI SQLite `>= 3.35.0`, and 6 pre-flight SQL checks | Pre-migration / pre-cutover gate |
| **Optional Spot-Check** | Confirm Rev 2.1 surgical edits (`ADR34-DR-001`..`007`) via focused independent re-check or owner sign-off | Recommended before Implementation Authorization |

---

## 18. Owner Approval Requirements

Before any implementation PR begins, the repository owner must explicitly confirm:
1. **Architecture Approval:** Move ADR-0034 (`Rev 2.1`) from `Proposed` to `Accepted` (confirming Option A and acceptance of `ADR34-DR-001`..`007` edits).
2. **Mandatory Base Branch:** All implementation PRs (PR 1–4) branch strictly from **`integration/phase-8-critical-remediation` @ `556fe76`** (never `main @ 90753df`).
3. **Protected Path Sign-Off (`AGENTS.md:133`):** Explicit authorization to modify **`apps/backend/app/Http/Controllers/Api/BillingWebhookController.php`** only (leaving `AuthController.php`, `config/sanctum.php`, `composer.json`/`lock`, and other protected paths untouched).
4. **Operational Confirmation:** Confirm Paymob region/`integration_id` allowlist, Stripe `2025-03-31.basil` endpoint pin, production `mail.default`, and staging PG 18/Redis 7 availability.

---

## 19. Implementation Plan

Full file-by-file breakdown lives in [`IMPLEMENTATION-PLAN.md`](./IMPLEMENTATION-PLAN.md). Summary sequence (strictly from `556fe76`):
1. **PR 1 — Additive Schema, Config, Routing Isolation & Hygiene:** `config/services.php`, `SystemSetting.php`, `TenantSubdomain.php`, `IdentifyTenant.php`, `bootstrap/app.php` (`trustProxies`), `AuditLogService.php`, 6 additive migrations (incl. `pii_redacted_at`, `DECIMAL(12,3)`, `platform_invoice_number_seq`, `last_paid_period_end` backfill, `users_email_lower_unique`), 4 models.
2. **PR 2 — Services, Checkout, Provisioning, Ops Commands & Writer Hardening:** `CurrencyAmount`, 4 typed exceptions, `CheckoutService` (non-blocking expire), `BillingCheckoutController`, Stripe/Paymob verifiers & normalizers, `PaymobInquiryClient`, `BillingFulfillmentService`, `SendOnboardingInvitationJob` (CSPRNG inside `handle()`), `PasswordSetupController` (atomic `UPDATE`), `PasswordResetController`, `SignupController`, `TenantProvisioningService`, `TenantController` (`destroy()` `409` + `update()` `'admin_manual'`), `CheckTenantSubscriptions` (`'grace_expired'`), `PlatformInvoiceController`, `StoreSettingsController::changePlan()` (minor-unit + `amount_cents IS NULL` + dispute/refund guard), 4 Artisan commands + `routes/console.php`, `BillingReconciliationController`.
3. **PR 3 — Protected File Cutover + Tests *(Owner Sign-Off Required)*:** `BillingWebhookController.php`, `routes/api.php`, 4 unit suites, legacy test updates, **`28` security tests** (`BillingWebhookSecurityTest.php`), and **`10` PostgreSQL 18 multi-process concurrency tests** (incl. `billing:prune-checkouts` PG `23514` & `pg_indexes.indisvalid` checks).
4. **PR 4 — Frontend UI:** Subscription checkout redirect and `/setup-password` page.

*Final Status: **`READY WITH CONDITIONS`** (on Rev 2 per `DELTA-REVIEW.md`; all 7 findings folded into Rev 2.1, pending optional spot-check & Owner Approval). `MO7I-SEC-007` remains OPEN.*
