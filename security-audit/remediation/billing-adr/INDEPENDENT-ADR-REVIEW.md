# Independent ADR Review & Disposition — ADR-0034 (`MO7I-SEC-007`)

- **Reviewer Agent:** `2abc82f83d94247ce7388cdb264fa1b0` (`self`, strictly read-only)
- **Review Date:** `2026-12-31`
- **Initial Verdict:** **`CHANGES REQUIRED`** (`1` Critical, `4` High, `5` Medium, `2` Low design refinements — zero architectural rewrite required)
- **Post-Revision Status:** **All 12 findings addressed in ADR-0034 & supporting docs — Ready for Owner Review** *(strictly `Status: Proposed`, `Owner Approval: Pending`, `Implementation Authorization: Not Granted`)*

## 1. Cleanliness & Governance Verification (Verified by Independent Reviewer)
- `git status -s`: Clean of tracked changes — only untracked `docs/adr/0034-billing-webhook-security.md` and `security-audit/`.
- Zero modifications to `BillingWebhookController.php`, `AuthController.php`, `config/sanctum.php`, `.github/workflows/`, printer core, migrations, or existing tests.
- ADR-0034 status strictly remains `Proposed` / `Owner Approval: Pending` / `Implementation Authorization: Not Granted`.

## 2. Q1–Q12 Challenge Matrix

| # | Challenge Question | Reviewer Verdict | Resolution After Design Revisions |
|---|---|---|---|
| **Q1** | Can a webhook be forged? | `PASS WITH NOTES` | Tightened: fail-closed if `PAYMOB_ALLOWED_INTEGRATION_IDS` empty; reject `?hmac[]=...` and non-scalar 20-field values; unified lowercase hex-128 regex. |
| **Q2** | Can a webhook be replayed? | **`GAP` → Resolved** | Unified Stripe first-subscription charge (`checkout.session.completed` + `invoice.paid` + `invoice.payment_succeeded`) on canonical `business_key = stripe:{invoice_id}:invoice_paid`. Defined full Paymob `business_key` matrix (`paymob:order:{order_id}:paid`, `paymob:txn:{obj.id}:refunded/voided`, `NULL` for non-billable). |
| **Q3** | Can a plan be upgraded without payment? | `PASS WITH NOTES` | Documented `main` vs `integration/phase-8-critical-remediation` (`556fe76`) base branch dependency; defined `$0` invoice/coupon/proration policy and full-refund entitlement revocation. |
| **Q4** | Can the same payment be recorded twice? | **`GAP` → Resolved** | Shared canonical `business_key` + prefer `invoice.id` as `external_reference` closes Stripe first-charge double-invoicing. Added `PlatformInvoiceController` `23505`/immutability guard and optional manual-payment idempotency key. |
| **Q5** | Race condition when 0 rows exist in PG? | `PASS WITH NOTES` | Specified targetless `DB::selectOne('INSERT ... ON CONFLICT DO NOTHING RETURNING id')` + nested `SAVEPOINT` around `TenantProvisioningService::provision()` to handle `tenants.slug`/`subdomain` `23505`. |
| **Q6** | Can a payment bind to the wrong Tenant? | `PASS WITH NOTES` | Added `LOWER(owner_email)` + `slug`/`subdomain` collision checks at **checkout initiation** AND strict integer/digit-string check on Paymob `obj.order.id`. |
| **Q7** | Can payment succeed without updating subscription? | `PASS WITH NOTES` | Post-rollback Redis-deduped inquiry job on `503`; added `billing:replay-event {event_id}` command; added `tenants.billing_period` column (fixing missing-column assumption); update checkout status alongside event on `needs_reconciliation`. |
| **Q8** | Can subscription update without confirmed payment? | `PASS WITH NOTES` | Base branch note added (`556fe76` required for `changePlan()` fix); `$0` invoice policy documented; `PlatformInvoiceController::update()` noted for audit tightening. |
| **Q9** | Are Paymob & Stripe strictly isolated? | **`PASS`** | Fully isolated verifiers, normalizers, signature rules, and `config/services.php` blocks. |
| **Q10** | Can recovery run without double-charging? | `PASS WITH NOTES` | Explicitly noted Paymob `Create Intention API` lacks outbound idempotency key → Inquiry by `special_reference` MUST precede any re-attempt; apply identical status/amount/currency/`integration_id` checks on HTTPS Inquiry responses. |
| **Q11** | Are all 6 blockers (`B-1.1`..`B-1.6`) resolved? | **`PASS`** | All 6 mapped and resolved; added concurrency test for simultaneous `checkout.session.completed` + `invoice.paid` and duplicate `store_slug`. |
| **Q12** | Conflict with Architecture or `AGENTS.md`? | `PASS WITH NOTES` | Added `public $withinTransaction = false;` for `CREATE UNIQUE INDEX CONCURRENTLY`, switched `CHAR(3)` → `VARCHAR(3)`, currency-aware `amount_cents` backfill, removed contradictory `onboarding_payload` encryption phrasing, noted `556fe76` base branch. |

## 3. Finding-by-Finding Disposition Table

| # | Severity | Finding | Disposition | Files Updated |
|---:|---|---|---|---|
| 1 | **Critical** | Stripe `checkout.session.completed` vs `invoice.paid` dual-event double-invoicing on first subscription charge | **Resolved** — canonical `stripe:{invoice_id}:invoice_paid` + prefer `invoice.id` + new concurrency test | `ADR-0034`, `DATA-MODEL-PROPOSAL.md`, `WEBHOOK-FLOW.md`, `PAYMOB-STRIPE-COMPATIBILITY.md`, `TEST-STRATEGY.md` |
| 2 | **High** | Undefined Paymob `business_key` & contradiction with `txn:{obj.id}:{state}` | **Resolved** — full `business_key` matrix added (`NULL` for non-billable, `:paid` per order, `:refunded`/`:voided` per txn) | `ADR-0034`, `DATA-MODEL-PROPOSAL.md`, `WEBHOOK-FLOW.md`, `PAYMOB-STRIPE-COMPATIBILITY.md` |
| 3 | **High** | Missing refund/void/dispute entitlement revocation & `charge.refunded` correlation | **Resolved** — correlate `charge.invoice` → `payment_intent` → `needs_reconciliation`; revoke/suspend on full refund/void/dispute | `ADR-0034`, `WEBHOOK-FLOW.md`, `IMPLEMENTATION-PLAN.md` |
| 4 | **High** | Onboarding `store_slug`/`subdomain`/`owner_email` case-sensitivity & `23505` retry loop | **Resolved** — pre-validate at checkout + `LOWER(owner_email)` + `SAVEPOINT` → `needs_reconciliation` | `ADR-0034`, `DATA-MODEL-PROPOSAL.md`, `WEBHOOK-FLOW.md`, `IMPLEMENTATION-PLAN.md`, `TEST-STRATEGY.md` |
| 5 | **High** | Missing `tenants.billing_period`, `lines.data[0]` hazard, `$0`/proration policy, Stripe `2025-03-31.basil` | **Resolved** — added `tenants.billing_period`, charge-line selector, `$0`/proration rules, `parent.subscription_details.subscription` fallback | `ADR-0034`, `DATA-MODEL-PROPOSAL.md`, `WEBHOOK-FLOW.md`, `PAYMOB-STRIPE-COMPATIBILITY.md` |
| 6 | **Medium** | Blind `ROUND(amount * 100)` backfill vs 0/3-decimal currencies | **Resolved** — currency-aware PHP backfill + `DECIMAL(12,3)` note for 3-decimal currencies | `ADR-0034`, `DATA-MODEL-PROPOSAL.md`, `IMPLEMENTATION-PLAN.md` |
| 7 | **Medium** | Missing `public $withinTransaction = false;` for PG `CONCURRENTLY` indexes | **Resolved** | `ADR-0034`, `DATA-MODEL-PROPOSAL.md`, `IMPLEMENTATION-PLAN.md` |
| 8 | **Medium** | `PlatformInvoiceController` manual/webhook collision & `tenant_id` reassignment | **Resolved** — added to PR 2 scope & Security Controls | `ADR-0034`, `IMPLEMENTATION-PLAN.md` |
| 9 | **Medium** | Operational edge cases (post-rollback Redis job, `billing:replay-event`, checkout status sync, targetless `ON CONFLICT`) | **Resolved** | `ADR-0034`, `DATA-MODEL-PROPOSAL.md`, `WEBHOOK-FLOW.md`, `FAILURE-RECOVERY.md`, `IMPLEMENTATION-PLAN.md` |
| 10 | **Medium** | Paymob fail-closed `integration_id` allowlist, `?hmac[]=`, non-scalar 20 fields, Inquiry parity | **Resolved** | `ADR-0034`, `PAYMOB-STRIPE-COMPATIBILITY.md`, `WEBHOOK-FLOW.md`, `FAILURE-RECOVERY.md` |
| 11 | **Low** | Base-branch dependency (`556fe76` vs `main` `90753df`) | **Resolved** — explicitly documented in `IMPLEMENTATION-PLAN.md` | `IMPLEMENTATION-PLAN.md` |
| 12 | **Low** | Minor doc hygiene (`VARCHAR(3)`, `onboarding_payload`, hex regex, `AnalyticsController` path) | **Resolved** | `ADR-0034`, `DATA-MODEL-PROPOSAL.md`, `WEBHOOK-FLOW.md`, `PAYMOB-STRIPE-COMPATIBILITY.md` |
