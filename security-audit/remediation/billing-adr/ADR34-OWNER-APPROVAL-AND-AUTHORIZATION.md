# ADR-0034 Rev 2.2.2 — Owner Approval & Implementation Authorization Gate (Phase 8.6.9)

- **Date (UTC):** `2027-01-01`
- **Design Reference:** [`docs/adr/0034-billing-webhook-security.md`](../../../docs/adr/0034-billing-webhook-security.md) (`Rev 2.2.2`)
- **Independent Review:** `APPROVED` ([`REV-2.2.2-VERIFICATION.md`](./REV-2.2.2-VERIFICATION.md) & [`REV-2.2.2-FINAL-CLOSURE.md`](./REV-2.2.2-FINAL-CLOSURE.md))
- **Handoff Plan:** [`ADR34-IMPLEMENTATION-HANDOFF-PLAN.md`](./ADR34-IMPLEMENTATION-HANDOFF-PLAN.md)
- **Required Base Branch & Commit:** `integration/phase-8-critical-remediation` @ `556fe76c5cdd64909fe54403866742c601b32ce9`
- **Delivery Policy:** **Single Comprehensive PR** (NO staged PRs, NO Draft PRs, NO per-finding PRs)

---

## 1. Design Summary (For Owner Decision)

- **Security Problem (`MO7I-SEC-007`):** `BillingWebhookController.php` currently remains unpatched (fail-open signatures when secrets are empty, Paymob raw-body SHA-512 fallback and unsigned `order.data` trust, missing pending checkout table for onboarding, missing PostgreSQL unique index on `platform_invoices.external_reference`, incomplete Stripe `checkout.session.completed` checks, replay/race conditions, and partial-refund/dispute gaps).
- **Approved Design (`Option A`):**
  - **New tables:** `pending_platform_checkouts` (`ON DELETE RESTRICT`, `pii_redacted_at`, British `'cancelled'`), `processed_webhook_events` (`UNIQUE (gateway, provider_event_id)` + partial `UNIQUE (gateway, business_key)`), `password_setup_tokens` (256-bit CSPRNG generated inside `SendOnboardingInvitationJob::handle()`, `used_at IS NOT NULL` sole completion signal avoiding `Str::random(12)` trap, `DELETE` unused tokens on retry).
  - **Additive alterations:** `platform_invoices` (`DECIMAL(12,3)`, `amount_cents`, `refunded_amount_cents`, **`refund_source`**, `has_open_dispute`, `stripe_payment_intent_id`/`charge_id`, `paymob_order_id`/`transaction_id`, PG sequence `platform_invoice_number_seq`, `CONCURRENTLY` unique index), `tenants` (`last_paid_period_end`, `billing_period`, `suspended_reason`, `last_fulfilled_checkout_at`, `last_stripe_sub_event_at`), `users` (`users_email_lower_unique`).
  - **Paymob & Stripe Isolation:** Strict fail-closed HMAC verification (Paymob 20-field query HMAC-SHA-512 + outside-TX 8-field Inquiry verification; Stripe raw-body `Stripe-Signature` `2025-03-31.basil` + paginated `/v1/refunds?charge={ch_id}&limit=100` outside TX + atomic `WHERE COALESCE(refund_source, '') <> 'dispute_lost'` guard).
  - **Concurrency & Recovery:** Universal lock order (`events → checkouts → tenants → invoices`), zero outbound HTTP inside `DB::transaction()`, deadlock retry ×3, `TenantController.php::update()` wrapped in `DB::transaction()` + `lockForUpdate()` evaluating effective post-update values after locking, `billing:prune-checkouts` (`WHERE purpose = 'onboarding' AND pii_redacted_at IS NULL`), `billing:replay-event`, and `ExpireStripeCheckoutSessionJob`.
- **Remaining Risks Until Implemented:** All runtime/environmental gates (`ADR34-R2-015`: PG 18, Redis 7, Paymob regional URL/`integration_id`/`is_void` vs `is_voided`, Stripe `2025-03-31.basil` pin, non-`log` `mail.default`, Nginx `token` redaction, pre-flight SQL checks).
- **Why Production Remains `NO-GO`:** `BillingWebhookController.php` is still unpatched and protected under `AGENTS.md:133`.

---

## 2. Handoff Readiness Verification Result

- Base branch & commit verified: `integration/phase-8-critical-remediation @ 556fe76c5cdd64909fe54403866742c601b32ce9` (clean worktree, zero local modifications, all 9 docs absent with zero conflicts).
- SHA-256 baseline verified in `ADR34-IMPLEMENTATION-HANDOFF-PLAN.md` §2.
- Only `docs/adr/0034-billing-webhook-security.md` is permitted in the final PR; all `security-audit/` reports remain outside GitHub.
- Zero conflicts with `AGENTS.md`; protected paths remain untouched.

---

## 3. Separate Owner Decision Gates (All Pending)

| # | Decision Gate | Required Exact Phrase | Current Status |
|---:|---|---|---|
| 1 | **Design Approval** | `APPROVE ADR-0034 REV 2.2.2` or `REJECT ADR-0034 REV 2.2.2` | **PENDING** |
| 2 | **Implementation Authorization** | `AUTHORIZE IMPLEMENTATION OF MO7I-SEC-007` | **NOT GRANTED** |
| 3 | **Protected File Authorization (`AGENTS.md:133`)** | `AUTHORIZE MODIFICATION OF BillingWebhookController.php` *(this file ONLY)* | **NOT GRANTED** |
| 4 | **Final Single PR Authorization** | `AUTHORIZE FINAL SINGLE PR` *(after all stages, tests & reviews)* | **NOT GRANTED** |
| 5 | **Merge Authorization** | Separate explicit merge approval after PR review | **NOT GRANTED** |
| 6 | **Production Deployment Authorization** | Separate explicit deploy approval after staging smoke tests | **NO-GO** |

---

## 4. Authorized Scope & Final Status

- **Authorized Scope Currently:** Documentation & read-only verification ONLY.
- **No Code, Migrations, Tests, `.env`, DB, `AGENTS.md`, Branches, Commits, Pushes, or PRs Were Modified or Created.**
- **`MO7I-SEC-007` Status:** **`Partially Fixed`** (OPEN)
- **`ADR-0034` Status:** **`Proposed`**
- **`Production Decision`:** **`NO-GO`**

*Execution MUST remain halted until the repository owner explicitly issues Decisions #1, #2, and #3 above.*
