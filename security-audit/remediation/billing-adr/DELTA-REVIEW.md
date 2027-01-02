# ADR-0034 Rev 2 Independent Delta Review (`MO7I-SEC-007`)

> **Phase:** 8.6.2 — Fresh Independent Delta Review (Adversarial)
> **Target ADR:** [`docs/adr/0034-billing-webhook-security.md`](../../../docs/adr/0034-billing-webhook-security.md) (Rev 2)
> **Final Decision:** **`READY WITH CONDITIONS`**
> **Governance Reminder:** `ADR-0034` remains `Status: Proposed`, `Owner Approval: Pending`, `Implementation Authorization: Not Granted`. Only this file (`DELTA-REVIEW.md`) was created; zero tracked code, migrations, tests, or other audit docs were modified.

---

## 1. Reviewer Identity, Independence & Git Cleanliness Check

| Attribute | Value |
|---|---|
| **Reviewer Role** | Fresh Independent Senior Security Architect & Payment Systems Delta Reviewer |
| **Independence Statement** | Completely separate `self` subagent context from the ADR author, Phase 8.6 reviewer (`2abc82f83d94247ce7388cdb264fa1b0`), and Phase 8.6.1 reviewer (`022cf672a7379a8bc1a67e374638ac30`). Every claim in `REVISION-LOG.md` was independently cross-verified against all 9 Rev 2 docs, real source files, migrations, `git show 556fe76`, and official Paymob/Stripe documentation. |
| **Caller / Parent Session ID** | `d038cfa7-de49-48aa-bf71-535563457211` |
| **Review Timestamp (UTC)** | `2027-01-01T11:25:21Z` (via `date -u +"%Y-%m-%dT%H:%M:%SZ"`) |
| **Commit Refs Verified** | `HEAD` (`main`): `90753df47a4f7a25236c302076c2172f57a343ca` · `556fe76`: `556fe76c5cdd64909fe54403866742c601b32ce9` · `6198e4c`: `6198e4c470839b34ee7d4d94d0bd133d8a5b14ad` |
| **Write Boundary** | Strict read-only across repository; ONLY created `security-audit/remediation/billing-adr/DELTA-REVIEW.md`. |
| **Live External Re-Checks (`2027-01-01`)** | Verified Paymob child refund HMAC field coverage (`is_refund` & `parent_transaction` NOT HMAC-signed) and Stripe `2025-03-31.basil` Invoice `paid` boolean removal + `amount_paid` off-Stripe change + changelog URL via `search_web`. |

### Git Cleanliness Check (at Start)
```text
$ git status -s
?? docs/adr/0034-billing-webhook-security.md
?? security-audit/

$ git diff --stat
(empty — 0 tracked code changes)

$ git diff 6198e4c..HEAD -- apps/backend/app/Http/Controllers/Api/BillingWebhookController.php
(empty — byte-for-byte untouched vs 6198e4c)
```

---

## 2. Delta Review Matrix (All 15 Phase 8.6.1 Findings)

| Review ID | Original Severity | Required Correction | ADR Section | Evidence | Status |
|---|---|---|---|---|---|
| `ADR34-R2-001` | High | Separate Paymob parent/child refund callbacks (no dropped 2nd partial refund); document `intention_order_id`, `api_key` → `auth_token`, regional `PAYMOB_BASE_URL`, last-tx Inquiry caveat | §3, §7.3, §7.5, §8 (`WEBHOOK-FLOW.md` §3.1, `PAYMOB-STRIPE-COMPATIBILITY.md` §1 & §3) | Child refunds keyed `paymob:txn:{obj.id}:refund`; parent `is_refunded=true` has `business_key=NULL`; `intention_order_id`, `auth_token`, SSRF regional allowlist, `GET /api/acceptance/transactions/{id}`, and latest-tx caveat all added. **Gap:** `WEBHOOK-FLOW.md:74` classifies child refund using **unsigned** `obj.is_refund === true` without requiring `is_capture === false` + API verification or `success === true && pending === false && error_occured === false` (see `ADR34-DR-002`). | `PARTIALLY RESOLVED` |
| `ADR34-R2-002` | High | Remove `charge.invoice` (`2025-03-31.basil`); handle `charge.dispute.closed` (`won`/`lost`), `funds_reinstated`, exclude `warning_needs_response`; prevent dropped 2nd partial refund; add stale-refund guard; handle `customer.subscription.deleted`/`updated` | §3, §7.3, §7.5, §8 (`WEBHOOK-FLOW.md` §3.2, `PAYMOB-STRIPE-COMPATIBILITY.md` §4) | Local `stripe_payment_intent_id`/`stripe_charge_id` + paginated `/v1/invoice_payments` replace `charge.invoice`; `warning_needs_response` excluded from suspension; `closed` (`won`/`warning_closed`/`lost`) + `funds_reinstated` + `suspended_reason` added; `refund.created`/`updated` (`re_...`) + `subscription.deleted`/`updated` + `checkout.session.expired` added. **Gaps:** (1) `GREATEST` cannot reverse `pending`/`failed`/`canceled` refunds and lacks explicit cumulative-charge source rule (`ADR34-DR-003`); (2) stale-refund guard breaks on `NULL` `period_end` or unbackfilled `last_paid_period_end`, and `TenantController::update()` manual suspend does not clear `suspended_reason` (`ADR34-DR-004`). | `PARTIALLY RESOLVED` |
| `ADR34-R2-003` | High | Resolve out-of-order Stripe `invoice.paid` before `checkout.session.completed`; verify subscription `status`; preserve evidence on non-terminal `business_key` conflict | §6, §8 (`WEBHOOK-FLOW.md` §3.2, §4; `DATA-MODEL-PROPOSAL.md` §2) | `subscription_data.metadata.checkout_reference` passed at Checkout creation, treated strictly as untrusted hint verified vs `pending_platform_checkouts` + `GET /v1/subscriptions/{sub_id}` (`status IN ('active','trialing')`); persists `stripe_subscription_id`; secondary arrival logs `BKEY_CONFLICT_NONTERMINAL`. | `RESOLVED` |
| `ADR34-R2-004` | High | Fix PG DDL contradiction: `pending_platform_checkouts.tenant_id ON DELETE SET NULL` vs `CHECK` (`23514`) | §7.2 (`DATA-MODEL-PROPOSAL.md` §1; `IMPLEMENTATION-PLAN.md` PR 1–2) | FK changed to **`ON DELETE RESTRICT`** and `TenantController::destroy()` returns `409 TENANT_HAS_BILLING_RECORDS` when billing records exist (legacy `platform_invoices` `cascadeOnDelete` documented as follow-up). Tenant deletion `23514` is fixed. **Regression introduced:** `billing:prune-checkouts` (`FAILURE-RECOVERY.md:41`) redacts/nulls `owner_email_lower` and `store_slug_lower` on terminal `onboarding` rows, which **violates the same `CHECK` constraint (`23514`)** (see `ADR34-DR-001`). | `PARTIALLY RESOLVED` |
| `ADR34-R2-005` | High | Prevent duplicate concurrent active checkouts, late downgrade clobbering, dual Stripe subscriptions; enforce `auth:sanctum` + `store_manager` + `TENANT_MISMATCH` on `POST /api/billing/checkout` | §6, §7.2, §8 (`DATA-MODEL-PROPOSAL.md` §1, `WEBHOOK-FLOW.md` §1 & §4) | Reuse identical active checkout; supersede & cancel (`superseded_by_checkout_id`) + expire old Stripe session on switch; partial unique active indexes omit `now()`; `30m`/`24h` TTL; `last_fulfilled_checkout_at` blocks late downgrade (`SUPERSEDED_CHECKOUT_PAID`); explicit auth middleware + `TENANT_REQUIRED`/`TENANT_MISMATCH` added. *(See low operational note `ADR34-DR-005` on holding `tenants FOR UPDATE` across outbound HTTP call & dual-column onboarding sweep.)* | `RESOLVED` |
| `ADR34-R2-006` | High | Inspect conflicting row status/constraint when `ON CONFLICT DO NOTHING RETURNING id` is `NULL`; document `indisvalid` recovery & SQLite `>= 3.35.0` | §8, §11 (`DATA-MODEL-PROPOSAL.md` §5, `WEBHOOK-FLOW.md` §2 & §4) | Full `SELECT ... FOR UPDATE` branching handles `processed`/`ignored`/`rejected`/`needs_reconciliation`, `failed` (`< 5` resume, `>= 5 MAX_RETRIES_EXCEEDED`), `processing` (`503`), `BKEY_ALREADY_PROCESSED`, `BKEY_CONFLICT_NONTERMINAL`; `processing` strictly in-TX; `pg_index.indisvalid` SQL & SQLite `>= 3.35.0` check documented. *(Low note in `ADR34-DR-005` on `ORDER BY (provider_event_id = ?) DESC`.)* | `RESOLVED` |
| `ADR34-R2-007` | Medium | Mandatory `DECIMAL(12,3)` for active `KWD`/`BHD`/`OMR`; atomic `invoice_number` sequence; `''` → `NULL` `external_reference`; write-time `amount_cents` sync | §3, §7.5, §11 (`DATA-MODEL-PROPOSAL.md` §4.1, `IMPLEMENTATION-PLAN.md` PR 1–2) | Verified `SignupController.php:21`, `CurrencyHelper.php:14-23` enable `KWD`/`BHD`/`OMR` and `create_subscription_plans_table.php:17-18` + `create_platform_invoices_table.php:18` use `DECIMAL(10,2)`. Rev 2 makes `DECIMAL(12,3)` widening mandatory on all three, adds `platform_invoice_number_seq` (+ SQLite savepoint fallback), normalizes `''` → `NULL` & lowercase `gateway`, and syncs `amount_cents`. *(Low note in `ADR34-DR-007` on `amount_cents IS NULL` fallback in `changePlan()`.)* | `RESOLVED` |
| `ADR34-R2-008` | Medium | Lock-order & TOCTOU fixes: `CheckTenantSubscriptions`, `PlatformInvoiceController::update()`, refund/dispute unlocked pre-read | §8 (`WEBHOOK-FLOW.md` §4, `IMPLEMENTATION-PLAN.md` PR 2) | Verified current `CheckTenantSubscriptions.php:36-96` and `PlatformInvoiceController.php:112-159` lack TX/`lockForUpdate()`. Rev 2 mandates universal lock order `events → checkouts → tenants → invoices`, unlocked `invoice.tenant_id` pre-read + post-lock re-verify, per-tenant TX+lock+re-check in `CheckTenantSubscriptions`, and TX+lock+gateway immutability in `PlatformInvoiceController::update()`. | `RESOLVED` |
| `ADR34-R2-009` | High | Bypass `IdentifyTenant` blocking on webhook routes; reserve `'cashier'` + platform subdomains; add PG `users (LOWER(email))` unique index; concretely specify post-payment password setup; stop plaintext `reset_url` log | §3, §6, §7.4–7.5, §8, §11 (`DATA-MODEL-PROPOSAL.md` §3 & §4.3, `IMPLEMENTATION-PLAN.md` PR 1–2 & 4) | Verified current `bootstrap/app.php:17-19`, `IdentifyTenant.php:130`, `PasswordResetController.php:50-53`, and `0001_01_01_000000_create_users_table.php:17`. Rev 2 bypasses tenant blocking on both webhook routes, centralizes `TenantSubdomain::RESERVED_SUBDOMAINS` (incl. `'cashier'`) + DNS-label regex, adds `users_email_lower_unique`, specifies 72h single-use `password_setup_tokens` + `SendOnboardingInvitationJob` + `/setup-password`, and strips plaintext `reset_url`/`setup_url` logging. *(Low hardening note in `ADR34-DR-006`.)* | `RESOLVED` |
| `ADR34-R2-010` | Low | Typed collision exceptions (`OwnerEmailCollisionException`, `SlugCollisionException`); HTTP `4xx`/`5xx` clarity; `trustProxies` & payload cap | §8, §9 (`WEBHOOK-FLOW.md` §2, `IMPLEMENTATION-PLAN.md` PR 1–3) | Verified `TenantProvisioningService.php:244-247` silently returns existing user. Rev 2 defines 4 typed exceptions, constraint-name `23505` fallback inside `SAVEPOINT`, explicit `400`/`401`/`413`/`503`/`500` table, explicit `trustProxies` allowlist, and `256KB` webhook cap. | `RESOLVED` |
| `ADR34-R2-011` | Medium | Cap `503` missing checkout by age (`< 1h`); full `billing:replay-event` override flags & block `processed`; register `routes/console.php`; add Stripe 30d recovery & Super-Admin API | §8, §13 (`WEBHOOK-FLOW.md` §2, `FAILURE-RECOVERY.md` Runbook, `IMPLEMENTATION-PLAN.md` PR 2) | Verified `routes/console.php` has 6 schedules and 0 billing reconciliation jobs. Rev 2 caps `503` at `< 1h` (`>= 1h` → `200 needs_reconciliation MISSING_CHECKOUT`), defines complete replay CLI contract (`--actor`, `--reason`, `--allow-expired`, `--override-amount`, `--dry-run`; blocks `processed`), schedules `billing:reconcile-checkouts` & `billing:prune-checkouts`, adds `billing:stripe-recover-events` (30d caveat), and adds `super_admin:owner,billing` APIs. | `RESOLVED` |
| `ADR34-R2-012` | Medium | Align `IdentifyTenant` revocation (`is_active=false`, bounded grace, deny `suspended`/`cancelled`); standardize British `'cancelled'` enum | §7.2, §8, §10 (`DATA-MODEL-PROPOSAL.md` §1 & §4.2, `WEBHOOK-FLOW.md` §3–4) | Verified `2026_09_24_000001_add_billing_and_provisioning_to_tenants_table.php:37`, `TenantController.php:212`, `AnalyticsController.php:74` use `'cancelled'`. Grep across all active Rev 2 specs found **0** uses of American `'canceled'`. Mandates `is_active = false` + `grace_period_expires_at = null` on revocation, bounded `now()+3d` grace on formal disputes, and defense-in-depth deny in `IdentifyTenant`. | `RESOLVED` |
| `ADR34-R2-013` | Medium | Promote `556fe76` base-branch gate into ADR-0034; tighten `changePlan()` against partial refunds & open disputes | Header, §3, §11, §13, §16 (`IMPLEMENTATION-PLAN.md` header & PR 2) | Verified `HEAD` (`90753df`) `StoreSettingsController::changePlan()` is **still completely unguarded**, whereas `556fe76` contains `2b138ab`. Gate is now prominent in ADR header, §3, §11, §13, §16, and `IMPLEMENTATION-PLAN.md`; `changePlan()` minor-unit + `has_open_dispute` hardening is a required PR 2 gate. | `RESOLVED` |
| `ADR34-R2-014` | Low | Unify Paymob success predicate; expand `AuditLogService::REDACTED_KEYS`; align PG18 test count; add PII retention TTL; replace Paymob root links | §8, §9, §12 (`PAYMOB-STRIPE-COMPATIBILITY.md`, `WEBHOOK-FLOW.md`, `TEST-STRATEGY.md`, `IMPLEMENTATION-PLAN.md`) | Predicate unified across all 4 docs; `REDACTED_KEYS` expanded (verified current `AuditLogService.php:11-22` misses them); test counts aligned (`28` security + `10` PG18 concurrency); `billing:prune-checkouts` added (see `ADR34-DR-001` for `CHECK` interaction); Stripe deep URLs & Paymob API paths/titles added. *(Minor reference/URL nits in `ADR34-DR-007`.)* | `RESOLVED` |
| `ADR34-R2-015` | Medium (Env) | Keep runtime/environmental dependencies explicitly unvalidated (PG 18, Redis 7, Gotenberg 8.29, Paymob region/`integration_id`, Stripe API version, `mail.default`, SQLite version, pre-flight SQL) | §11.1, §11.3 (`DATA-MODEL-PROPOSAL.md` §6, `IMPLEMENTATION-PLAN.md` §3) | Honestly separated `Architecturally Validated` vs `Needs Environment Validation` table; 6 read-only pre-flight SQL queries provided; zero false runtime verification claims. | `ENVIRONMENTAL` |

**Matrix Summary:** `11 RESOLVED` · `3 PARTIALLY RESOLVED` (`001`, `002`, `004`) · `0 UNRESOLVED` · `1 ENVIRONMENTAL` (`015`).

---

## 3. Adversarial Attack Simulation Results (All 10 Vectors)

| # | Attack Vector | Concrete Adversarial Trace Against Rev 2 | Verdict |
|---:|---|---|---|
| 1 | **Breaking payment lifecycle** | (a) Paymob Auth→Capture child (`has_parent_transaction: true`, `is_capture: true`, `is_refund: false`): unsigned `is_refund` flipped to `true` hits `WEBHOOK-FLOW.md:74` first → capture treated as refund (`ADR34-DR-002`). (b) Stripe `refund.created` (`pending`) → `refund.updated` (`failed`): `GREATEST(...)` cannot roll back (`ADR34-DR-003`). (c) `customer.subscription.deleted` for old sub after upgrade: checked against `sub_id === tenant.stripe_subscription_id` → safely ignored. | **`GAP`** |
| 2 | **Forging payment** | Paymob `order.data` / `merchant_order_id` ignored; `intention_order_id` (HMAC #14) bound; `KWD`/`BHD`/`OMR` use `DECIMAL(12,3)` + integer `amount_cents`; `IdentifyTenant` bypass resets context and HMAC enforces auth; `subscription_data.metadata.checkout_reference` treated strictly as hint verified vs DB + `GET /v1/subscriptions/{id}`. Residual: Paymob unsigned `is_refund` flag (`ADR34-DR-002`). | **`RISK`** |
| 3 | **Replaying webhooks** | Stripe `300s` tolerance (never `0`); Paymob unique `obj.id` + checkout TTL; `processed_webhook_events` `UNIQUE (gateway, provider_event_id)` + partial `UNIQUE (gateway, business_key)`; `< 1h` cap on `503` prevents retry storm; `failed` retry capped at `< 5` attempts; `processing` strictly in-TX; `BKEY_CONFLICT_NONTERMINAL` preserves secondary arrivals. | **`PASS`** |
| 4 | **Repeating refunds / partial refunds** | 2 consecutive Paymob child refunds use distinct `paymob:txn:{obj.id}:refund`; parent `is_refunded=true` has `business_key=NULL`. 2 consecutive Stripe partial refunds use distinct `stripe:refund:{re_id}:{status}` + `GREATEST` sync. **Residual gaps:** (a) Paymob parent-first inquiry vs later child webhook lacks explicit shared dedup wording (`ADR34-DR-002`); (b) Paymob child refund lacks `success/pending/error_occured` check (`ADR34-DR-002`); (c) Stripe `GREATEST` requires explicit fetch of cumulative `charge.amount_refunded` (not single `$refund->amount`) and cannot unwind failed refunds (`ADR34-DR-003`). | **`RISK`** |
| 5 | **Cancelling a valid / renewed subscription** | (a) Month 1 refund after Month 2 renewal is guarded by `invoice.period_end >= tenant.last_paid_period_end` — **good**, **HOWEVER** `NULL` `period_end` (manual/one-time invoices) or unbackfilled `NULL` `last_paid_period_end` (legacy tenants) evaluates falsy and skips legitimate revocation (`ADR34-DR-004`). (b) Manual admin ban via `TenantController::update()` leaves `suspended_reason = 'dispute:dp_...'` intact, so winning the dispute auto-reactivates a fraud-banned tenant (`ADR34-DR-004`). (c) `customer.subscription.deleted` matches current `stripe_subscription_id` → safe. | **`RISK`** |
| 6 | **Upgrading wrong tenant** | `POST /api/billing/checkout` enforces `auth:sanctum` + `store_manager` + `TENANT_REQUIRED`/`TENANT_MISMATCH` and ignores client `tenant_id`. Out-of-order `invoice.paid` verifies `checkout_reference` against `pending_platform_checkouts` + `GET /v1/subscriptions/{sub_id}` (`status IN ('active','trialing')`). `last_fulfilled_checkout_at` prevents late superseded checkout from downgrading active plan. | **`PASS`** |
| 7 | **Creating store twice** | `owner_email_lower` + `store_slug_lower` partial active unique indexes block concurrent onboarding checkouts; `users_email_lower_unique` closes case-insensitive race with `SignupController`; `OwnerEmailCollisionException` / `SlugCollisionException` prevent cross-tenant attachment. **Residual notes:** sweep expired onboarding rows by *both* email and slug before insert (`ADR34-DR-005`); generate CSPRNG setup token inside queued job + atomic single-use `UPDATE` (`ADR34-DR-006`). | **`PASS`** |
| 8 | **Corrupting event state** | Targetless `INSERT ... ON CONFLICT DO NOTHING RETURNING id` prevents `25P02`; conflict `SELECT ... FOR UPDATE` inspects status/constraint; `processing` never committed outside TX; `failed` written in separate short TX (`attempt_count < 5`, else `MAX_RETRIES_EXCEEDED`). Minor notes: add `ORDER BY (provider_event_id = ?) DESC LIMIT 1` and `ON CONFLICT DO NOTHING` on post-rollback `MISSING_CHECKOUT` insert (`ADR34-DR-005`). | **`PASS`** |
| 9 | **Bypassing unique constraints / PG runtime errors** | Tenant delete `23514` fixed (`ON DELETE RESTRICT`); no `now()` in partial index predicates; `indisvalid` recovery documented; `platform_invoice_number_seq` eliminates `23505`/`25P02`; `''` → `NULL` `external_reference` fixed; SQLite `>= 3.35.0` noted; lock order prevents `40P01`. **GUARANTEED PG `23514` BUG FOUND:** `billing:prune-checkouts` (`FAILURE-RECOVERY.md:41`) nulling/redacting `owner_email_lower` and `store_slug_lower` violates `pending_platform_checkouts` `CHECK` constraint (`ADR34-DR-001`)! | **`GAP`** |
| 10 | **Dropping valid event due to duplicate reservation** | Terminal vs non-terminal `business_key` separation prevents hiding valid `invoice.paid` behind a rejected checkout (`BKEY_CONFLICT_NONTERMINAL` + P1 alert); unpaid checkout has `business_key = NULL`; `MISSING_CHECKOUT < 1h` rolls back without claiming row. | **`PASS`** |

---

## 4. New Findings Discovered During Delta Review

```text
Review ID: ADR34-DR-001
Title: `billing:prune-checkouts` PII redaction violates `pending_platform_checkouts` `CHECK` constraint (PG `23514`)
Category: Real Design Flaw (Regression Introduced in Rev 2)
Severity: Medium
Confidence: High
Affected Documents: DATA-MODEL-PROPOSAL.md:43-48, FAILURE-RECOVERY.md:41, ADR-0034 §7.2 & §8

Evidence:
- DATA-MODEL-PROPOSAL.md:43-48 enforces:
  CHECK ((purpose = 'onboarding' AND tenant_id IS NULL AND onboarding_payload IS NOT NULL
          AND owner_email_lower IS NOT NULL AND store_slug_lower IS NOT NULL) OR ...)
- FAILURE-RECOVERY.md:41 requires `billing:prune-checkouts` to redact
  `owner_name, owner_email, owner_phone, owner_email_lower, store_slug_lower`
  30 days after terminal `expired`/`cancelled`/`failed` and 90 days after `fulfilled`.

Why:
- Setting `owner_email_lower = NULL`, `store_slug_lower = NULL`, or `onboarding_payload = NULL` on an
  `onboarding` row immediately triggers PostgreSQL `23514 check_violation` and aborts the daily prune job.

Recommended Fix:
- Add `pii_redacted_at TIMESTAMPTZ NULL` to `pending_platform_checkouts` and update the `CHECK`
  constraint so `onboarding_payload`, `owner_email_lower`, and `store_slug_lower` may be `NULL`
  when `pii_redacted_at IS NOT NULL AND status IN ('expired','cancelled','failed','fulfilled')`.
- Add a PG18 test executing `billing:prune-checkouts` on expired + fulfilled onboarding checkouts.
```

```text
Review ID: ADR34-DR-002
Title: Paymob child refund classification trusts unsigned `is_refund` and omits `success`/`pending`/`error_occured` checks
Category: Security / Payment Logic Bug
Severity: High
Confidence: High
Affected Documents: WEBHOOK-FLOW.md:74-75, PAYMOB-STRIPE-COMPATIBILITY.md:61, ADR-0034 §8

Evidence:
- Verified against official Paymob docs (`2027-01-01`): `is_refund` and `parent_transaction` are NOT in
  Paymob's 20-field HMAC concatenation. Paymob child refund txns have `has_parent_transaction: true`,
  `is_refund: true`, `is_refunded: false`; Paymob Auth→Capture child txns also have
  `has_parent_transaction: true` with `is_capture: true`.
- WEBHOOK-FLOW.md:74 triggers child refund on `(has_parent_transaction === true && is_refund === true / verified when ambiguous)`
  without requiring `is_capture === false`, `is_auth === false`, or `success === true && pending === false && error_occured === false`.
- WEBHOOK-FLOW.md:75 (child void) similarly omits `success === true && pending === false && error_occured === false`.

Why:
- Anyone possessing a valid captured Auth→Capture child callback can inject unsigned `"is_refund": true`
  to convert a valid capture into a refund and suspend a paying tenant.
- A failed or pending child refund/void (`success: false` / `pending: true` / `error_occured: true`)
  would still increment `refunded_amount_cents` and revoke access.
- Inquiry-triggered refund reconciliation from a parent callback (`WEBHOOK-FLOW.md:76`) needs explicit
  shared dedup against `paymob:txn:{child_id}:refund` so a later child webhook does not double-add.

Recommended Fix:
- Require `has_parent_transaction === true && is_capture === false && is_auth === false && success === true && pending === false && error_occured === false`
  AND verify child refund/void type & status server-side via `GET /api/acceptance/transactions/{obj.id}`
  (using `auth_token`) before mutating `refunded_amount_cents` or revoking entitlement.
- Reuse `paymob:txn:{child_obj_id}:refund` across both inquiry-reconciled and webhook-delivered child refunds.
- Add security tests for: (a) capture callback with forged unsigned `is_refund: true`, (b) failed child refund,
  and (c) parent-first inquiry followed by child refund webhook (zero double-add).
```

```text
Review ID: ADR34-DR-003
Title: Stripe monotonic `GREATEST` refund sync cannot reverse `pending`/`failed`/`canceled` refunds and lacks explicit cumulative-charge source rule
Category: Refund Lifecycle Bug
Severity: Medium
Confidence: High
Affected Documents: DATA-MODEL-PROPOSAL.md:136-137, WEBHOOK-FLOW.md:101-102, ADR-0034 §8

Evidence:
- WEBHOOK-FLOW.md:101 syncs `refunded_amount_cents` via `GREATEST(refunded_amount_cents, verified_charge_amount_refunded)`.
- DATA-MODEL-PROPOSAL.md:136 keys `refund.created`/`refund.updated` (`succeeded`|`failed`) on `stripe:refund:{re_id}:{status}`
  without specifying `pending`, `requires_action`, or `canceled`.

Why:
- If `refund.created` fires in `pending` and later transitions to `refund.updated` (`status = 'failed'` or `'canceled'`),
  monotonic `GREATEST(...)` can never decrease `refunded_amount_cents`, leaving the tenant blocked from `changePlan()` or suspended.
- If an implementer passes single `$refund->amount` instead of the charge's **cumulative** `amount_refunded`
  (from `GET /v1/charges/{ch_id}` or summing `status === 'succeeded'` refunds), a 2nd partial refund of `$40` after `$30`
  yields `GREATEST(3000, 4000) = 4000` instead of `7000`.

Recommended Fix:
- Only include `status === 'succeeded'` refunds in `refunded_amount_cents`; recompute authoritative cumulative succeeded
  refund total via `GET /v1/refunds?charge={ch_id}` (or `GET /v1/charges/{ch_id}` verified succeeded sum) on `refund.updated`
  (`succeeded` | `failed` | `canceled`). Explicitly state `verified_charge_amount_refunded` is NEVER a single `$refund->amount`.
```

```text
Review ID: ADR34-DR-004
Title: Stale-refund guard fails on `NULL` `period_end` / unbackfilled `last_paid_period_end`, and manual admin suspend preserves `dispute:*` `suspended_reason`
Category: Entitlement / Dispute Lifecycle Bug
Severity: Medium
Confidence: High
Affected Documents: ADR-0034 §7.5 & §8, DATA-MODEL-PROPOSAL.md:225-227, WEBHOOK-FLOW.md:108-110

Evidence:
- ADR-0034:336 gates revocation on `invoice.period_end >= tenant.last_paid_period_end`.
- `platform_invoices.period_end` is nullable (`2026_11_24_220001_create_platform_invoices_table.php:24`),
  and Migration #5 (`DATA-MODEL-PROPOSAL.md:225`) does not include a backfill for `tenants.last_paid_period_end`.
- `TenantController::update()` (`TenantController.php:241`) does not touch `suspended_reason`.

Why:
- On any manual/one-time invoice with `period_end = NULL`, or any legacy tenant with `last_paid_period_end = NULL`,
  `period_end >= last_paid_period_end` evaluates falsy (`NULL`), silently skipping revocation on a full refund or lost dispute.
- If a Super-Admin manually bans a disputed tenant via `TenantController::update()`, `suspended_reason` remains
  `'dispute:{dp_id}'`; a subsequent `charge.dispute.closed` (`won`) or `funds_reinstated` then auto-reactivates the banned tenant.

Recommended Fix:
- Backfill `tenants.last_paid_period_end` from `MAX(period_end)` of paid `platform_invoices` (fallback `subscription_expires_at`).
- When `invoice.period_end` is `NULL`, treat the invoice as current only if no newer paid `platform_invoices` row exists for the tenant.
- Update `TenantController::update()` (in PR 2) to set `suspended_reason = 'admin_manual'` whenever an admin sets
  `is_active = false` or `subscription_status = 'suspended'`; explicitly state whether `CheckTenantSubscriptions` grace expiry
  preserves or overwrites `dispute:{dp_id}`.
```

```text
Review ID: ADR34-DR-005
Title: Minor locking & conflict-handling polish (outbound Stripe expire under row lock, dual-column onboarding sweep, conflict `SELECT` ordering)
Category: Minor Enhancement
Severity: Low
Confidence: High
Affected Documents: WEBHOOK-FLOW.md:19-25, 128-132, 147

Recommended Fix:
- Avoid holding `tenants FOR UPDATE` across the outbound Stripe `POST /v1/checkout/sessions/{id}/expire` HTTP call
  (mark old row `'cancelled'` locally, commit, expire via `DB::afterCommit` / job, and rely on `SUPERSEDED_CHECKOUT_PAID` if paid mid-flight).
- Explicitly sweep expired `onboarding` rows matching **both** `owner_email_lower` and `store_slug_lower` prior to insert.
- Use `ORDER BY (provider_event_id = ?) DESC LIMIT 1` on the conflict `SELECT ... FOR UPDATE` and `ON CONFLICT DO NOTHING`
  when inserting post-rollback `MISSING_CHECKOUT` (`>= 1h`) rows.
```

```text
Review ID: ADR34-DR-006
Title: Onboarding `SendOnboardingInvitationJob` plaintext token queue hygiene & atomic single-use `setup-password`
Category: Minor Enhancement
Severity: Low
Confidence: High
Affected Documents: ADR-0034 §6 & §8, IMPLEMENTATION-PLAN.md PR 2, DATA-MODEL-PROPOSAL.md §3

Recommended Fix:
- Generate the 256-bit CSPRNG token **inside** `SendOnboardingInvitationJob::handle()` (never serialize raw token into Redis/`jobs`/`failed_jobs` payloads); persist only SHA-256 `token_hash`.
- Enforce atomic single-use consumption in `POST /api/auth/setup-password`:
  `UPDATE password_setup_tokens SET used_at = now() WHERE token_hash = ? AND used_at IS NULL AND expires_at > now()`.
```

```text
Review ID: ADR34-DR-007
Title: Minor cross-document & citation hygiene (`REVISION-AND-DELTA-REPORT.md`, Stripe URL typo, `invoice.paid` field vs event, `changePlan()` `amount_cents IS NULL`)
Category: Documentation Hygiene
Severity: Low
Confidence: High
Affected Documents: ARCHITECTURE-ANALYSIS.md:38, PAYMOB-STRIPE-COMPATIBILITY.md:76 & 102, ADR-0034 §6

Evidence & Fix:
1. `ARCHITECTURE-ANALYSIS.md:38` references non-existent `REVISION-AND-DELTA-REPORT.md` — remove or replace with `DELTA-REVIEW.md`.
2. `PAYMOB-STRIPE-COMPATIBILITY.md:102` Stripe changelog URL uses plural `adds-support-...` — live URL uses singular `add-support-for-multiple-partial-payments-on-invoices`.
3. `PAYMOB-STRIPE-COMPATIBILITY.md:76` should clarify removed `invoice.paid` is the **boolean field** on `Invoice` (NOT the `invoice.paid` webhook event) and note `invoice.amount_paid` now includes off-Stripe payments.
4. `StoreSettingsController::changePlan()` should explicitly specify handling if `platform_invoices.amount_cents` is `NULL` on a legacy unbackfilled row (fail closed or compute via `CurrencyAmount` from `amount` + `currency`).
```

---

## 5. Governance & Consistency Check

| Check | Result | Evidence |
|---|---|---|
| ADR Status unchanged | **PASS** | `Status: Proposed`, `Owner Approval: Pending`, `Implementation Authorization: Not Granted` in header, §2, §16, and `REVISION-LOG.md:5`. |
| `BillingWebhookController.php` untouched | **PASS** | `git diff 6198e4c..HEAD -- .../BillingWebhookController.php` is empty; `git diff --stat` is empty. |
| British `'cancelled'` harmonized | **PASS** | Grep across all active Rev 2 specs found **0** uses of `'canceled'` (only historical mention in `REVISION-LOG.md:21`). |
| Test counts aligned across docs | **PASS** | `28` security tests (`TEST-STRATEGY.md:42`, `IMPLEMENTATION-PLAN.md:62,77`); `10` PG18 concurrency tests (`ADR-0034:430`, `TEST-STRATEGY.md:73`, `IMPLEMENTATION-PLAN.md:63,78`, `REVISION-LOG.md:23`). |
| Paymob success predicate aligned | **PASS** | Identical across `ADR-0034:313-321`, `WEBHOOK-FLOW.md:72,82`, `PAYMOB-STRIPE-COMPATIBILITY.md:20`, and `TEST-STRATEGY.md:27`. |
| `556fe76` base-branch gate enforced | **PASS** | Present in `ADR-0034` header, §3, §11, §13, §16, `DATA-MODEL-PROPOSAL.md:5`, `TEST-STRATEGY.md:5`, `IMPLEMENTATION-PLAN.md:4`, `ARCHITECTURE-ANALYSIS.md:5`. Confirmed `HEAD` (`90753df`) `changePlan()` is still unguarded. |
| `ADR34-R2-015` environmental honesty | **PASS** | Properly marked `Needs Environment Validation` / `Environmental (Open)`; zero false runtime claims. |
| Cross-doc links intact | **WARN** | `ARCHITECTURE-ANALYSIS.md:38` references missing `REVISION-AND-DELTA-REPORT.md`; `PAYMOB-STRIPE-COMPATIBILITY.md:102` has 1-char URL typo (`ADR34-DR-007`). |

---

## 6. Final Decision

```text
READY WITH CONDITIONS
```

**Rationale:** Rev 2 thoroughly and honestly resolves **11 of 14** actionable Phase 8.6.1 findings, keeps `ADR34-R2-015` transparently open as environmental validation, maintains strict governance (`Proposed` / `Pending` / `Not Granted`), keeps `BillingWebhookController.php` byte-for-byte untouched, and preserves a sound **Option A** architecture. However, adversarial delta verification surfaced **1 High security/payment-logic bug (`ADR34-DR-002`)** and **3 Medium real design bugs (`ADR34-DR-001`, `003`, `004`)** — none requiring architectural rework, all fixable with targeted surgical edits.

### Mandatory Conditions Before Granting Implementation Authorization
1. **`ADR34-DR-001` (Medium):** Adjust `pending_platform_checkouts` `CHECK` constraint + add `pii_redacted_at` so `billing:prune-checkouts` cannot trigger PG `23514`.
2. **`ADR34-DR-002` (High):** Require `is_capture === false && is_auth === false && success === true && pending === false && error_occured === false` + server-side `GET /api/acceptance/transactions/{obj.id}` verification on Paymob child refunds (and `success/pending/error_occured` on child voids), with shared `paymob:txn:{obj.id}:refund` dedup for parent-first inquiry.
3. **`ADR34-DR-003` (Medium):** Compute Stripe `refunded_amount_cents` strictly from cumulative `status === 'succeeded'` refunds (never single `$refund->amount`) so `failed`/`canceled` refunds unwind properly.
4. **`ADR34-DR-004` (Medium):** Backfill `tenants.last_paid_period_end`, define `NULL` `period_end` stale-guard semantics, and have `TenantController::update()` overwrite `suspended_reason = 'admin_manual'` on manual suspend.

### Recommended Hygiene (Fold into PR 1–2 / Rev 2.1)
- `ADR34-DR-005` (no outbound HTTP under `tenants FOR UPDATE`, dual-column onboarding sweep, conflict `SELECT` ordering), `ADR34-DR-006` (generate raw setup token inside queued job + atomic single-use `UPDATE`), and `ADR34-DR-007` (4 minor doc/citation fixes).
- All `ADR34-R2-015` environment checks remain mandatory pre-cutover gates before closing `MO7I-SEC-007`.

*(This review does NOT grant Owner Approval or Implementation Authorization — those remain strictly with the repository owner per `AGENTS.md:133`.)*
