# ADR-0034 Rev 2.1 Focused Independent Verification (`MO7I-SEC-007`)

> **Phase:** 8.6.3 — Fresh Independent Adversarial Verification of Rev 2.1 Surgical Changes (`ADR34-DR-001`..`007`)
> **Target ADR:** [`docs/adr/0034-billing-webhook-security.md`](../../../docs/adr/0034-billing-webhook-security.md) (**Rev 2.1**)
> **Final Decision:** **`APPROVED WITH CONDITIONS`**
> **Governance Notice:** This verification does **NOT** constitute Owner Approval or Implementation Authorization. `ADR-0034` remains `Status: Proposed`, `Owner Approval: Pending`, `Implementation Authorization: Not Granted`. Only this file (`REV-2.1-INDEPENDENT-VERIFICATION.md`) was created; zero tracked code, migrations, tests, configs, or existing audit docs were modified.

---

## 1. Reviewer Identity & Independence

| Field | Value |
|---|---|
| **Role** | Fresh Independent Senior Security Architect, Payment Systems Auditor, and PostgreSQL Reviewer |
| **Did you participate in writing ADR-0034?** | **NO** |
| **Did you participate in modifying Rev 2 or Rev 2.1?** | **NO** |
| **Prior Reviewer Separation** | NOT `2abc82f83d94247ce7388cdb264fa1b0` (Phase 8.6), NOT `022cf672a7379a8bc1a67e374638ac30` (Phase 8.6.1), and NOT `bd04ac83739e42f1701e0636a5ae47f5` (Phase 8.6.2 Delta Review). Invoked as a brand-new isolated subagent context. |
| **Caller / Parent Session ID** | `d038cfa7-de49-48aa-bf71-535563457211` |
| **Subagent `conversationId`** | Recorded by the harness in the caller's transcript/final response *(not fabricated here)*. |
| **Verification Timestamp (UTC)** | `2027-01-01T11:51:55Z` (start check: `2027-01-01T11:49:44Z`, via `date -u +"%Y-%m-%dT%H:%M:%SZ"`) |
| **Repository State Verified** | `HEAD` (`main`): `90753df47a4f7a25236c302076c2172f57a343ca` · `556fe76`: `556fe76c5cdd64909fe54403866742c601b32ce9` · `origin/main` (`6198e4c`): `6198e4c470839b34ee7d4d94d0bd133d8a5b14ad` |
| **Protected File Check** | `git diff 6198e4c..HEAD -- apps/backend/app/Http/Controllers/Api/BillingWebhookController.php` is **empty** (byte-for-byte untouched). |
| **Working Tree at Start** | `git status -s`: `?? docs/adr/0034-billing-webhook-security.md`, `?? security-audit/`. `git diff --stat`: **empty** (0 tracked edits). |
| **Write Boundary** | Strict read-only across repository; ONLY created `security-audit/remediation/billing-adr/REV-2.1-INDEPENDENT-VERIFICATION.md`. |

### Complete List of Files Inspected
**ADR & Audit Package (`docs/adr/`, `security-audit/remediation/billing-adr/`):**
- `docs/adr/0034-billing-webhook-security.md` (full, 493 lines)
- `security-audit/remediation/billing-adr/REVISION-AND-DELTA-REPORT.md` (full)
- `security-audit/remediation/billing-adr/DELTA-REVIEW.md` (full)
- `security-audit/remediation/billing-adr/REVISION-LOG.md` (full)
- `security-audit/remediation/billing-adr/DATA-MODEL-PROPOSAL.md` (full)
- `security-audit/remediation/billing-adr/WEBHOOK-FLOW.md` (full)
- `security-audit/remediation/billing-adr/PAYMOB-STRIPE-COMPATIBILITY.md` (full)
- `security-audit/remediation/billing-adr/FAILURE-RECOVERY.md` (full)
- `security-audit/remediation/billing-adr/TEST-STRATEGY.md` (full)
- `security-audit/remediation/billing-adr/IMPLEMENTATION-PLAN.md` (full)
- `security-audit/remediation/billing-adr/ARCHITECTURE-ANALYSIS.md` (full)
- `security-audit/remediation/billing-adr/FINAL-APPROVAL-REVIEW.md` (lines 1–368 read; primary reference for Rev 1 findings)

**Real Repository Source Code & Migrations (Read-Only):**
- `AGENTS.md` (lines 115–160, verifying `L133` protected path rule)
- `apps/backend/app/Http/Controllers/Api/BillingWebhookController.php` (lines 1–120 read + `git diff 6198e4c..HEAD` empty)
- `apps/backend/app/Http/Controllers/Api/StoreSettingsController.php` (both `HEAD @ 90753df` lines 230–310 and `git show 556fe76:...` lines 220–370)
- `apps/backend/app/Services/TenantProvisioningService.php` (lines 1–90, 140–219, 220–285)
- `apps/backend/app/Models/SystemSetting.php` (full)
- `apps/backend/app/Http/Middleware/IdentifyTenant.php` (HEAD lines 1–280 + `git show 556fe76:...` `RESERVED_SUBDOMAINS` grep)
- `apps/backend/app/Console/Commands/CheckTenantSubscriptions.php` (full)
- `apps/backend/app/Http/Controllers/TenantController.php` (lines 190–298)
- `apps/backend/app/Http/Controllers/Api/SuperAdmin/PlatformInvoiceController.php` (full)
- `apps/backend/app/Http/Controllers/Api/PasswordResetController.php` (lines 1–80)
- `apps/backend/app/Http/Controllers/Api/SignupController.php` (lines 15–55)
- `apps/backend/app/Support/CurrencyHelper.php` (lines 1–60)
- `apps/backend/app/Services/AuditLogService.php` (full)
- `apps/backend/bootstrap/app.php` (full)
- `apps/backend/config/services.php` (full)
- `apps/backend/routes/api.php` (lines 149–165)
- `apps/backend/routes/console.php` (full)
- `apps/backend/app/Jobs/` (directory listing confirming `SendOnboardingInvitationJob.php` does **not** exist yet)
- `apps/backend/database/migrations/2026_11_24_220001_create_platform_invoices_table.php` (full)
- `apps/backend/database/migrations/2026_09_24_000001_add_billing_and_provisioning_to_tenants_table.php` (full)
- `apps/backend/database/migrations/2026_06_07_200025_create_subscription_plans_table.php` (full)
- `apps/backend/database/migrations/0001_01_01_000000_create_users_table.php` (lines 1–45)
- `apps/backend/tests/Feature/BillingWebhookTest.php` (full)
- Repository-wide `git grep` on `subscription_status`, `is_active`, `KillSwitch`, `platform_invoice`, and `'canceled'`/`canceled` across active Rev 2.1 docs.

**Out of Scope / Not Executed:** No PHPUnit, PostgreSQL, Redis, Gotenberg, Composer, branch switches, commits, live Stripe/Paymob calls, or staging/prod access.

---

## 2. Review Scope

This focused adversarial audit verifies:
1. All **7 Rev 2 → Rev 2.1 surgical edits** (`ADR34-DR-001`..`007`) against real code, migrations, `556fe76`, and live official Paymob/Stripe/PostgreSQL docs.
2. Whether any surgical edit introduced new security, DDL, concurrency, lifecycle, or cross-document regressions.
3. **10 composite cross-delta scenarios** combining multiple fixes simultaneously.
4. Governance invariants (`Proposed` / `Pending` / `Not Granted`, `556fe76` base-branch gate, untouched `BillingWebhookController.php`, British `'cancelled'` vs Stripe `'canceled'`, test counts `28` + `10`).

---

## 3. Rev 2 vs Rev 2.1 Changes

| Delta ID | Original Rev 2 Problem | Rev 2.1 Change Introduced | Why Needed | Fixes Original Defect? | New Defect / Residual Gap? | Cross-Doc Consistency |
|---|---|---|---|---|---|---|
| `ADR34-DR-001` | `billing:prune-checkouts` nulled `owner_email_lower`/`store_slug_lower`/`onboarding_payload`, violating `pending_platform_checkouts` `CHECK` (`23514`) | Added `pii_redacted_at TIMESTAMPTZ NULL`; updated `CHECK` to allow `NULL` onboarding PII when `pii_redacted_at IS NOT NULL AND status IN ('expired','cancelled','failed','fulfilled')` | Prevents daily cron crash (`PG 23514`) | **Yes** | Minor edge cases: post-redaction late payment / `--allow-expired` replay guard, `WHERE pii_redacted_at IS NULL` + `FOR UPDATE SKIP LOCKED`, partial-null `CHECK` looseness (`ADR34-V21-003`) | Consistent across `ADR-0034`, `DATA-MODEL-PROPOSAL.md`, `FAILURE-RECOVERY.md`, `IMPLEMENTATION-PLAN.md`, `TEST-STRATEGY.md` |
| `ADR34-DR-002` | Paymob child refund trusted unsigned `is_refund` & omitted `success`/`pending`/`error_occured` + shared inquiry dedup | Required `has_parent_transaction=true && is_capture=false && is_auth=false && success=true && pending=false && error_occured=false` + HTTPS `GET /api/acceptance/transactions/{obj.id}` + shared `paymob:txn:{obj.id}:refund`; child void checks `success/!pending/!error_occured` | Prevents spoofed capture→refund & failed refund suspension | **Yes** (spoofing closed) | Missing explicit API-response field matching (`is_refund`/`order.id`/`parent_transaction`/`amount_cents`/`currency`/`integration_id`), `Bearer` header consistency, `401`/`429`/`5xx`/no-redirect contract, and **explicit no-HTTP-inside-DB-lock rule** (`ADR34-V21-002`) | Consistent on core predicate; `WEBHOOK-FLOW.md:74` & `ADR-0034:338` omit `Bearer` wording present in `PAYMOB-STRIPE-COMPATIBILITY.md:68` |
| `ADR34-DR-003` | Stripe monotonic `GREATEST` couldn't unwind `pending`→`failed`/`canceled` and didn't forbid single `$refund->amount` | Only `status === 'succeeded'` refunds count; recompute cumulative succeeded total via `GET /v1/refunds?charge={ch_id}` (or verified charge sum) on `refund.created`/`updated` (`succeeded`\|`failed`\|`canceled`\|`pending`\|`requires_action`) | Allows unwinding failed/canceled refunds & avoids partial-refund undercount | **Partially** | **Confirmed gaps:** omits `GET /v1/refunds` **pagination** (`limit=100`, `has_more`, `starting_after`; Stripe default is `10`!), omits **`refund.failed`** event (`2024-10-28.acacia`), omits **no-HTTP-inside-DB-lock** / `503` failure rule, and `charge.refunded` key can collide on `0→5000→0→5000` flap (`ADR34-V21-001`) | Consistent across docs, but all repeat the unpaginated `GET /v1/refunds?charge={ch_id}` phrasing and omit `refund.failed` |
| `ADR34-DR-004` | Stale-refund guard failed on `NULL` `period_end`/unbackfilled `last_paid_period_end`; manual admin suspend left `dispute:*` `suspended_reason` | Backfill `tenants.last_paid_period_end` (`MAX(period_end)` of paid invoices, fallback `subscription_expires_at`); `NULL` `period_end` current iff no newer non-refunded `status='paid'` invoice; `TenantController::update()` sets `'admin_manual'`; `CheckTenantSubscriptions` sets `'grace_expired'` | Prevents skipped revocation on legacy/manual invoices & auto-unsuspend of admin-banned tenants | **Yes** (core fix) | Real code miss: `PlatformInvoiceController::recordManualPayment()` must also advance `last_paid_period_end` & clear `suspended_reason`; `TenantController::update()` `'cancelled'` & manual reactivation clear unspecified; `trialing` fallback caveat; `IMPLEMENTATION-PLAN.md:42` self-contradictory phrasing (`ADR34-V21-004`) | Minor contradiction in `IMPLEMENTATION-PLAN.md:42` wording; `recordManualPayment()` not updated |
| `ADR34-DR-005` | Stripe expire under `tenants FOR UPDATE`; single-col onboarding sweep; conflict `SELECT` order; `MISSING_CHECKOUT` race | Mark `'cancelled'` locally, commit, expire via `DB::afterCommit` / job; sweep both `owner_email_lower` & `store_slug_lower`; `ORDER BY (provider_event_id = ?) DESC LIMIT 1`; `ON CONFLICT DO NOTHING` on `MISSING_CHECKOUT` | Avoids HTTP under row lock, stale onboarding blocks, and conflict ambiguity | **Yes** | Ambiguous `DB::afterCommit` closure vs durable queued job (+ Stripe `400` on non-`open` session), unchecked `ON CONFLICT DO NOTHING` affected rows before P1 alert, sweep lock ordering (`ADR34-V21-005`) | Consistent across `ADR-0034`, `WEBHOOK-FLOW.md`, `IMPLEMENTATION-PLAN.md`, `TEST-STRATEGY.md` |
| `ADR34-DR-006` | Raw setup token risked entering queue payloads; non-atomic consumption | Generate 256-bit CSPRNG token inside `SendOnboardingInvitationJob::handle()`; persist SHA-256 `token_hash`; consume via atomic `UPDATE ... WHERE used_at IS NULL AND expires_at > now()` | Prevents token leak in Redis/`jobs`/`failed_jobs` & replay | **Yes** | Retry creates multiple valid tokens unless prior unused tokens are invalidated; atomic `UPDATE` should bind `email_lower` and run inside `DB::transaction()` with password update + `$affected === 1` (`ADR34-V21-006`) | Consistent across docs; `SendOnboardingInvitationJob.php` confirmed absent on disk |
| `ADR34-DR-007` | Missing `REVISION-AND-DELTA-REPORT.md`; Stripe URL typo (`adds-`); `invoice.paid` field vs event; `amount_paid` off-Stripe note; `changePlan()` `amount_cents IS NULL` | Created `REVISION-AND-DELTA-REPORT.md`; fixed URL to `add-`; clarified `invoice.paid` boolean vs event & `amount_paid`; specified `CurrencyAmount` fallback or fail-closed `402` | Removes doc drift & closes `amount_cents IS NULL` edge case | **Yes** | Minor header labels still say `(Rev 2)` / pre-delta gate text; tighten `amount_cents IS NULL` rule & do **not** reuse `CurrencyHelper::resolveCode()` (silently defaults unknown codes to `'SAR'`); `PAYMOB-STRIPE-COMPATIBILITY.md:20` says `'active'` vs `'active','trialing'` (`ADR34-V21-007`) | `ARCHITECTURE-ANALYSIS.md:38` link now resolves; live Stripe URLs verified HTTP 200 |

---

## 4. DR-001 Verification — PostgreSQL PII Redaction & `CHECK` (`pending_platform_checkouts`)

Exact `CHECK` constraint audited (`DATA-MODEL-PROPOSAL.md:44-59`, `ADR-0034:176-182`):
```sql
CHECK (
    (purpose = 'onboarding' AND tenant_id IS NULL AND (
        (pii_redacted_at IS NULL AND onboarding_payload IS NOT NULL AND owner_email_lower IS NOT NULL AND store_slug_lower IS NOT NULL)
        OR (pii_redacted_at IS NOT NULL AND status IN ('expired', 'cancelled', 'failed', 'fulfilled'))
    ))
    OR (purpose IN ('upgrade', 'renewal') AND tenant_id IS NOT NULL)
)
```

### All 8 State Traces
| # | State | Satisfies `CHECK`? | Result / Subtle Edge Case |
|---:|---|---|---|
| 1 | New onboarding (`tenant_id=NULL`, `pii_redacted_at=NULL`, all 3 PII cols non-null, `status='initiated'`) | **YES** | Clean insert. |
| 2 | Upgrade/renewal (`tenant_id NOT NULL`) | **YES** | Clean. Minor: `CHECK` does not forbid `onboarding_payload IS NOT NULL` or `pii_redacted_at IS NOT NULL` on upgrade/renewal rows (harmless). |
| 3 | Expired onboarding with PII (`status='expired'`, `pii_redacted_at=NULL`, 3 PII cols non-null) | **YES** | Valid until 30d retention elapses. |
| 4 | Redacted onboarding (`status IN ('expired','cancelled','failed','fulfilled')`, `pii_redacted_at=now()`, 3 PII cols `NULL`) | **YES** | **Fixes `DELTA-REVIEW.md` PG `23514` crash!** |
| 5 | Expired checkout with tenant deleted | **BLOCKED (as intended)** | `tenant_id` FK is `ON DELETE RESTRICT` + `TenantController::destroy()` returns `409 TENANT_HAS_BILLING_RECORDS`. For onboarding, `tenant_id` is already `NULL`. |
| 6 | **Late payment / replay AFTER PII redaction** (`onboarding_payload=NULL`, `owner_email_lower=NULL`, `store_slug_lower=NULL`) | **RISK (`ADR34-V21-003`)** | Rev 2.1 does **not** explicitly mandate checking `pii_redacted_at IS NOT NULL` / `onboarding_payload IS NULL` in fulfillment or `billing:replay-event --allow-expired`! Worse, current `TenantProvisioningService.php:45` falls back to `"owner-{$slug}@mo7i.local"` when `owner_email` is absent — risking provisioning a tenant with synthetic placeholder email or throwing `TypeError` on null! |
| 7 | Running `billing:prune-checkouts` twice (idempotency) | **CONDITIONAL** | Safe against `CHECK`, but must filter `WHERE pii_redacted_at IS NULL` so re-runs don't overwrite the original redaction audit timestamp. |
| 8 | Crash mid-redaction / concurrent webhook during prune | **CONDITIONAL** | Single-row `UPDATE` is atomic in PG, so partial row corruption cannot happen. However, without **`FOR UPDATE SKIP LOCKED`** + re-checking `status IN ('expired','cancelled','failed','fulfilled')`, a batch update could race against a late webhook transitioning an `expired` row to `needs_reconciliation`. |

### Additional Subtle Checks
- **`status = 'needs_reconciliation'`:** Properly **excluded** from redaction `CHECK` clause — unresolved disputes keep PII until resolved to a terminal state.
- **Partial `pii_redacted_at`:** `CHECK` allows `pii_redacted_at IS NOT NULL` while `onboarding_payload` is still non-null (soft check). Tightening to also require `AND onboarding_payload IS NULL AND owner_email_lower IS NULL AND store_slug_lower IS NULL` makes redaction structurally enforced by PG.
- **Upgrade → onboarding drift:** Prevented because `purpose IN ('upgrade','renewal')` always requires `tenant_id IS NOT NULL` and FK is `ON DELETE RESTRICT`.
- **`fulfilled` retention:** `fulfilled_tenant_id` and `fulfilled_invoice_id` sit outside the `CHECK` and survive 90d PII redaction.
- **PG `NULL` semantics:** Verified against PostgreSQL `ddl-constraints.html`: `CHECK` succeeds on `TRUE` or `NULL`. Here `purpose` and `status` are `NOT NULL`, and `pii_redacted_at IS NULL` / `IS NOT NULL` are strictly boolean (never `NULL`), so no accidental `UNKNOWN` bypass exists for `onboarding` rows!

**Verdict for `DR-001`:** **`VERIFIED WITH CONDITIONS`** *(see `ADR34-V21-003`)*.

---

## 5. DR-002 Verification — Paymob Child Refund Verification

Rev 2.1 predicate (`WEBHOOK-FLOW.md:74`, `ADR-0034:338`, `PAYMOB-STRIPE-COMPATIBILITY.md:61`):
`has_parent_transaction === true && is_capture === false && is_auth === false && success === true && pending === false && error_occured === false` + HTTPS `GET /api/acceptance/transactions/{obj.id}` (`auth_token`) + shared `paymob:txn:{obj.id}:refund`.

### Adversarial Checks
1. **Unsigned flag spoofing:** Core attack from `DELTA-REVIEW.md` (injecting unsigned `is_refund: true` onto a valid `Auth → Capture` child callback) is **CLOSED** because `is_capture === false && is_auth === false` rejects captures/auths AND server-side HTTPS lookup verifies authoritative state.
2. **Auth header clarity (`PAYMOB-STRIPE-COMPATIBILITY.md:68` vs `WEBHOOK-FLOW.md:74`):** Official Paymob docs distinguish `Authorization: Bearer <auth_token>` (for `GET /api/acceptance/...`) from `Authorization: Token <secret_key>` (for Intention/Refund/Void). `WEBHOOK-FLOW.md:74` and `ADR-0034:338` just say *"using `auth_token`"* without explicitly specifying `Bearer` — tighten for consistency.
3. **Missing API-response field verification matrix (`ADR34-V21-002`):** Rev 2.1 does not enumerate exact fields to assert on the `GET /api/acceptance/transactions/{obj.id}` JSON response. Must explicitly check:
   - `api.is_refund === true` (or `api.is_void === true` for void — confirm `is_void` vs `is_voided` on child voids in sandbox!)
   - `api.is_capture === false && api.is_auth === false`
   - `api.success === true && api.pending === false && api.error_occured === false`
   - `(string) api.order.id === (string) webhook.obj.order.id === (string) invoice.paymob_order_id`
   - `(string) api.parent_transaction === (string) invoice.paymob_transaction_id` *(note: for Auth→Capture orders, store the **capture** child txn ID as `invoice.paymob_transaction_id`, not the auth ID!)*
   - `(int) api.amount_cents === (int) webhook.obj.amount_cents`
   - `strtoupper(api.currency) === strtoupper(invoice.currency)`
   - `api.integration_id ∈ config('services.paymob.allowed_integration_ids')`
4. **Outbound HTTPS inside DB TX (`ADR34-V21-002`):** `WEBHOOK-FLOW.md` §4 (`L118-174`) does not show where `GET /api/acceptance/transactions/{obj.id}` runs. Running it inside `DB::transaction()` holds `processed_webhook_events`, `tenants`, and `platform_invoices` `FOR UPDATE` locks across external network I/O (pool exhaustion + deadlock risk!). Must explicitly execute **outside** `DB::transaction()` before locking.
5. **`401` / `429` / `5xx` / timeout & SSRF:** Auth tokens expire after **1 hour** (confirmed in official Paymob docs; 45m Redis cache can still hit clock-skew `401` or revocation). Spec must define: on `401`, evict cached `auth_token` and refresh **once**; on `429`/`5xx`/timeout, return **`503 RETRY_LATER`** (never `200 rejected`/`ignored`); enforce **`Http::withoutRedirecting()`** + HTTPS-only + strict `PAYMOB_BASE_URL` host allowlist (already documented in `PAYMOB-STRIPE-COMPATIBILITY.md:69`).
6. **Shared dedup (`paymob:txn:{obj.id}:refund`):** Properly distinct from `paymob:order:{order_id}:paid`. If parent-first inquiry discovers child `txn_999` and processes `paymob:txn:999:refund`, and webhook for `txn_999` arrives concurrently or later, `business_key` dedup triggers `BKEY_ALREADY_PROCESSED` with zero double-add. Also add an over-refund sanity guard/alert if `refunded_amount_cents + child.amount_cents > invoice.amount_cents`.
7. **Paymob standalone `By Transaction ID` doc note:** Public search confirms Paymob's portal references `GET By Transaction ID` and external OpenAPI/SDKs confirm `GET /api/acceptance/transactions/{id}` with `Authorization: Bearer <auth_token>`, though the standalone Paymob page was not directly indexed — exact field parity (`is_void` vs `is_voided` on child voids) remains an **`ADR34-R2-015` sandbox smoke-test item**.

**Verdict for `DR-002`:** **`VERIFIED WITH CONDITIONS`** *(core spoofing bug closed; harden API field matrix, outside-TX HTTP, `401`/`5xx`/no-redirect, and capture `paymob_transaction_id` — `ADR34-V21-002`)*.

---

## 6. DR-003 Verification — Stripe Cumulative Refund Calculation

Rev 2.1 requires `status === 'succeeded'` only, recomputing cumulative succeeded total via `GET /v1/refunds?charge={ch_id}` on `refund.created`/`refund.updated` (`succeeded`\|`failed`\|`canceled`\|`pending`\|`requires_action`) and `charge.refunded`.

### Confirmed Gaps (`ADR34-V21-001`)
1. **MISSING PAGINATION (`GET /v1/refunds?charge={ch_id}`):** Verified directly against `docs.stripe.com/api/refunds/list`: Stripe's `limit` parameter **defaults to `10`** (max `100`) and uses cursor pagination (`has_more`, `starting_after`). Rev 2.1 explicitly required pagination for `GET /v1/invoice_payments` (`PAYMOB-STRIPE-COMPATIBILITY.md:82`), yet **completely omits pagination** on `GET /v1/refunds?charge={ch_id}` across `ADR-0034:209,337`, `WEBHOOK-FLOW.md:101`, `PAYMOB-STRIPE-COMPATIBILITY.md:88`, and `FAILURE-RECOVERY.md:18`! On any charge with >10 refund records (e.g., partial refunds + failed/canceled attempts), summing page 1 silently truncates `refunded_amount_cents` and can fail to suspend a fully refunded tenant!
2. **MISSING `refund.failed` EVENT:** Verified directly on `docs.stripe.com/changelog/acacia/2024-10-28/refund-webhook-update` (HTTP 200) and `docs.stripe.com/testing`: Stripe emits **three** refund events — `refund.created`, `refund.updated`, and **`refund.failed`** (including asynchronous `succeeded → failed` reversals!). Rev 2.1 only lists `refund.created` and `refund.updated`. Missing `refund.failed` leaves a failed async refund stuck as refunded/suspended!
3. **Outbound HTTP inside DB TX & failure mode:** Rev 2.1 does not explicitly mandate running `GET /v1/refunds?charge={ch_id}` **outside** `DB::transaction()` (before acquiring `tenants` / `platform_invoices` `FOR UPDATE` locks) and returning **`503 RETRY_LATER`** on timeout/429/5xx/truncated pagination (never committing `0` or a partial page sum!).
4. **`charge.refunded` `business_key` flap collision:** `stripe:charge:{ch_id}:refunded_total:{amount_refunded_cents}` collides if a charge transitions `0 → 5000 (succeeded) → 0 (failed)` → `5000 (retried refund succeeds)`. The second `charge.refunded` with `amount_refunded_cents=5000` hits `BKEY_ALREADY_PROCESSED`. *(Mitigated when `refund.created`/`updated` for `re_2` also arrives — still worth documenting so `charge.refunded` isn't relied upon alone for transitions.)*
5. **Upper-bound sanity check:** Cap/alert if computed cumulative succeeded total exceeds `invoice.amount_cents` (data integrity anomaly) and confirm correlation validates charge matches the local invoice's `stripe_charge_id` / `stripe_payment_intent_id` / `invoice_payments`.
6. **Out-of-order `refund.updated` (`succeeded` vs `failed`):** Live recomputation from paginated `GET /v1/refunds?charge={ch_id}` **correctly solves** out-of-order event delivery once pagination + outside-TX execution + `503` on API error are mandated.

**Verdict for `DR-003`:** **`CHANGES REQUIRED`** *(pagination omission + missing `refund.failed` + outside-TX/503 rule must be added to Rev 2.1 before implementation — `ADR34-V21-001`)*.

---

## 7. DR-004 Verification — Subscription Entitlements, `last_paid_period_end` Backfill & `admin_manual`

### Real Code Verification
- `TenantController::update()` (`L191-257`): Currently validates `is_active` and `subscription_status` (British `'cancelled'`) and does **not** touch `suspended_reason`.
- Repository-wide `git grep subscription_status apps/backend/app/`: Confirmed the **only** writers are `CheckTenantSubscriptions.php`, `BillingWebhookController.php`, `PlatformInvoiceController.php`, `SignupController.php`, and `TenantProvisioningService.php`. `KillSwitchController` toggles `kill_switches.is_active`, NOT `tenants.is_active`.
- **`PlatformInvoiceController::recordManualPayment()` (`L190-196`):** Real code sets `is_active=true`, `subscription_status='active'`, `grace_period_expires_at=null`, `subscription_expires_at=$newExpiresAt`, **but does NOT advance `last_paid_period_end` or clear `suspended_reason`!** Rev 2.1 did not instruct updating those two columns in `recordManualPayment()` (`ADR34-V21-004`).

### All 12 Lifecycle Cases Evaluated
| # | Lifecycle Case | Rev 2.1 Behavior | Verdict |
|---:|---|---|---|
| 1 | Legacy tenant with `last_paid_period_end` backfilled from paid invoices | `MAX(period_end) WHERE status = 'paid'` (ignores `refunded`/`void`!) | **PASS** |
| 2 | `trialing` tenant with zero paid invoices during backfill | Fallback `subscription_expires_at` sets `last_paid_period_end = trial_end` → could falsely suppress a later `invoice.payment_failed` with `period_end <= trial_end`! | **CONDITIONAL** *(exclude `trialing` from fallback or document)* |
| 3 | Manual/one-time invoice with `period_end = NULL`, no newer paid invoice | Treated as current → full refund revokes access (`ADR34-DR-004` works!) | **PASS** |
| 4 | Old `period_end = NULL` invoice paid BEFORE newer Month 2 paid invoice | Treated as stale → only updates ledger + P1 alert. **Gap:** `"newer"` tie-breaker column (`COALESCE(paid_at, created_at), id`) is undefined! | **CONDITIONAL** |
| 5 | Month 1 paid invoice refunded after Month 2 paid renewal | `invoice.period_end < last_paid_period_end` → stale refund ignored for revocation! | **PASS** |
| 6 | **Manual renewal via `PlatformInvoiceController::recordManualPayment()` followed by refund on prior gateway invoice** | **`recordManualPayment()` does NOT advance `last_paid_period_end` or clear `suspended_reason`!** Prior gateway invoice could falsely suspend a manually renewed tenant! | **GAP (`ADR34-V21-004`)** |
| 7 | Admin suspends disputed tenant (`is_active=false` or `subscription_status='suspended'`) via `TenantController::update()` | Sets `suspended_reason = 'admin_manual'` → won dispute will NOT auto-reactivate! | **PASS** |
| 8 | Admin sets `subscription_status='cancelled'` via `TenantController::update()` | Rev 2.1 only lists `is_active=false` or `subscription_status='suspended'` — must also cover `'cancelled'` (+ `is_active=false`, `grace_period_expires_at=null`)! | **CONDITIONAL** |
| 9 | Admin manually reactivates tenant (`is_active=true`, `subscription_status='active'`) via `TenantController::update()` | Rev 2.1 does **not** mandate clearing `suspended_reason = null` (or `grace_period_expires_at = null`). Left stale, future logic/ops misreads `'admin_manual'`. | **CONDITIONAL** |
| 10 | Dispute grace period (`3d`) expires via `CheckTenantSubscriptions` before `charge.dispute.closed` (`won`) | `IMPLEMENTATION-PLAN.md:42` contains self-contradictory phrasing (*"preserving `'dispute:*'` only if not overwritten — explicitly `'grace_expired'` blocks auto-restore"*). Intended behavior (overwrite to `'grace_expired'`, block auto-restore) is safe/consistent with `ADR-0034:334` + `ADR34-DR-004`, just clean up wording (and note business confirmation for yearly plans where `subscription_expires_at > now()`). | **CONDITIONAL** |
| 11 | `charge.dispute.closed` (`won`) while `suspended_reason === 'dispute:dp_1'` and `subscription_expires_at > now()` | Restores `active`, `is_active = true`, clears `suspended_reason` and `grace_period_expires_at`. | **PASS** |
| 12 | `charge.dispute.closed` (`lost`) on current invoice | Suspends (`is_active = false`, `subscription_status = 'suspended'`, `grace_period_expires_at = null`, `suspended_reason = 'dispute_lost:{dp_id}'`). | **PASS** |

**Verdict for `DR-004`:** **`VERIFIED WITH CONDITIONS`** *(see `ADR34-V21-004`)*.

---

## 8. DR-005 Verification — `DB::afterCommit`, Conflict Ordering & `MISSING_CHECKOUT`

1. **Stripe session expire (`DB::afterCommit` / job):** Rev 2.1 writes *"via `DB::afterCommit` / job"*, leaving ambiguity. An inline `DB::afterCommit` closure drops the expire call permanently on HTTP timeout/5xx/worker crash, risking a dual active recurring Stripe subscription (`SUPERSEDED_CHECKOUT_PAID` blocks local downgrade, NOT Stripe auto-billing!). Mandate a **durable queued job with retry/backoff**, and handle Stripe **`400` (`invalid_request_error`)** gracefully when the session status is already `complete` or `expired` (verified on `docs.stripe.com/api/checkout/sessions/expire`: only `open` sessions can be expired).
2. **Conflict `SELECT` ordering (`ORDER BY (provider_event_id = ?) DESC LIMIT 1 FOR UPDATE`):**
   - **PostgreSQL 18:** Valid (`postgresql.org/docs/current/queries-order.html`: `DESC` uses `>`, so `true` sorts before `false`; `provider_event_id` is `NOT NULL`, avoiding `NULLS FIRST`). Ensures exact `provider_event_id` match takes precedence over a secondary `business_key` collision.
   - **SQLite `>= 3.35.0`:** Valid (`1 > 0` DESC; strip `FOR UPDATE` via driver/Eloquent grammar — Laravel handles this).
3. **`MISSING_CHECKOUT` (`>= 1h`) with `ON CONFLICT DO NOTHING`:**
   - Good: prevents duplicate-key abort if another worker inserted concurrently.
   - Minor gap: must inspect whether insert actually affected `1` row! If `0` rows inserted (e.g., concurrent worker just committed `processed`), do **not** emit a spurious P1 `MISSING_CHECKOUT` alert; inspect existing status and return `200 duplicate` / actual status.
   - Note: if `MISSING_CHECKOUT` retains a non-`NULL` `business_key`, a later distinct `evt_2` hits `BKEY_CONFLICT_NONTERMINAL` (preserved for review — good!). Confirm `billing:replay-event` replays the `MISSING_CHECKOUT` row itself once checkout exists.
4. **Dual-column onboarding sweep deadlock check:** Sweeping expired onboarding rows by both `owner_email_lower` and `store_slug_lower` avoids stale blocks. To prevent deadlock when Request A has `(email1, slug2)` and Request B has `(email2, slug1)`, perform the sweep as a single deterministic `UPDATE ... WHERE id IN (SELECT id ... ORDER BY id FOR UPDATE)` (or sorted advisory locks).

**Verdict for `DR-005`:** **`VERIFIED WITH CONDITIONS`** *(see `ADR34-V21-005`)*.

---

## 9. DR-006 Verification — Onboarding Invitation Token (`SendOnboardingInvitationJob`)

- **Confirmed on disk:** `apps/backend/app/Jobs/SendOnboardingInvitationJob.php` does **not** exist yet (`apps/backend/app/Jobs/` holds only 4 unrelated WhatsApp/WebPush jobs).
- **CSPRNG-in-job hygiene:** **PASS.** Generating the 256-bit token inside `handle()` keeps raw tokens completely out of Redis, `jobs`, and `failed_jobs` payloads.
- **Minor gaps identified (`ADR34-V21-006`):**
  1. **Retry token proliferation:** If mail delivery fails/times out *after* inserting `password_setup_tokens` and Laravel retries the job, a **2nd valid token** is created while token #1 remains valid for 72h (if mail #1 was delivered slowly, the old link still works!). On retry/mint inside `handle()`, delete/invalidate prior unused tokens for `(user_id, tenant_id)` in a short TX before storing the new hash — and skip minting if the user has already set a password (handles at-least-once queue redelivery too!).
  2. **Atomic single-use `UPDATE` transaction & binding:** Must explicitly (a) include `AND email_lower = ?`, (b) wrap `UPDATE password_setup_tokens ...` **and** `User::update(['password' => ...])` inside `DB::transaction()` (so password update failure rolls back `used_at`), and (c) verify `$affected === 1` (`RETURNING user_id, tenant_id` on PG or row-count check).
  3. **UTC consistency:** Explicitly standardize `expires_at` / comparison in UTC (`Carbon::now('UTC')` / PG `TIMESTAMPTZ`).
  4. **Access-log / Referer hygiene:** Since `/setup-password?token=...&email=...` carries a bearer setup token in the URL query string, recommend `Referrer-Policy: no-referrer` on `/setup-password` and query-param redaction for `token` in Nginx/reverse-proxy access logs (beyond `AuditLogService::REDACTED_KEYS`).

**Verdict for `DR-006`:** **`VERIFIED WITH CONDITIONS`** *(see `ADR34-V21-006`)*.

---

## 10. DR-007 Verification — Doc Links, Stripe `2025-03-31.basil`, `amount_cents IS NULL` & `changePlan()`

- **Live-verified Stripe URLs (`2027-01-01`):**
  - `https://docs.stripe.com/changelog/basil/2025-03-31/add-support-for-multiple-partial-payments-on-invoices` → **HTTP 200 OK**. Confirmed directly: removes `payment_intent`, `charge`, `paid` (boolean field), and `paid_out_of_band` from `Invoice`; removes `invoice` from `PaymentIntent` and `Charge`; `invoice.amount_paid` reflects out-of-band payments.
  - `https://docs.stripe.com/changelog/acacia/2024-10-28/refund-webhook-update` → **HTTP 200 OK**. Confirmed directly: emits `refund.created`, `refund.updated`, **and `refund.failed`**.
- **Broken link check:** `ARCHITECTURE-ANALYSIS.md:38` now points to existing `REVISION-AND-DELTA-REPORT.md`.
- **Real `StoreSettingsController::changePlan()` verified:**
  - `HEAD` (`90753df`): **completely unguarded** (`L240-289`) — confirms `556fe76` base-branch gate is real and critical!
  - `556fe76` (`2b138ab`): guarded with float `amount >= requiredAmount - 0.01` and `status = 'paid'` (no `refunded_amount_cents` / `has_open_dispute` check).
- **Remaining documentation / precision nits (`ADR34-V21-007`):**
  1. `ADR-0034:46,145` & `IMPLEMENTATION-PLAN.md:44` allow *"compute via `CurrencyAmount` from `amount` + `currency` or fail closed `402`"* on `amount_cents IS NULL`. Tighten to: compute only when `amount` is a positive exact decimal string matching the known ISO-4217 exponent (`0`/`2`/`3`, no rounding) AND `refunded_amount_cents <= computed_cents`; otherwise **fail closed `402`** (never `(int) null === 0`).
  2. **`CurrencyHelper.php:34` trap:** Real `CurrencyHelper::resolveCode()` silently falls back to `'SAR'` for unknown currency codes! Explicitly prohibit `CurrencyAmount` from falling back via `CurrencyHelper::resolveCode()` — it must throw on unknown ISO-4217 codes.
  3. **Stale `(Rev 2)` headers & pre-delta text:** Headers of 8 supporting docs still say `(Rev 2)` instead of `(Rev 2.1)`; `IMPLEMENTATION-PLAN.md:3` still says *"until fresh independent Delta Review completes cleanly"*; `ADR-0034:15` notes *"not yet independently re-reviewed"* (now superseded by this report).
  4. **`PAYMOB-STRIPE-COMPATIBILITY.md:20` minor mismatch:** Says `subscription.status === 'active'` while elsewhere Rev 2.1 allows `status IN ('active','trialing')`.
  5. **`JOD` test mention:** `TEST-STRATEGY.md:30` and `DATA-MODEL-PROPOSAL.md:309` mention `JOD` (not in `SignupController::ALLOWED_CURRENCIES` or `CurrencyHelper::CURRENCY_MAP` — valid as a 3-decimal ISO test case, clarify it is not an active signup currency).

**Verdict for `DR-007`:** **`VERIFIED WITH CONDITIONS`** *(see `ADR34-V21-007`)*.

---

## 11. Cross-Delta Scenarios (All 10 Composite Scenarios)

| # | Composite Scenario | End-to-End Trace Against Rev 2.1 | Verdict |
|---:|---|---|---|
| 1 | **Paid Checkout + Partial Refund + Full Refund** | Checkout fulfills (`stripe:{in_id}:invoice_paid`, `amount_cents=10000`, `last_paid_period_end=P1`). Partial refund `re_1` (`3000`) updates `refunded_amount_cents=3000`, keeps `paid`, blocks `changePlan()`. Full refund `re_2` (`7000`) recomputes cumulative `10000` → `refunded`, `is_active=false`, `suspended_reason='full_refund:...'`. **Edge case:** Fails silently if `GET /v1/refunds?charge={ch_id}` hits >10 refunds without pagination (`ADR34-V21-001`)! | **CONDITIONAL (`ADR34-V21-001`)** |
| 2 | **Refund + Dispute Concurrently** | Both pre-read `invoice.tenant_id` unlocked → lock `tenants` → lock `platform_invoices` (zero `40P01` deadlock!). Full refund sets `suspended` + `suspended_reason='full_refund:...'`. If dispute `closed: won` arrives later, `suspended_reason !== 'dispute:dp_...'` blocks wrongful auto-reactivation! **Edge case:** Outbound Stripe/Paymob HTTP must run *before* acquiring `tenants FOR UPDATE` (`ADR34-V21-001`, `002`). | **CONDITIONAL (`ADR34-V21-001/002`)** |
| 3 | **Admin Suspension + Dispute Won** | Formal dispute sets `suspended_reason='dispute:dp_1'`. Admin bans via `TenantController::update()` → sets `suspended_reason='admin_manual'`. Dispute `closed: won` clears `has_open_dispute` but sees `'admin_manual' !== 'dispute:dp_1'` → stays suspended! **Edge case:** If admin later manually reactivates, clear `suspended_reason=null` (`ADR34-V21-004`). | **PASS (minor `ADR34-V21-004`)** |
| 4 | **Duplicate Paymob Refund (Inquiry + Webhook Concurrently)** | Parent `is_refunded=true` triggers inquiry discovering child `txn_999`. Simultaneously webhook delivers `txn_999`. Both use shared `business_key = paymob:txn:999:refund` → winner processes once, loser inserts `BKEY_ALREADY_PROCESSED` (`business_key=NULL`). **Edge case:** Confirm `api.is_refund/order.id/parent_transaction/amount_cents` verified outside DB TX (`ADR34-V21-002`). | **CONDITIONAL (`ADR34-V21-002`)** |
| 5 | **Stripe Multiple Refunds (One `pending`, Then `failed`)** | `re_1` (`3000`, `succeeded`) + `re_2` (`4000`, `pending`). Cumulative `status === 'succeeded'` = `3000` (not `7000`). When `re_2` fails asynchronously, Stripe may emit **`refund.failed`** (not just `refund.updated`) — **omitted in Rev 2.1!** Adding `refund.failed` + pagination fixes it completely. | **GAP (`ADR34-V21-001`)** |
| 6 | **Checkout + Provisioning (Concurrent Payment Events)** | `checkout.session.completed` + out-of-order `invoice.paid` share `stripe:{in_id}:invoice_paid`. `invoice.paid` correlates via `subscription_data.metadata.checkout_reference` verified vs DB + `GET /v1/subscriptions/{id}`; winner fulfills once inside TX (savepoint around `TenantProvisioningService::provision()`), loser hits `BKEY_ALREADY_PROCESSED`. **Note:** `GET /v1/subscriptions/{id}` must run outside row locks. | **PASS (minor lock note)** |
| 7 | **Invitation Replay (Duplicate Job + Reused Token)** | Duplicate queue delivery runs `SendOnboardingInvitationJob::handle()`. Without invalidating prior unused tokens (or checking password-already-set), two valid 72h tokens exist concurrently (`ADR34-V21-006`). Reusing a consumed token fails atomic `UPDATE ... WHERE used_at IS NULL AND expires_at > now()`. | **CONDITIONAL (`ADR34-V21-006`)** |
| 8 | **PII Cleanup + Late Payment Webhook Concurrently** | `billing:prune-checkouts` updates `status='expired'` row past 30d while late webhook arrives. Without `FOR UPDATE SKIP LOCKED` + `WHERE pii_redacted_at IS NULL`, race window exists. If redaction commits first, late webhook / `--allow-expired` sees `onboarding_payload = NULL` — **must fail closed `CHECKOUT_PII_REDACTED` (`ADR34-V21-003`)**, never hit `TenantProvisioningService.php:45` placeholder email! | **CONDITIONAL (`ADR34-V21-003`)** |
| 9 | **Old Event + New Subscription Period** | Month 1 `invoice.payment_failed` or Month 1 refund arrives after Month 2 renewal (`last_paid_period_end = M2`) → blocked by stale guard! **Real-code gap:** If Month 2 was renewed via **`PlatformInvoiceController::recordManualPayment()`**, real code doesn't update `last_paid_period_end` → Month 1 refund wrongly kills Month 2 (`ADR34-V21-004`)! | **GAP (`ADR34-V21-004`)** |
| 10 | **DB Failure After Event Reservation** | `status='processing'` is strictly in-TX and rolls back cleanly on DB crash/SIGKILL — never stuck outside TX! Optional separate short TX writes `status='failed'` (`< 5` attempts); retry resumes via `SELECT ... FOR UPDATE ORDER BY (provider_event_id = ?) DESC LIMIT 1`. `503` `< 1h` missing checkout rolls back cleanly and `>= 1h` uses `ON CONFLICT DO NOTHING` (`ADR34-V21-005` check row count before P1 alert). | **PASS (minor `ADR34-V21-005`)** |

---

## 12. Paymob Security

- **Strengths verified:** Query-only `?hmac=<128-hex>` (no raw-body fallback, reject `?hmac[]=...`), exact 20-field lexicographical HMAC-SHA-512, fail-closed `PAYMOB_ALLOWED_INTEGRATION_IDS`, allowlisted regional `PAYMOB_BASE_URL` (`accept`/`ksa`/`uae`/`oman`), binding strictly via HMAC-covered `obj.order.id` (`intention_order_id`), ignoring unsigned `order.data` & `merchant_order_id`, parent `is_refunded=true` kept `business_key=NULL`, unsigned `is_refund` no longer trusted alone.
- **Conditions required:** Enumerate full `GET /api/acceptance/transactions/{obj.id}` field verification, specify `Authorization: Bearer <auth_token>` uniformly, `Http::withoutRedirecting()`, `401` single token refresh, `429`/`5xx`/timeout → `503 RETRY_LATER`, execute HTTPS call **outside** `DB::transaction()`, store capture child txn ID as `invoice.paymob_transaction_id`, and verify `is_void` vs `is_voided` in Paymob sandbox (`ADR34-V21-002`).

---

## 13. Stripe Security

- **Strengths verified:** Raw-body `Stripe-Signature` (`300s` tolerance, never `0`, multi-`v1` rotation, `hash_equals`), full `2025-03-31.basil` alignment (live-verified HTTP 200!), `invoice.paid` boolean vs event disambiguation, `amount_paid` off-Stripe caveat, `subscription_data.metadata.checkout_reference` hint verified via DB + `GET /v1/subscriptions/{id}`, inquiry vs formal dispute separation, `won`/`warning_closed`/`lost`/`funds_reinstated`.
- **Conditions required:** Mandate **`GET /v1/refunds?charge={ch_id}` pagination** (`limit=100`, `has_more`, `starting_after`), add **`refund.failed`** event, run all outbound Stripe HTTP calls (`GET /v1/refunds`, `GET /v1/invoice_payments`, `GET /v1/subscriptions/{id}`) **outside** `DB::transaction()`, return `503` on API failure/truncation, document `charge.refunded` flap edge case, and make Stripe session expire a durable queued job handling `400` on non-`open` sessions (`ADR34-V21-001`, `005`).

---

## 14. PostgreSQL Integrity

- **`CHECK` & `ON DELETE RESTRICT`:** PG `23514` tenant-delete and `billing:prune-checkouts` regressions are both eliminated. `NULL` evaluation is safe because `purpose`, `status`, and `pii_redacted_at IS [NOT] NULL` are deterministic. Consider tightening redacted branch to also assert `onboarding_payload IS NULL AND owner_email_lower IS NULL AND store_slug_lower IS NULL`.
- **Conflict `SELECT` `ORDER BY (provider_event_id = ?) DESC LIMIT 1`:** Valid on PG 18 (`true > false`, non-null column).
- **Partial active unique indexes:** No non-`IMMUTABLE` `now()` in predicates.
- **Universal lock order:** `events → checkouts → tenants → invoices` with unlocked pre-read on refund/dispute prevents `40P01` — **must** enforce zero outbound HTTP inside row-locked transactions (`ADR34-V21-001`, `002`).
- **`DECIMAL(12,3)` & sequence & `users_email_lower_unique` & `indisvalid`:** Verified consistent with active `KWD`/`BHD`/`OMR` and `platform_invoices` / `subscription_plans` / `users` migrations.

---

## 15. Tenant / Subscription Integrity

- **Cross-tenant hijack & reserved subdomains:** `TenantProvisioningService::provisionOwnerUser()` (`L244-247`), `IdentifyTenant.php:130`, `556fe76` `RESERVED_SUBDOMAINS` (missing `'cashier'`), `bootstrap/app.php:17-19` global prepend, and `PasswordResetController.php:50-53` plaintext `reset_url` log all confirmed in real source and properly targeted in PR 1–2.
- **Manual renewal gap:** `PlatformInvoiceController::recordManualPayment()` must advance `last_paid_period_end` and clear `suspended_reason = null` (`ADR34-V21-004`).
- **Admin lifecycle gap:** `TenantController::update()` must cover `'cancelled'` on suspend and clear `suspended_reason = null` on manual reactivation (`ADR34-V21-004`).
- **British `'cancelled'` vs Stripe `'canceled'`:** Verified **0** accidental misspellings of tenant/checkout `'cancelled'` across all Rev 2.1 specs; Stripe's literal refund status `'canceled'` is used strictly in Stripe refund contexts.
- **`changePlan()` base-branch gate:** Confirmed `HEAD` (`90753df`) unguarded vs `556fe76` guarded; `CurrencyHelper::resolveCode()` default-to-`'SAR'` pitfall flagged (`ADR34-V21-007`).

---

## 16. Failure Recovery

- **In-TX `processing` & `< 5` retry cap:** Solid — crashes never leave stuck `processing` rows.
- **`503` `< 1h` cap + `>= 1h` `MISSING_CHECKOUT`:** Solid — add row-count check after `ON CONFLICT DO NOTHING` to avoid spurious P1 alerts on concurrent `processed` wins (`ADR34-V21-005`).
- **`billing:replay-event --allow-expired`:** Must fail closed (`CHECKOUT_PII_REDACTED`) when `pii_redacted_at IS NOT NULL` (`ADR34-V21-003`).
- **Stripe session expire:** Prefer durable queued job with retry/backoff over inline `DB::afterCommit` closure (`ADR34-V21-005`).
- **Invitation job retry:** Invalidate prior unused tokens before minting a replacement token (`ADR34-V21-006`).
- **Test counts:** Verified aligned across active specs: **`28`** security tests (`BillingWebhookSecurityTest.php`) + **`10`** PG18 multi-process concurrency tests.

---

## 17. Official Sources

| URL | Source Owner | Pub / Version Date | Verification Date (UTC) | Specific Claim Supported |
|---|---|---|---|---|
| `https://docs.stripe.com/changelog/basil/2025-03-31/add-support-for-multiple-partial-payments-on-invoices` | Stripe | `2025-03-31.basil` | `2027-01-01T11:50:11Z` | HTTP 200 (returned localized DE view with exact EN field names): removes `payment_intent`, `charge`, `paid`, `paid_out_of_band` from `Invoice`; removes `invoice` from `PaymentIntent`/`Charge`; `invoice.amount_paid` includes out-of-band payments. |
| `https://docs.stripe.com/changelog/acacia/2024-10-28/refund-webhook-update` | Stripe | `2024-10-28.acacia` | `2027-01-01T11:50:56Z` | HTTP 200 (localized DE view): emits `refund.created`, `refund.updated`, **and `refund.failed`** for all refund types. |
| `https://docs.stripe.com/api/refunds/list` *(via `search_web` grounding)* | Stripe | Current API ref | `2027-01-01T11:50:40Z` | `GET /v1/refunds?charge={ch_id}` `limit` ranges `1..100`, **default `10`**, cursor pagination via `has_more` + `starting_after`. |
| `https://docs.stripe.com/api/refunds/object` & `https://docs.stripe.com/refunds` & `https://docs.stripe.com/testing` *(via `search_web`)* | Stripe | Current API ref | `2027-01-01T11:50:52Z` | 5 refund statuses (`pending`, `requires_action`, `succeeded`, `failed`, `canceled`); async `succeeded → failed` emits `refund.failed`. |
| `https://docs.stripe.com/api/checkout/sessions/expire` & `.../object` *(via `search_web`)* | Stripe | Current API ref | `2027-01-01T11:51:15Z` | Only `status='open'` sessions can be expired (`complete`/`expired` return an error; Stripe HTTP `400` in general Errors ref — exact endpoint code not explicitly printed on expire snippet). |
| `developers.paymob.com` — *Transaction Inquiry APIs* (`Aug 4, 2026`), *By Order ID or Reference* (`Jun 28, 2026`), *Last Transaction Subscription* (`Jun 1, 2026`), *Refund* (`Jun 28, 2026`), *Void* (`Jun 28, 2026`), *HMAC Transaction Callback* (`Jun 1, 2026`) *(via `search_web` grounding redirects)* | Paymob | Jun–Aug 2026 | `2027-01-01T11:50:34Z` | Regional URLs (`accept`/`ksa`/`uae`/`oman`); `POST /api/ecommerce/orders/transaction_inquiry` takes `auth_token` in body; `Authorization: Token <secret_key>` vs `Bearer <auth_token>` (1h expiry); parent `is_refunded`/`is_voided`, child `parent_transaction`, `is_refund`/`is_void`. *Note: standalone `GET /api/acceptance/transactions/{id}` portal page was not directly indexed — path & `Bearer` auth corroborated by external OpenAPI/SDK references; marked **`Unverified` directly on Paymob portal standalone page** and flagged for sandbox confirmation.* |
| `https://www.postgresql.org/docs/current/queries-order.html` & `https://www.postgresql.org/docs/current/ddl-constraints.html` *(via `search_web`)* | PostgreSQL Global Development Group | Current (PG 19 docs; applicable to PG 18) | `2027-01-01T11:51:05Z` | `ORDER BY` `DESC` uses `>` (`true > false`), default `NULLS FIRST` on `DESC`; `CHECK` passes on `TRUE` or `NULL`. |

---

## 18. Findings Matrix

### `ADR34-V21-001` (`DR-003`) — **Confirmed Design Defect** — Severity: **Medium** | Confidence: **High**
- **Title:** Stripe cumulative refund recomputation omits `GET /v1/refunds?charge={ch_id}` pagination, omits `refund.failed` event, omits outside-TX HTTP / `503` rule, and notes `charge.refunded` flap collision
- **ADR Section:** §7.3, §8 (`WEBHOOK-FLOW.md:101-102`, `PAYMOB-STRIPE-COMPATIBILITY.md:21,87-88`, `FAILURE-RECOVERY.md:18`, `DATA-MODEL-PROPOSAL.md:143-144`)
- **Original Design:** `GREATEST(refunded_amount_cents, verified_charge_amount_refunded)` on `refund.created`/`updated`
- **Observed Design:** Cumulative `status === 'succeeded'` sum via unpaginated `GET /v1/refunds?charge={ch_id}` on `refund.created`/`updated` + `charge.refunded`
- **Evidence:** Live `docs.stripe.com/api/refunds/list` (default `limit=10`, max `100`, `has_more`, `starting_after`) and `docs.stripe.com/changelog/acacia/2024-10-28/refund-webhook-update` (`refund.created`, `refund.updated`, `refund.failed`).
- **Technical Analysis:** Unpaginated list silently truncates charges with >10 refunds; omitting `refund.failed` misses async `succeeded → failed` reversals; HTTP call inside `DB::transaction()` holds row locks; `stripe:charge:{ch_id}:refunded_total:{cents}` collides on `0→5000→0→5000` flap.
- **Failure Scenario:** Charge has 11 refund records (e.g., partial + failed attempts); page 1 omits the oldest succeeded refund, keeping `refunded_amount_cents < amount_cents` and failing to suspend a fully refunded tenant.
- **Business Impact:** Unrevoked access on fully refunded tenants, stale suspension on async failed refunds, or DB lock contention.
- **Recommended Correction:** (1) Mandate `limit=100` + `has_more` + `starting_after` loop (same as `invoice_payments`); (2) subscribe & handle `refund.failed` (`stripe:refund:{re_id}:failed`); (3) execute `GET /v1/refunds` **outside** `DB::transaction()` and return `503 RETRY_LATER` on timeout/429/5xx/truncation; (4) cap/alert if sum > `amount_cents`; (5) note `charge.refunded` flap limitation.
- **Required Retest:** Mock 12-refund paginated `/v1/refunds` response, async `refund.failed` unwind, and `/v1/refunds` `503` timeout test (zero partial write, zero row-lock HTTP).
- **Source References:** `docs.stripe.com/api/refunds/list`, `docs.stripe.com/changelog/acacia/2024-10-28/refund-webhook-update`.

### `ADR34-V21-002` (`DR-002`) — **Likely Design Defect** — Severity: **Medium** | Confidence: **High**
- **Title:** Paymob HTTPS child refund/void verification omits explicit API field-matching contract, `Bearer` header consistency, `401`/`5xx`/no-redirect handling, capture `paymob_transaction_id` note, and outside-TX HTTP rule
- **ADR Section:** §7.3, §8 (`WEBHOOK-FLOW.md:74-75,118-174`, `PAYMOB-STRIPE-COMPATIBILITY.md:61,68`)
- **Original Design:** Trusted unsigned `is_refund === true` without `success/!pending/!error_occured` or HTTPS verify
- **Observed Design:** Requires `!is_capture && !is_auth && success && !pending && !error_occured` + HTTPS `GET /api/acceptance/transactions/{obj.id}` + shared `paymob:txn:{obj.id}:refund`
- **Evidence:** `WEBHOOK-FLOW.md:74-75` says *"using `auth_token`"* (no `Bearer`, no field list, no HTTP error contract, no outside-TX placement in §4); Paymob docs confirm 1h `auth_token` expiry.
- **Technical Analysis:** An implementer may omit verifying `order.id`, `parent_transaction`, `amount_cents`, `currency`, `integration_id`, or `is_refund === true` on the API JSON, place the HTTPS call inside `DB::transaction()`, swallow `401`/`5xx` as `200`, or compare `parent_transaction` against an auth txn ID instead of the capture txn ID.
- **Failure Scenario:** Cached `auth_token` expires early (Paymob `401`); without single-refresh + `503`, refund is dropped; or HTTPS call hangs inside `tenants FOR UPDATE`, blocking renewals/logins.
- **Business Impact:** Dropped legitimate refunds, DB pool starvation, or subtle cross-order correlation risk.
- **Recommended Correction:** Execute `GET /api/acceptance/transactions/{obj.id}` **outside** `DB::transaction()` with `Authorization: Bearer <auth_token>`, `Http::withoutRedirecting()`, single token-refresh on `401`, `503 RETRY_LATER` on `429`/`5xx`/timeout; explicitly verify all 8 response fields (`is_refund`/`is_void`, `!is_capture`, `!is_auth`, `success && !pending && !error_occured`, `order.id`, `parent_transaction`, `amount_cents`, `currency`, `integration_id`); store capture child txn ID as `invoice.paymob_transaction_id`; confirm `is_void` vs `is_voided` in Paymob sandbox.
- **Required Retest:** Security tests for mismatched API `order.id`/`amount_cents`, `401` refresh retry, `503` on `500`/timeout, and Auth→Capture→Refund `parent_transaction` correlation.
- **Source References:** `developers.paymob.com` (Refund, Void, Transaction Inquiry APIs), `ADR34-R2-015`.

### `ADR34-V21-003` (`DR-001`) — **Likely Design Defect** — Severity: **Medium** | Confidence: **High**
- **Title:** Post-redaction `onboarding_payload = NULL` lacks explicit fail-closed guard on late payment / `--allow-expired` replay; `billing:prune-checkouts` lacks `WHERE pii_redacted_at IS NULL` + `SKIP LOCKED`
- **ADR Section:** §7.2, §8 (`DATA-MODEL-PROPOSAL.md:44-59`, `FAILURE-RECOVERY.md:39-41`, `TenantProvisioningService.php:45`)
- **Original Design:** `billing:prune-checkouts` nulled PII violating `CHECK` (`23514`)
- **Observed Design:** Added `pii_redacted_at` + updated `CHECK` (fixes `23514`)
- **Evidence:** `TenantProvisioningService.php:45` defaults missing `owner_email` to `"owner-{$slug}@mo7i.local"`. `FAILURE-RECOVERY.md:39-41` does not mention `SKIP LOCKED` or `WHERE pii_redacted_at IS NULL`.
- **Technical Analysis:** If a redacted checkout (`onboarding_payload = NULL`) receives a late webhook or operator runs `billing:replay-event --allow-expired`, missing guards could crash or provision a tenant with synthetic placeholder email. Re-running prune without `WHERE pii_redacted_at IS NULL` overwrites the redaction audit timestamp.
- **Failure Scenario:** Operator runs `--allow-expired` on a 45-day-old `expired` onboarding checkout whose PII was purged at day 30.
- **Business Impact:** Failed/corrupted provisioning or overwritten PII-redaction audit timestamp.
- **Recommended Correction:** Guard fulfillment & `billing:replay-event --allow-expired` on `pii_redacted_at !== null` → `needs_reconciliation` (`CHECKOUT_PII_REDACTED`); add `WHERE pii_redacted_at IS NULL` + `FOR UPDATE SKIP LOCKED` in `billing:prune-checkouts`; optionally tighten redacted `CHECK` branch to require all 3 PII columns `IS NULL`.
- **Required Retest:** Test `--allow-expired` on redacted checkout (`CHECKOUT_PII_REDACTED`), double-run idempotency preserving `pii_redacted_at`, and PG18 concurrent prune vs late webhook.
- **Source References:** `postgresql.org/docs/current/ddl-constraints.html`, `TenantProvisioningService.php:45`.

### `ADR34-V21-004` (`DR-004`) — **Confirmed Design Defect** — Severity: **Medium** | Confidence: **High**
- **Title:** `PlatformInvoiceController::recordManualPayment()` omits `last_paid_period_end` & `suspended_reason` updates; `TenantController::update()` omits `'cancelled'` & reactivation clear; `trialing` backfill & `NULL` tie-breaker undefined; `IMPLEMENTATION-PLAN.md:42` wording contradiction
- **ADR Section:** §7.5, §8 (`DATA-MODEL-PROPOSAL.md:233-235`, `IMPLEMENTATION-PLAN.md:42-43`)
- **Original Design:** No `last_paid_period_end` backfill, `NULL` `period_end` skipped revocation, manual suspend kept `dispute:*`
- **Observed Design:** Backfill + `NULL` `period_end` rule + `TenantController::update()` `'admin_manual'` + `CheckTenantSubscriptions` `'grace_expired'`
- **Evidence:** Direct read of `PlatformInvoiceController.php:190-196` and `TenantController.php:191-257`; `IMPLEMENTATION-PLAN.md:42` reads *"preserving `'dispute:*'` only if not overwritten — explicitly `'grace_expired'` blocks auto-restore"*.
- **Technical Analysis:** Manual renewal via `recordManualPayment()` leaves `last_paid_period_end` pointing at the old gateway invoice, so a subsequent stale refund on the gateway invoice would falsely suspend a manually renewed tenant! Reactivation leaving `'admin_manual'` leaves stale state; `trialing` backfill fallback to `subscription_expires_at` can suppress a future `invoice.payment_failed`.
- **Failure Scenario:** Tenant pays Month 1 via Stripe, renews Month 2 via bank transfer (`recordManualPayment()`), then Month 1 Stripe payment is refunded → `M1.period_end >= last_paid_period_end (M1)` falsely suspends paid Month 2!
- **Business Impact:** Wrongful suspension of paying manually renewed tenants; inconsistent admin suspend/reactivate state.
- **Recommended Correction:** (1) Update `recordManualPayment()` to set `last_paid_period_end = $newExpiresAt` and `suspended_reason = null`; (2) `TenantController::update()` sets `'admin_manual'` on `'cancelled'` too (with `is_active=false`, `grace_period_expires_at=null`) and clears `suspended_reason = null` on manual reactivation (`is_active=true`, `subscription_status='active'`); (3) exclude `trialing` from `subscription_expires_at` backfill fallback; (4) define `"newer"` tie-breaker as `(COALESCE(paid_at, created_at), id)`; (5) remove self-contradicting phrase in `IMPLEMENTATION-PLAN.md:42`.
- **Required Retest:** Bank-transfer renewal after Stripe Month 1 followed by Month 1 Stripe refund (tenant MUST stay `active`), admin cancel + won dispute, admin reactivate clears `suspended_reason`.
- **Source References:** `PlatformInvoiceController.php:190-196`, `TenantController.php:202-241`.

### `ADR34-V21-005` (`DR-005`) — **Potential Risk** — Severity: **Low** | Confidence: **High**
- **Title:** Ambiguous `DB::afterCommit` closure vs durable queued job for Stripe session expire; unchecked `ON CONFLICT DO NOTHING` row count on `MISSING_CHECKOUT`; deterministic sweep lock order
- **ADR Section:** §6, §8 (`WEBHOOK-FLOW.md:24,147-150`)
- **Original Design:** Outbound Stripe expire under `tenants FOR UPDATE`; no `ORDER BY` on conflict `SELECT`; no `ON CONFLICT DO NOTHING` on `MISSING_CHECKOUT`
- **Observed Design:** `DB::afterCommit` / job; `ORDER BY (provider_event_id = ?) DESC LIMIT 1`; `ON CONFLICT DO NOTHING` on `MISSING_CHECKOUT`
- **Evidence:** `docs.stripe.com/api/checkout/sessions/expire` (only `open` sessions expirable). `WEBHOOK-FLOW.md:150` emits P1 alert unconditionally after `ON CONFLICT DO NOTHING`.
- **Technical Analysis:** Inline `DB::afterCommit` loses expire call on failure, leaving a second Stripe recurring session live; unconditional P1 alert fires falsely when a concurrent worker already wrote `processed`; unsorted dual-column onboarding sweep risks rare deadlock.
- **Failure Scenario:** Worker crashes after DB commit before inline Stripe expire HTTP call; customer pays old tab and starts a second auto-billing subscription.
- **Business Impact:** Dual recurring billing / manual refund load; noisy P1 alerts.
- **Recommended Correction:** Mandate durable queued `ExpireStripeCheckoutSessionJob` (with retry/backoff; treat `400` non-`open` as benign); check inserted row count before firing `MISSING_CHECKOUT` P1 alert; sort rows `ORDER BY id` during dual-column onboarding sweep.
- **Required Retest:** Simulated `400` on already-completed Stripe session expire; concurrent `MISSING_CHECKOUT` vs `processed` winner.
- **Source References:** `docs.stripe.com/api/checkout/sessions/expire`, `postgresql.org/docs/current/queries-order.html`.

### `ADR34-V21-006` (`DR-006`) — **Likely Design Defect** — Severity: **Low** | Confidence: **High**
- **Title:** `SendOnboardingInvitationJob` retry creates multiple valid setup tokens; atomic `UPDATE` lacks explicit TX, `email_lower` binding, and `$affected === 1` check; access-log query-param note
- **ADR Section:** §6, §8 (`DATA-MODEL-PROPOSAL.md:195`, `IMPLEMENTATION-PLAN.md:36-37`)
- **Original Design:** Raw token placement unspecified; non-atomic `setup-password`
- **Observed Design:** CSPRNG inside `handle()` + atomic `UPDATE ... WHERE used_at IS NULL AND expires_at > now()`
- **Evidence:** `SendOnboardingInvitationJob.php` confirmed absent on disk (`apps/backend/app/Jobs/`).
- **Technical Analysis:** Mail timeout retries mint a 2nd live 72h token without revoking token #1; updating `used_at` outside the password-update TX risks stranding the user if `users.password` save fails.
- **Failure Scenario:** First email delivery times out after SMTP accepts it; retry sends email #2; both links stay valid for 72h.
- **Business Impact:** Extra valid credential-setup links and edge-case user lockout on failed password write.
- **Recommended Correction:** Invalidate prior unused tokens for `(user_id, tenant_id)` before inserting new hash (and skip if password already set); wrap atomic `UPDATE ... AND email_lower = ?` + password update in `DB::transaction()` asserting `$affected === 1`; specify UTC timestamps, `Referrer-Policy: no-referrer`, and proxy log redaction for `token`.
- **Required Retest:** Simulated retry revokes token #1; failed password save rolls back `used_at`; cross-email token reuse rejected.
- **Source References:** `DATA-MODEL-PROPOSAL.md:195`, `apps/backend/app/Jobs/`.

### `ADR34-V21-007` (`DR-007`) — **Documentation Issue** — Severity: **Low** | Confidence: **High**
- **Title:** Stale `(Rev 2)` headers & pre-delta gate text; tighten `changePlan()` `amount_cents IS NULL` rule & prohibit reusing `CurrencyHelper::resolveCode()` default `'SAR'`; minor `active` vs `trialing` mismatch
- **ADR Section:** §3, §6 (`PAYMOB-STRIPE-COMPATIBILITY.md:20`, `IMPLEMENTATION-PLAN.md:3,44`, `CurrencyHelper.php:34`, 8 doc headers)
- **Original Design:** Broken `REVISION-AND-DELTA-REPORT.md` link, `adds-` URL typo, unspecified `amount_cents IS NULL`
- **Observed Design:** Report created, `add-` URL verified HTTP 200, `invoice.paid` & `amount_paid` clarified, `amount_cents IS NULL` rule added
- **Evidence:** Live HTTP 200 on both Stripe changelog URLs; `CurrencyHelper.php:34` returns `'SAR'` for unknown codes!
- **Technical Analysis:** Reusing `CurrencyHelper::resolveCode()` in `CurrencyAmount` would silently convert an invalid currency to `'SAR'`. Ambiguous `amount_cents IS NULL` wording risks rounding/coercing `NULL` to `0`.
- **Failure Scenario:** Legacy invoice with invalid currency `'XYZ'` gets coerced to `'SAR'` during `changePlan()` fallback.
- **Business Impact:** Minor implementation confusion / currency coercion risk on legacy rows.
- **Recommended Correction:** Tighten `changePlan()` `amount_cents IS NULL` rule (exact positive decimal string matching known ISO-4217 exponent, no rounding, check `refunded_amount_cents <= computed_cents`, else fail closed `402`); prohibit `CurrencyHelper::resolveCode()` fallback; update headers to `(Rev 2.1)`, `IMPLEMENTATION-PLAN.md:3`, `PAYMOB-STRIPE-COMPATIBILITY.md:20` (`'active','trialing'`), and note `JOD` is test-only.
- **Required Retest:** Unit test rejecting invalid currency in `CurrencyAmount` and `changePlan()` rejecting malformed `amount` / `refunded_amount_cents > 0` when `amount_cents IS NULL`.
- **Source References:** `CurrencyHelper.php:34`, `docs.stripe.com/changelog/basil/2025-03-31/add-support-for-multiple-partial-payments-on-invoices`.

---

## 19. Remaining Blockers

| Blocker | Description | Gate |
|---|---|---|
| **`B-1` (Protected File)** | `BillingWebhookController.php` remains untouched & vulnerable (`MO7I-SEC-007` open) | Owner Approval + `AGENTS.md:133` sign-off |
| **Rev 2.1 Spec Conditions (`ADR34-V21-001`..`004`)** | Fold Stripe `/v1/refunds` pagination + `refund.failed` + outside-TX HTTP (`001`), Paymob API field matrix + outside-TX HTTP + `401`/`5xx` (`002`), post-redaction replay guard (`003`), and `recordManualPayment()` `last_paid_period_end`/`suspended_reason` + `TenantController::update()` (`004`) | Before PR 1–3 authorization / merge |
| **`B-2` (`ADR34-R2-015`)** | PostgreSQL 18 not yet validated (prior suite ran on PG 16.16) | Pre-cutover CI/staging gate |
| **`B-3` (`ADR34-R2-015`)** | Redis 7 not installed in sandbox | Pre-cutover CI/staging gate |
| **`B-4` (`ADR34-R2-015`)** | Gotenberg 8.29 not running (Docker daemon stopped; release blocker outside webhook scope) | Release gate |
| **Provider / Env (`ADR34-R2-015`)** | Confirm Paymob `PAYMOB_BASE_URL` + `PAYMOB_ALLOWED_INTEGRATION_IDS` + child void `is_void` vs `is_voided`, Stripe Dashboard API version (`2025-03-31.basil`), prod `mail.default` (non-`log`), CI SQLite `>= 3.35.0`, and 6 pre-flight read-only SQL checks | Pre-migration / pre-cutover gate |
| **Base Branch (`ADR34-R2-013`)** | All PRs must branch strictly from `integration/phase-8-critical-remediation @ 556fe76` (NOT `main @ 90753df` where `changePlan()` is still unguarded!) | Hard PR 1 gate |

---

## 20. Final Recommendation

```text
APPROVED WITH CONDITIONS
```

> **Governance Reminder:** **`APPROVED WITH CONDITIONS` does NOT constitute Owner Approval or Implementation Authorization.** `ADR-0034` remains `Status: Proposed`, `Owner Approval: Pending`, `Implementation Authorization: Not Granted`, and `MO7I-SEC-007` remains **OPEN** until the repository owner explicitly approves the ADR, accepts the conditions below, branches strictly from `556fe76`, lifts `AGENTS.md:133` for `BillingWebhookController.php` only, and passes all PG 18 / Redis 7 / sandbox gates.

### Per-Delta Verification Matrix

| Delta ID | Result | Severity | Evidence | ADR Section | Required Action |
|---|---|---|---|---|---|
| `ADR34-DR-001` | `VERIFIED WITH CONDITIONS` | Medium | `DATA-MODEL-PROPOSAL.md:44-59`, `FAILURE-RECOVERY.md:39-41`, `TenantProvisioningService.php:45` | §7.2, §8 | PG `23514` fixed. Add `CHECKOUT_PII_REDACTED` guard on late pay / `--allow-expired`, `WHERE pii_redacted_at IS NULL` + `FOR UPDATE SKIP LOCKED` (`ADR34-V21-003`). |
| `ADR34-DR-002` | `VERIFIED WITH CONDITIONS` | Medium | `WEBHOOK-FLOW.md:74-75,118-174`, `PAYMOB-STRIPE-COMPATIBILITY.md:61,68`, Paymob docs | §7.3, §8 | Unsigned `is_refund` spoofing closed. Add explicit 8-field API check, `Bearer` header, `Http::withoutRedirecting()`, `401` single refresh, `503` on `429`/`5xx`, outside-TX HTTP, capture `paymob_transaction_id`, sandbox `is_void`/`is_voided` check (`ADR34-V21-002`). |
| `ADR34-DR-003` | `CHANGES REQUIRED` | Medium | `docs.stripe.com/api/refunds/list` (default `limit=10`), `docs.stripe.com/changelog/acacia/2024-10-28/refund-webhook-update`, `WEBHOOK-FLOW.md:101` | §7.3, §8 | Add `limit=100` + `has_more` + `starting_after` pagination on `GET /v1/refunds?charge={ch_id}`, handle `refund.failed`, run HTTP **outside** `DB::transaction()` (`503` on failure/truncation), cap/alert > `amount_cents`, note `charge.refunded` flap (`ADR34-V21-001`). |
| `ADR34-DR-004` | `VERIFIED WITH CONDITIONS` | Medium | `PlatformInvoiceController.php:190-196`, `TenantController.php:191-257`, `IMPLEMENTATION-PLAN.md:42` | §7.5, §8 | Core backfill/`NULL`/`admin_manual` works. Update `recordManualPayment()` (`last_paid_period_end`, `suspended_reason=null`), cover `'cancelled'` + reactivation clear in `TenantController::update()`, exclude `trialing` fallback, define `newer` tie-breaker, clean `IMPLEMENTATION-PLAN.md:42` wording (`ADR34-V21-004`). |
| `ADR34-DR-005` | `VERIFIED WITH CONDITIONS` | Low | `WEBHOOK-FLOW.md:24,129-150`, `docs.stripe.com/api/checkout/sessions/expire`, PG `ORDER BY` docs | §6, §8 | Use durable queued job for Stripe expire (handle `400` non-`open`), check inserted row count before `MISSING_CHECKOUT` P1 alert, sort sweep `ORDER BY id` (`ADR34-V21-005`). |
| `ADR34-DR-006` | `VERIFIED WITH CONDITIONS` | Low | `apps/backend/app/Jobs/` (absent), `DATA-MODEL-PROPOSAL.md:195`, `IMPLEMENTATION-PLAN.md:36-37` | §6, §8 | Invalidate prior unused tokens on retry, bind `email_lower` + wrap atomic `UPDATE` + password save in `DB::transaction()` checking `$affected === 1`, UTC + `no-referrer`/log redaction (`ADR34-V21-006`). |
| `ADR34-DR-007` | `VERIFIED WITH CONDITIONS` | Low | Live HTTP 200 on both Stripe URLs, `CurrencyHelper.php:34`, 8 doc headers | §3, §6 | Tighten `changePlan()` `amount_cents IS NULL` rule, forbid `CurrencyHelper::resolveCode()` default `'SAR'`, refresh `(Rev 2)` headers & `IMPLEMENTATION-PLAN.md:3`, align `'active','trialing'` (`ADR34-V21-007`). |

### Final Summary Counts
- **Findings:** `0` Critical · `0` High · `4` Medium (`ADR34-V21-001`..`004`) · `3` Low (`ADR34-V21-005`..`007`)
- **Per-Delta Status:** `0` `VERIFIED` · `6` `VERIFIED WITH CONDITIONS` (`DR-001`, `002`, `004`, `005`, `006`, `007`) · `1` `CHANGES REQUIRED` (`DR-003`) · `0` `NOT VERIFIED` · `0` `NOT APPLICABLE`
- **Architecture Verdict:** Option A remains **sound** — no architectural rework required; conditions are surgical spec/implementation tightening.
