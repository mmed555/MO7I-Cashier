# MO7I-SEC-009 — Meta Cloud Webhook HMAC Verification & Nova AI Auto-Reply Tool Isolation

- **Finding ID:** `MO7I-SEC-009`
- **Severity:** Critical
- **Branch / Worktree:** `security/fix-MO7I-SEC-009` (branched from `90753df`, no commit/push/merge)
- **Status:** **Fixed**
- **Independent Review:** **APPROVED** (Round 2, subagent `dbe6f24cad16ea5dc986b89c7c86c1f6`)

---

## 1. Root Cause Summary

1. **Unauthenticated Meta Cloud Webhook Forgery (`MetaWebhookController::handle()`):**
   - `POST /api/webhooks/meta/{sessionId}` accepted unauthenticated webhook payloads without verifying `X-Hub-Signature-256` against the raw HTTP request body.
   - Any external attacker could spoof inbound messages into any tenant's WhatsApp inbox and trigger immediate `STOP`/`إلغاء` keyword processing (`whatsapp_opt_outs` DoS), as well as bind `current_tenant_id` prior to verifying authenticity.
   - Inbound change entries were not strictly bound to the session's configured `metadata.phone_number_id`, allowing cross-number payload injection when a session pinned a specific `phone_number_id`.
2. **Excessive Agency & Indirect Prompt Injection in Nova AI Auto-Reply (`WhatsAppAutomationService`, `NovaChatService`, `NovaToolRegistry`):**
   - External WhatsApp messages routed to `WhatsAppAutomationService::tryNovaAutoReply()` invoked `NovaChatService::run()` with all 7 internal ERP/financial tools (`sales_summary`, `top_products`, `treasury`, `stock`, `dead_stock`, `anomalies`, `customer_debts`), relying solely on prompt instructions not to disclose financial data.
   - `tryNovaAutoReply()` bypassed `NovaPlanGate`, `NovaAiLog` monthly quota accounting, `WhatsAppAntiBanGuard`, `WhatsAppOptOut` checks, and per-conversation/per-tenant rate limits.

---

## 2. Changes Made

| File | Change Summary |
|---|---|
| `apps/backend/app/Http/Controllers/Api/MetaWebhookController.php` | Enforced strict fail-closed per-session HMAC-SHA256 verification (`X-Hub-Signature-256` validated against `/^sha256=([0-9a-f]{64})$/i` over raw `$request->getContent()` using constant-time `hash_equals()`) via `resolveSigningSecret()` (strictly per-session `meta_config['app_secret']` → `webhook_secret`, with zero global fallback; returns `401` when missing or mismatched). Moved `app()->instance('current_tenant_id', $session->tenant_id)` strictly after signature verification succeeds. Enforced fail-closed `value.metadata.phone_number_id` binding (`hash_equals`) whenever the session configures an expected `phone_number_id` (dropping entries with missing/empty or mismatched `phone_number_id`). |
| `apps/backend/app/Services/Nova/NovaToolRegistry.php` | Introduced explicit least-agency tool profiles: `PROFILE_INTERNAL_ADMIN` (all 7 internal ERP tools) and `PROFILE_CUSTOMER_SUPPORT` (strictly allowlisting only `public_catalog_search`); unknown profiles fail closed to `[]`. Enforced profile + explicit `allowedTools` intersection at both `definitionsForProfile()` (LLM schema generation) and `execute()` (runtime tool dispatch, blocking hallucinated or injected tool calls server-side). Added `executePublicCatalogSearch()` with `is_scalar()` query validation, length (`100`) and limit (`1..10`) caps, LIKE wildcard escaping, parameterized bindings, `tenant_id` + `is_active = true` scoping, and minimal public output (`name`, `price`, boolean `in_stock` only — zero cost/stock quantities/financials). |
| `apps/backend/app/Services/Nova/NovaChatService.php` | Updated `run()` to accept explicit `$toolProfile` and `?array $allowedTools`, generating schemas solely via `NovaToolRegistry::definitionsForProfile()` and passing the same profile/allowlist into `NovaToolRegistry::execute()` during the tool-call loop, while applying a hardened customer-support system prompt with explicit untrusted-user-input boundaries when running in `PROFILE_CUSTOMER_SUPPORT`. |
| `apps/backend/app/Services/WhatsApp/WhatsAppAutomationService.php` | Updated `tryNovaAutoReply()` to invoke `NovaChatService::run()` strictly with `NovaToolRegistry::PROFILE_CUSTOMER_SUPPORT`, enforce `NovaPlanGate::check()` and `NovaAiLog` monthly quota accounting (`whatsapp_auto_reply`), check `WhatsAppOptOut` and `WhatsAppAntiBanGuard::canSend()` before dispatching replies, and apply per-conversation (`5 / 600s`) and per-tenant (`60 / 600s`) cache rate limits. |
| `apps/backend/tests/Feature/WhatsAppPhase3And4Test.php` | Updated Meta webhook test fixtures to configure per-session `meta_config.app_secret`, sign payloads with valid `X-Hub-Signature-256`, and include matching `metadata.phone_number_id`. |
| `apps/backend/tests/Feature/Security/MetaWebhookAndNovaIsolationTest.php` | Added 9 dedicated security regression tests covering unsigned/invalid/missing-secret Meta webhook rejection (`401`, even when global `services.meta.app_secret` is set), missing/mismatched vs. matching `metadata.phone_number_id` fail-closed enforcement, valid HMAC inbound processing, `PROFILE_CUSTOMER_SUPPORT` schema & execution hard-blocking of all 7 internal ERP tools, `public_catalog_search` tenant/active/minimal-field scoping, and end-to-end WhatsApp auto-reply isolation, quota enforcement, and rate limiting. |

---

## 3. TDD & Verification Evidence

### RED Phase (Before Fix)
- `MetaWebhookAndNovaIsolationTest` (initial 3 core security tests): **3/3 failing** cleanly against baseline `90753df`, confirming unauthenticated Meta webhook `200 OK` + inbox/opt-out injection, exposure of all 7 internal ERP tools in `customer_support` context, and unrestricted `tryNovaAutoReply()` execution.

### GREEN Phase (After Fix & Independent Review Rounds 1–2)
Executed in isolated PHPUnit runner (`APP_ENV=testing DB_CONNECTION=sqlite DB_DATABASE=:memory:`):
- `MetaWebhookAndNovaIsolationTest.php` + `WhatsAppPhase3And4Test.php` + `WasenderWhatsAppProviderTest.php` + `WhatsAppRateLimitQueueTest.php`: **31/31 passed (276 assertions)**.
- `WhatsAppAutomationTest.php` (excluding pre-existing baseline failure on `90753df` noted below): **15/15 passed (99 assertions)**.
- **Total:** **46/46 passed (375 assertions)**.

### Pre-Existing Baseline Failures on `90753df` (Not Caused by Remediation)
- `WhatsAppAutomationTest::test_seed_default_arabic_templates_is_idempotent`: expects `created_count === 6` whereas baseline `90753df` seeds `20` default templates.
- `NovaAiTest` and `NovaProviderTest`: test fixtures create a `User` without `user_type` (defaulting to `cashier`) while baseline `routes/api.php` already gates Nova endpoints with `store_manager` (`CASHIER_ACCESS_DENIED`).

---

## 4. Protected Paths & Scope Compliance
- Zero edits to `AuthController.php`, `BillingWebhookController.php`, `config/sanctum.php`, `routes/api.php`, migrations, lockfiles, or CI workflows.
- `main` (`90753df`) untouched.
