# ADR-0034 Rev 2.2 Independent Delta Review (`MO7I-SEC-007`)

> **Phase:** 8.6.4 — Independent Delta Review of Rev 2.1 → Rev 2.2 Hardening (`ADR34-V21-001`..`007` + `POLICY-SINGLE-PR`)
> **Target ADR:** [`docs/adr/0034-billing-webhook-security.md`](../../../docs/adr/0034-billing-webhook-security.md) (**Rev 2.2**)
> **Final Verdict:** **`APPROVED WITH CONDITIONS`**
> **Governance Notice:** This review does **NOT** constitute Owner Approval or Implementation Authorization. `ADR-0034` remains `Status: Proposed`, `Owner Approval: Pending`, `Implementation Authorization: Not Granted`, `Production Decision: NO-GO`, and `MO7I-SEC-007` remains **OPEN**. Only this file (`REV-2.2-DELTA-REVIEW.md`) was created; zero tracked files, source code, migrations, tests, configs, or existing audit docs were modified.

---

## 1. Reviewer Identity & Independence

| Field | Value |
|---|---|
| **Role** | Brand-new Independent Senior Security Architect, Payment Systems Auditor, and PostgreSQL Reviewer |
| **Did you author or modify ADR-0034 (Rev 1, 2, 2.1, or 2.2)?** | **NO** |
| **Prior Reviewer Separation** | NOT `2abc82f83d94247ce7388cdb264fa1b0` (Phase 8.6), NOT `022cf672a7379a8bc1a67e374638ac30` (Phase 8.6.1), NOT `bd04ac83739e42f1701e0636a5ae47f5` (Phase 8.6.2), and NOT `eebefe37dbde7b300f1476f3d25a157b` (Phase 8.6.3). Executed in a fresh isolated subagent context. |
| **Caller / Parent Session ID** | `d038cfa7-de49-48aa-bf71-535563457211` |
| **Subagent `conversationId`** | Recorded by the harness in the caller's transcript *(not fabricated here)*. |
| **Review Timestamp (UTC)** | `2027-01-01T12:04:52Z` (via `date -u +"%Y-%m-%dT%H:%M:%SZ"`) |
| **Repository State Verified** | `HEAD` (`main`): `90753df47a4f7a25236c302076c2172f57a343ca` · `556fe76`: `556fe76c5cdd64909fe54403866742c601b32ce9` · `origin/main` (`6198e4c`): `6198e4c470839b34ee7d4d94d0bd133d8a5b14ad` |
| **Protected File Check** | `git diff 6198e4c..HEAD -- apps/backend/app/Http/Controllers/Api/BillingWebhookController.php` is **empty** (byte-for-byte untouched). |
| **Git Working Tree State** | `git diff --stat`: **empty** (0 tracked modifications). `git status -s`: `?? docs/adr/0034-billing-webhook-security.md`, `?? security-audit/` only. |
| **Write Boundary** | Strict read-only across repository; ONLY created `security-audit/remediation/billing-adr/REV-2.2-DELTA-REVIEW.md`. |

### Complete List of Files Inspected
**ADR & Audit Package (`docs/adr/`, `security-audit/remediation/billing-adr/`):**
- `security-audit/remediation/billing-adr/REV-2.1-INDEPENDENT-VERIFICATION.md` (full, 459 lines)
- `docs/adr/0034-billing-webhook-security.md` (full, 516 lines — Rev 2.2)
- `security-audit/remediation/billing-adr/ARCHITECTURE-ANALYSIS.md` (full, 44 lines)
- `security-audit/remediation/billing-adr/IMPLEMENTATION-PLAN.md` (full, 91 lines)
- `security-audit/remediation/billing-adr/FAILURE-RECOVERY.md` (full, 72 lines)
- `security-audit/remediation/billing-adr/DATA-MODEL-PROPOSAL.md` (full, 318 lines)
- `security-audit/remediation/billing-adr/WEBHOOK-FLOW.md` (full, 210 lines)
- `security-audit/remediation/billing-adr/PAYMOB-STRIPE-COMPATIBILITY.md` (full, 142 lines)
- `security-audit/remediation/billing-adr/TEST-STRATEGY.md` (full, 85 lines)
- `security-audit/remediation/billing-adr/REVISION-LOG.md` (full, 60 lines)

**Real Repository Source Code (Read-Only Spot-Checks):**
- `apps/backend/app/Http/Controllers/Api/SuperAdmin/PlatformInvoiceController.php` (lines 150–240; `recordManualPayment()` at lines 161–240, tenant update at lines 190–196)
- `apps/backend/app/Http/Controllers/TenantController.php` (lines 190–260; `update()` validation at lines 202–216, update at line 241)
- `apps/backend/app/Support/CurrencyHelper.php` (lines 1–60; `resolveCode()` silent `'SAR'` default at line 34)
- `apps/backend/app/Services/TenantProvisioningService.php` (lines 35–70; placeholder email fallback at line 45, `Str::random(12)` password default at line 47)
- `apps/backend/app/Jobs/` (directory listing: only `DispatchWhatsAppCampaignJob.php`, `SendUnifiedWhatsAppJob.php`, `SendWebPushNotificationJob.php`, `SendWhatsAppCampaignMessageJob.php` — confirming `SendOnboardingInvitationJob.php` and `ExpireStripeCheckoutSessionJob.php` do **not** exist yet)
- `apps/backend/app/Http/Controllers/Api/BillingWebhookController.php` (via `git diff 6198e4c..HEAD`, empty)

**Out of Scope / Not Executed:** No PHPUnit, PostgreSQL, Redis, Gotenberg, Composer, live Stripe/Paymob calls, branch switches, commits, pushes, merges, or PR creation.

---

## 2. Per-Finding Verification Matrix (`ADR34-V21-001`..`007` + `POLICY-SINGLE-PR`)

| Finding ID | Status | Evidence (Exact Files & Lines) | Adversarial Assessment |
|---|---|---|---|
| **`ADR34-V21-001`** *(Stripe cumulative refunds)* | **`VERIFIED WITH CONDITIONS`** | `ADR-0034:213-214,317,345,443`; `DATA-MODEL-PROPOSAL.md:126,146-147`; `WEBHOOK-FLOW.md:58,113-114,138-142`; `PAYMOB-STRIPE-COMPATIBILITY.md:21,100-102`; `FAILURE-RECOVERY.md:18,68`; `IMPLEMENTATION-PLAN.md:34`; `TEST-STRATEGY.md:57` | **All Rev 2.1 requirements closed:** `GET /v1/refunds?charge={ch_id}&limit=100` with `has_more` + `starting_after` loop (noting default `limit=10`), `refund.failed` (`2024-10-28.acacia`), **zero outbound HTTP inside `DB::transaction()`** (Phase A → Phase B), `503 RETRY_LATER` on timeout/`429`/`5xx`/truncated pagination, `OVER_REFUND_DETECTED` cap/alert > `invoice.amount_cents`, and `charge.refunded` `0→5000→0→5000` flap caveat. **Condition (`ADR34-V22-001`, Low):** Explicitly specify the async `refund.failed` unwind rule for `invoice.status` (`'refunded'` → `'paid'`) and guard any tenant reactivation on `suspended_reason === 'full_refund:' . $invoice->id && subscription_expires_at > now()`. |
| **`ADR34-V21-002`** *(Paymob HTTPS child refund/void verify)* | **`VERIFIED`** | `ADR-0034:78,221-222,236,317,346,423,443`; `DATA-MODEL-PROPOSAL.md:154-155,219`; `WEBHOOK-FLOW.md:58,76-87,130-137,199`; `PAYMOB-STRIPE-COMPATIBILITY.md:23,60,64-81,135-136`; `FAILURE-RECOVERY.md:19,39`; `IMPLEMENTATION-PLAN.md:35-36,78`; `TEST-STRATEGY.md:49-50` | **All 8 API verification fields enumerated**, `Authorization: Bearer <auth_token>` used uniformly (explicitly distinct from `Token <secret_key>`), `Http::withoutRedirecting()` enforced, `401` single token refresh (1h expiry, 45m Redis cache), `429`/`5xx`/timeout → `503 RETRY_LATER`, strict **outside-TX** execution, Auth→Capture **capture** child txn ID stored as `invoice.paymob_transaction_id`, `OVER_REFUND_DETECTED` alert, and sandbox `is_void` vs `is_voided` confirmation note (`ADR34-R2-015`). *(Minor Phase A `preRead === NULL` note recorded under `ADR34-V22-003`.)* |
| **`ADR34-V21-003`** *(PII redaction `CHECK`, replay guard, `SKIP LOCKED`)* | **`VERIFIED`** | `ADR-0034:176-187,361,364,443`; `DATA-MODEL-PROPOSAL.md:31-32,44-63,126`; `WEBHOOK-FLOW.md:40,62,181-183`; `FAILURE-RECOVERY.md:28,40-43,50,54,68`; `IMPLEMENTATION-PLAN.md:16,37,48-49`; `TEST-STRATEGY.md:68,71,84`; `TenantProvisioningService.php:45` | Tightened `CHECK` requires `onboarding_payload IS NULL AND owner_email_lower IS NULL AND store_slug_lower IS NULL` whenever `pii_redacted_at IS NOT NULL` (PG NULL/state proof in §3 below). `CHECKOUT_PII_REDACTED` fails closed on late payment **AND** `billing:replay-event --allow-expired`, preventing `TenantProvisioningService.php:45` (`"owner-{$slug}@mo7i.local"`). `billing:prune-checkouts` filters `WHERE pii_redacted_at IS NULL` + `FOR UPDATE SKIP LOCKED` + re-checks terminal statuses. *(Include `AND purpose = 'onboarding'` in the prune SQL — see `ADR34-V22-003`.)* |
| **`ADR34-V21-004`** *(`recordManualPayment`, `TenantController`, backfill, tie-breaker)* | **`VERIFIED`** | `ADR-0034:147-150,244,319-321,349,356,443`; `DATA-MODEL-PROPOSAL.md:240,242`; `WEBHOOK-FLOW.md:115,200,209`; `PAYMOB-STRIPE-COMPATIBILITY.md:111`; `IMPLEMENTATION-PLAN.md:20,43-45`; `ARCHITECTURE-ANALYSIS.md:17,19`; `TEST-STRATEGY.md:55,58-59`; `PlatformInvoiceController.php:176-219`; `TenantController.php:202-241` | Confirmed against real code (`PlatformInvoiceController.php:190-196` & `TenantController.php:202-241`). `recordManualPayment()` now required to advance `last_paid_period_end` monotonically (`GREATEST`/max) and clear `suspended_reason = null` (already locks `tenants FOR UPDATE` at `L177`). `TenantController::update()` covers `'cancelled'` (`is_active=false`, `grace_period_expires_at=null`, `'admin_manual'`) and clears both on manual reactivation. `trialing` excluded from `last_paid_period_end` backfill fallback. Tie-breaker defined as `(COALESCE(paid_at, created_at), id)`. `IMPLEMENTATION-PLAN.md:44` self-contradiction cleanly eliminated. British `'cancelled'` vs Stripe `'canceled'` verified 100% consistent (§4). |
| **`ADR34-V21-005`** *(Stripe expire job, `MISSING_CHECKOUT` count, sweep order)* | **`VERIFIED`** | `ADR-0034:122,322,359-360,443,457`; `WEBHOOK-FLOW.md:19,24,60,178-180`; `PAYMOB-STRIPE-COMPATIBILITY.md:104`; `FAILURE-RECOVERY.md:11,25-26,41,59,68`; `IMPLEMENTATION-PLAN.md:30-31,37`; `ARCHITECTURE-ANALYSIS.md:33`; `TEST-STRATEGY.md:62,67,80`; `apps/backend/app/Jobs/` | Durable queued `ExpireStripeCheckoutSessionJob` (absent on disk) replaces inline `DB::afterCommit` closure; distinguishes benign already-`complete`/`expired` Stripe `400` from unexpected `400` errors (log + alert ops) — even tighter than Rev 2.1! `MISSING_CHECKOUT` `ON CONFLICT DO NOTHING` strictly checks `affected === 1` before firing P1 alert (otherwise inspects existing row status with no spurious alert). Dual-column onboarding sweep uses deterministic `ORDER BY id FOR UPDATE`. |
| **`ADR34-V21-006`** *(`SendOnboardingInvitationJob`, atomic `UPDATE`, `no-referrer`)* | **`VERIFIED WITH CONDITIONS`** | `ADR-0034:141-143,229-231,456-459,467,481`; `DATA-MODEL-PROPOSAL.md:189-191,199-202`; `WEBHOOK-FLOW.md:206`; `FAILURE-RECOVERY.md:30,60`; `IMPLEMENTATION-PLAN.md:38-39,69,88`; `ARCHITECTURE-ANALYSIS.md:32`; `TEST-STRATEGY.md:65`; `apps/backend/app/Jobs/`; `TenantProvisioningService.php:47` | `SendOnboardingInvitationJob.php` confirmed absent on disk and marked new. Prior unused tokens invalidated per `(user_id, tenant_id)` in short TX on retry. Atomic `UPDATE ... AND email_lower = ?` wrapped with `users.password` update inside `DB::transaction()` asserting `$affected === 1`. UTC timestamps (`TIMESTAMPTZ` / `Carbon::now('UTC')`), `Referrer-Policy: no-referrer`, and Nginx `token` query-param redaction specified. **Condition (`ADR34-V22-002`, Low):** Real [`TenantProvisioningService.php:47`](../../../apps/backend/app/Services/TenantProvisioningService.php#L47) sets `Str::random(12)` when `owner_password` is omitted — `SendOnboardingInvitationJob` **must NOT** check `users.password !== null` to detect "password already set" (must check prior consumed `password_setup_tokens.used_at IS NOT NULL` or a dedicated `password_set_at` / `must_set_password` flag!). |
| **`ADR34-V21-007`** *(`amount_cents IS NULL`, `CurrencyHelper`, stale labels, `active`/`trialing`, `JOD`)* | **`VERIFIED`** | `ADR-0034:49,135,149,236,441,457`; `ARCHITECTURE-ANALYSIS.md:22`; `IMPLEMENTATION-PLAN.md:28,46,60`; `DATA-MODEL-PROPOSAL.md:212,316`; `PAYMOB-STRIPE-COMPATIBILITY.md:20,25`; `TEST-STRATEGY.md:30,32,70`; `CurrencyHelper.php:34` | Confirmed `CurrencyHelper::resolveCode()` line 34 silently defaults unknown codes to `'SAR'`; banned across all relevant docs. `changePlan()` `amount_cents IS NULL` rule tightened to exact positive decimal string matching ISO-4217 exponent `0`/`2`/`3` (no rounding, `refunded_amount_cents <= computed_cents`, else fail closed `402`). Zero stale `(Rev 2)` / `(Rev 2.1)` labels in active docs (§4). `PAYMOB-STRIPE-COMPATIBILITY.md:20` aligned on `status IN ('active','trialing')`. `JOD` clearly labeled test-only. *(Minor wording nit vs `TEST-STRATEGY.md:70` under `ADR34-V22-003`.)* |
| **`POLICY-SINGLE-PR`** *(Single Comprehensive PR)* | **`VERIFIED`** | `ADR-0034:10,450-469,511`; `IMPLEMENTATION-PLAN.md:5,7,75-90`; `ARCHITECTURE-ANALYSIS.md:7`; `TEST-STRATEGY.md:5` | All PR 1–4 split directives replaced with **Internal Stages 1–4 → ONE Single Comprehensive PR**. Only negative references (`"do NOT split into PR 1–4"`, `"NO PR 1–4 split"`, `"do NOT open separate PR 1–4 or any Draft PR"`) remain. **All 9 prerequisites** match 1:1 between `ADR-0034:460-469` and `IMPLEMENTATION-PLAN.md:5` (owner approval, implementation auth + `AGENTS.md:133` + `556fe76`, Stages 1–4 complete, unit + `28` + `10` tests passing, independent code review, zero Critical/High, environmental validation documented, combined diff stray-file/secret scan, explicit PR creation approval with separate merge auth). |

---

## 3. DDL & SQL Verification

### 3.1 Tightened `pending_platform_checkouts` `CHECK` Constraint (PostgreSQL 18)
Evaluated verbatim from `DATA-MODEL-PROPOSAL.md:44-63` and `ADR-0034:180-186`:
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
- **PostgreSQL `NULL` Semantics:** In PostgreSQL, `CHECK` succeeds on `TRUE` or `NULL` (`UNKNOWN`) and rejects `FALSE`. Here `purpose` and `status` are `NOT NULL` (constrained to finite string enums), and every other predicate uses `IS NULL` / `IS NOT NULL` (which strictly yield boolean `TRUE`/`FALSE`, never `NULL`). **Result: Zero accidental `UNKNOWN` bypass is possible.**

| # | Row State | Evaluates To | PG Outcome |
|---:|---|---|---|
| 1 | `onboarding`, `tenant_id=NULL`, `pii_redacted_at=NULL`, all 3 PII cols non-null, any valid `status` | `TRUE` | **ACCEPT** |
| 2 | `onboarding`, `tenant_id=NULL`, `pii_redacted_at=NULL`, ≥1 PII col `NULL` | `FALSE` | **REJECT (`23514`)** |
| 3 | `onboarding`, `tenant_id=NULL`, `pii_redacted_at NOT NULL`, all 3 PII cols `NULL`, `status IN ('expired','cancelled','failed','fulfilled')` | `TRUE` | **ACCEPT** |
| 4 | `onboarding`, `tenant_id=NULL`, `pii_redacted_at NOT NULL`, ≥1 PII col non-null *(partial redaction)* | `FALSE` | **REJECT (`23514`)** *(tightening verified!)* |
| 5 | `onboarding`, `tenant_id=NULL`, `pii_redacted_at NOT NULL`, `status IN ('initiated','awaiting_payment','awaiting_async_payment','needs_reconciliation')` | `FALSE` | **REJECT (`23514`)** *(active/disputed PII preserved!)* |
| 6 | `onboarding`, `tenant_id NOT NULL` | `FALSE` | **REJECT (`23514`)** |
| 7 | `upgrade`/`renewal`, `tenant_id IS NULL` | `FALSE` | **REJECT (`23514`)** |
| 8 | `upgrade`/`renewal`, `tenant_id NOT NULL` | `TRUE` | **ACCEPT** *(note: `billing:prune-checkouts` should filter `purpose = 'onboarding'` so upgrade/renewal rows aren't stamped with `pii_redacted_at`)* |

- **Partial Active Unique Index Interaction:** After redaction, `owner_email_lower IS NULL`, `store_slug_lower IS NULL`, and `status` is terminal — zero collision with `pending_checkouts_active_onboarding_email_unique` or `pending_checkouts_active_onboarding_slug_unique`.

### 3.2 `ORDER BY id FOR UPDATE` Dual-Column Onboarding Sweep
- Candidate rows matching `(owner_email_lower = ? OR store_slug_lower = ?)` AND active status AND `expires_at <= now()` are locked in strictly ascending surrogate `id` order before updating `status = 'expired'`.
- **Deadlock Analysis:** Eliminates AB/BA lock cycles between concurrent cross-pair requests `(email1, slug2)` and `(email2, slug1)` because both sessions acquire locks in identical global `id` order. *(Ensure `billing:prune-checkouts`'s expiry sweep also locks `ORDER BY id FOR UPDATE` — confirmed in `FAILURE-RECOVERY.md:41`.)*

### 3.3 `FOR UPDATE SKIP LOCKED` Prune Query (`billing:prune-checkouts`)
- `SELECT id ... WHERE purpose = 'onboarding' AND pii_redacted_at IS NULL AND (...) ORDER BY id LIMIT <batch> FOR UPDATE SKIP LOCKED`, then re-checking `pii_redacted_at IS NULL AND status IN ('expired','cancelled','failed','fulfilled')` on the outer `UPDATE`:
  - **Idempotent:** Re-runs skip already-redacted rows, preserving the original `pii_redacted_at` audit timestamp.
  - **Race-safe:** If a concurrent late webhook holds the row lock to transition `expired → needs_reconciliation`, `SKIP LOCKED` skips it cleanly without blocking or corrupting PII. If the webhook commits first (`status = 'needs_reconciliation'`), the outer `status IN (...)` check also prevents redaction.

---

## 4. Cross-Doc Consistency Audit

Grep executed across all 8 active docs (`ADR-0034`, `ARCHITECTURE-ANALYSIS.md`, `IMPLEMENTATION-PLAN.md`, `FAILURE-RECOVERY.md`, `DATA-MODEL-PROPOSAL.md`, `WEBHOOK-FLOW.md`, `PAYMOB-STRIPE-COMPATIBILITY.md`, `TEST-STRATEGY.md`) plus header check on `REVISION-LOG.md`:

| Check | Command Pattern / Scope | Exact Finding | Status |
|---|---|---|---|
| Stale `(Rev 2)` / `(Rev 2.1)` headers | `grep -rnE '\(Rev 2(\.1)?\)'` (8 active docs) | **`NONE`** (0 matches). | **PASS** |
| Non-`2.2` `Rev 2` / `Rev 2.1` mentions | `grep -rnE 'Rev 2(\.1)?([^.0-9]\|$)'` (8 active docs) | Only **3** historical transition/review-history lines (`ADR-0034:16,17,39`). `REVISION-LOG.md:1` retains historical H1 `Rev 1 → Rev 2` before `## Rev 2 → Rev 2.1` (`L28`) and `## Rev 2.1 → Rev 2.2` (`L45`). | **PASS** *(cosmetic note in `ADR34-V22-003`)* |
| `PR 1`–`4` split directives | `grep -rnE 'PR[[:space:]]*[1-4]\|split into PR\|separate PR\|Draft PR'` | **4 matches**, ALL negative enforcement statements (`ADR-0034:451,511`, `ARCHITECTURE-ANALYSIS.md:7`, `IMPLEMENTATION-PLAN.md:5`). Zero split directives remain. | **PASS** |
| US `'canceled'` spelling | `grep -rnE '\bcanceled\b'` (8 active docs) | **8 matches**, ALL strictly referring to Stripe's external refund API status literal (`ADR-0034:213,345,356`, `DATA-MODEL-PROPOSAL.md:146`, `WEBHOOK-FLOW.md:113`, `PAYMOB-STRIPE-COMPATIBILITY.md:21,111,125`). Zero internal tenant/checkout `'canceled'` misspellings. | **PASS** |
| Test counts (`28` + `10`) | `ADR-0034`, `IMPLEMENTATION-PLAN.md`, `TEST-STRATEGY.md` | Exact **`28`** security tests (items `1.`–`28.` verified in `TEST-STRATEGY.md:44-71`) + **`10`** PG18 concurrency tests (items `1.`–`10.` verified in `TEST-STRATEGY.md:75-84`). | **PASS** |
| Base branch `556fe76` | `grep -rc '556fe76'` (8 active docs) | `ADR-0034` (`11`), `ARCHITECTURE-ANALYSIS.md` (`2`), `IMPLEMENTATION-PLAN.md` (`1`), `DATA-MODEL-PROPOSAL.md` (`1`), `TEST-STRATEGY.md` (`1`). `git rev-parse --verify 556fe76` = `556fe76c5cdd64909fe54403866742c601b32ce9`. | **PASS** |
| Governance invariants | `ADR-0034:3-7,23-26,506-509` | `Status: Proposed`, `Owner Approval: Pending`, `Implementation Authorization: Not Granted`, `Production Decision: NO-GO`, `MO7I-SEC-007` open. | **PASS** |
| `CurrencyHelper::resolveCode` ban | `grep -rn 'resolveCode'` (8 active docs) | **10 matches** across 6 docs — all explicitly forbidding reuse of `CurrencyHelper::resolveCode()` (`L34`). | **PASS** |
| `JOD` test-only label | `grep -rn 'JOD'` (8 active docs) | Explicitly marked test-only in `ADR-0034:441`, `IMPLEMENTATION-PLAN.md:60`, `PAYMOB-STRIPE-COMPATIBILITY.md:25`, `TEST-STRATEGY.md:30`. Defensive pre-flight SQL scan in `DATA-MODEL-PROPOSAL.md:316` (harmless). | **PASS** |
| `subscription.status` `'active','trialing'` | `PAYMOB-STRIPE-COMPATIBILITY.md:20` | Aligned to `subscription.status IN ('active','trialing')`. | **PASS** |
| `OVER_REFUND_DETECTED`, `refund.failed`, `has_more`, `starting_after` | All relevant docs | Consistent across `ADR-0034`, `DATA-MODEL-PROPOSAL.md`, `WEBHOOK-FLOW.md`, `PAYMOB-STRIPE-COMPATIBILITY.md`, `FAILURE-RECOVERY.md`, `IMPLEMENTATION-PLAN.md`, `TEST-STRATEGY.md`. | **PASS** |
| `is_void` vs `is_voided` sandbox note | All Paymob docs | Uniformly flagged as an `ADR34-R2-015` sandbox verification item. | **PASS** |

---

## 5. New Regressions / Residual Findings

**Count:** `0` Critical · `0` High · `0` Medium · `2` Low + `1` Low/Informational (implementation precision notes). No Rev 2.2 edit broke any prior security invariant or introduced a DDL/concurrency regression.

### `ADR34-V22-001` — **Low** | Async Stripe `refund.failed` Unwind State-Transition Guard Unspecified
- **Location:** `ADR-0034:345`, `WEBHOOK-FLOW.md:113`, `FAILURE-RECOVERY.md:18`, `DATA-MODEL-PROPOSAL.md:146`
- **Evidence:** Rev 2.2 specifies recomputing cumulative `status === 'succeeded'` refunds on `refund.failed` and says *"unwind async `refund.failed` cleanly"*, but does **not** state whether a previously `'refunded'` invoice reverts to `'paid'` when recomputed `refunded_amount_cents` drops below `amount_cents`, nor what guard protects tenant restoration.
- **Risk:** If an implementer leaves `invoice.status = 'refunded'` while `refunded_amount_cents = 0`, the ledger is self-contradictory and `changePlan()` rejects a legitimately paying tenant. Conversely, auto-restoring the tenant without checking `suspended_reason` could wrongly un-ban an `'admin_manual'` or `'grace_expired'` tenant!
- **Required Fix (during Stage 2 spec/implementation):** Specify explicitly: when `refund.failed` reduces `refunded_amount_cents < amount_cents` on an invoice previously marked `'refunded'` by a Stripe refund, revert `invoice.status` to `'paid'` (keeping P1 audit note if partial > 0); restore tenant `is_active = true`, `subscription_status = 'active'`, `suspended_reason = null` **only if** `suspended_reason === 'full_refund:' . $invoice->id && subscription_expires_at > now()`. Add a unit/feature assertion in Test #14.

### `ADR34-V22-002` — **Low** | Real-Code Trap: `SendOnboardingInvitationJob` "Password Already Set" Check vs `Str::random(12)`
- **Location:** `ADR-0034:142`, `DATA-MODEL-PROPOSAL.md:200`, `FAILURE-RECOVERY.md:30,60`, `IMPLEMENTATION-PLAN.md:38`, [`TenantProvisioningService.php:47`](../../../apps/backend/app/Services/TenantProvisioningService.php#L47)
- **Evidence:** Rev 2.2 directs `SendOnboardingInvitationJob::handle()` to *"skip minting if the user already has a password set"*. In real `TenantProvisioningService.php:47`, `$ownerPassword = (string) ($data['owner_password'] ?? $data['password'] ?? Str::random(12));` **always** writes a non-null hashed random password!
- **Risk:** A literal `users.password !== null` check would **skip sending every onboarding password-setup email**, locking out paying customers.
- **Required Fix (during Stage 2 implementation):** Never check `users.password !== null`. Determine completion strictly via `password_setup_tokens` (`EXISTS (... WHERE user_id = ? AND tenant_id = ? AND used_at IS NOT NULL)`) or a dedicated `password_set_at` / `must_set_password` column updated by `PasswordSetupController`.

### `ADR34-V22-003` — **Low / Informational** | Minor Cross-Doc & Implementation Precision Notes
1. **`TEST-STRATEGY.md:70` vs `ADR-0034:49` (`amount_cents IS NULL`):** `TEST-STRATEGY.md:70` reads *"or `refunded_amount_cents > 0` failing closed `402`"*, which is slightly stricter than `ADR-0034:49` / `IMPLEMENTATION-PLAN.md:46` (*"AND `refunded_amount_cents <= computed_cents`"* then checking `computed_cents - refunded_amount_cents >= expected_cents`). Align wording during test authoring.
2. **`billing:prune-checkouts` candidate predicate:** Add `AND purpose = 'onboarding'` so upgrade/renewal rows are never needlessly stamped with `pii_redacted_at`.
3. **Phase A `preRead === NULL` (`WEBHOOK-FLOW.md:130-137`):** Explicitly specify handling when a refund/dispute webhook arrives before the corresponding `platform_invoices` row commits (`503 RETRY_LATER` if event age `< 1h`, else `needs_reconciliation` — never run `api.order.id === invoice.paymob_order_id` against `null`).
4. **`TenantController::update()` partial payloads (`TenantController.php:209,212`):** Because `is_active` and `subscription_status` are `'sometimes'`, evaluate the effective post-update values (`$validated[...] ?? $tenant->...`) and force `is_active = false`, `grace_period_expires_at = null`, `suspended_reason = 'admin_manual'` when transitioning to `'suspended'` or `'cancelled'`.
5. **`REVISION-LOG.md:1` cosmetic header:** Top H1 still says `Phase 8.6.2 (Rev 1 → Rev 2)` (historical file title; body already logs Rev 2.1 and Rev 2.2 cleanly).

---

## 6. Final Verdict

```text
APPROVED WITH CONDITIONS
```

**Rationale:** Every single Phase 8.6.3 finding (`ADR34-V21-001`..`007`) and the mandatory `POLICY-SINGLE-PR` requirement have been thoroughly, coherently addressed across `ADR-0034 Rev 2.2` and all 8 supporting docs, with **0 Critical, 0 High, and 0 Medium** defects remaining. Approval is conditioned strictly on honoring the two concrete **Low** implementation-safety notes (`ADR34-V22-001`: async `refund.failed` unwind/restore guard; `ADR34-V22-002`: avoiding the `Str::random(12)` password check trap in `SendOnboardingInvitationJob`) plus the minor precision notes in `ADR34-V22-003`, alongside existing environmental validation gates (`ADR34-R2-015`: PG 18, Redis 7, Gotenberg 8.29, Paymob `is_void` vs `is_voided` & standalone lookup doc, Stripe `2025-03-31.basil` + `refund.failed`, non-`log` `mail.default`, Nginx `token` redaction, pre-flight SQL).

> **Governance Reminder:** **`APPROVED WITH CONDITIONS` does NOT constitute Owner Approval or Implementation Authorization.** `ADR-0034` remains `Status: Proposed`, `Owner Approval: Pending`, `Implementation Authorization: Not Granted`, `Production Decision: NO-GO`, and `MO7I-SEC-007` remains **OPEN**. No executable code, migration, test, or protected file (`BillingWebhookController.php`, `AGENTS.md:133`) may be modified until the repository owner explicitly approves `ADR-0034 Rev 2.2`, authorizes implementation strictly from **`integration/phase-8-critical-remediation @ 556fe76`** (Single Comprehensive PR policy), and lifts `AGENTS.md:133` for `BillingWebhookController.php` only.
