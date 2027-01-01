# ADR-0034 Rev 2.2.2 — Implementation Handoff Plan & Repository Safety

- **Date (UTC):** `2027-01-01`
- **Phase:** 8.6.8 — Implementation Handoff Preparation (Planning & Read-Only Verification ONLY)
- **Design Reference:** [`docs/adr/0034-billing-webhook-security.md`](../../../docs/adr/0034-billing-webhook-security.md) (`Rev 2.2.2`)
- **Independent Review:** `APPROVED` ([`REV-2.2.2-VERIFICATION.md`](./REV-2.2.2-VERIFICATION.md) & [`REV-2.2.2-FINAL-CLOSURE.md`](./REV-2.2.2-FINAL-CLOSURE.md))
- **No Files Moved, No Code Edited, No Git Mutations Executed.**

---

## 1. Governance Status Summary

```text
ADR-0034 Status:              Proposed
Owner Approval:               Pending
Implementation Authorization: Not Granted
MO7I-SEC-007:                 Partially Fixed
Required Base Branch:         integration/phase-8-critical-remediation @ 556fe76
Delivery Policy:              Single Comprehensive PR (NO PR 1–4 split, NO Draft PR)
Production Decision:          NO-GO
```

*Independent reviewer approval does NOT constitute Owner Approval or Implementation Authorization.*

---

## 2. Source of Approved Design & SHA-256 Baseline

**Source Workspace:** `/root/github.com/mmed555/MO7I-Cashier` (`main @ 90753df`, all 9 docs currently **Untracked**)

| # | File | Bytes | Last Modified (UTC) | SHA-256 |
|---:|---|---:|---|---|
| 1 | `docs/adr/0034-billing-webhook-security.md` | 79,279 | `2027-01-01 13:37:49` | `628a22a42b8f37d935235141e53f9e001d18646c3a0f002bcf8b1030a09b3aa3` |
| 2 | `security-audit/remediation/billing-adr/DATA-MODEL-PROPOSAL.md` | 26,284 | `2027-01-01 13:04:09` | `04dfa83c4b06b558d8b8ba73efcb3287ad09da23ccff0b2ed9b8d01ff1afecc5` |
| 3 | `security-audit/remediation/billing-adr/WEBHOOK-FLOW.md` | 25,381 | `2027-01-01 13:04:09` | `ff1e174028e6a8583721a145ed99031ff9ecb333ae5fcad8b20a9d5aa3e7daa6` |
| 4 | `security-audit/remediation/billing-adr/IMPLEMENTATION-PLAN.md` | 18,986 | `2027-01-01 13:04:30` | `6fd99045f5b62f21d2724ca83f118e421768a0f3226a3d78ad857e581adc7967` |
| 5 | `security-audit/remediation/billing-adr/TEST-STRATEGY.md` | 16,124 | `2027-01-01 13:04:30` | `c846b78b1eb12c939060351997e946942450e2d94922b1f82916e23d9dbf9c31` |
| 6 | `security-audit/remediation/billing-adr/FAILURE-RECOVERY.md` | 15,914 | `2027-01-01 13:04:30` | `dbb572725957d14d166f6ebf5f4e1110e8dae51821acb8a5ff08e8021b777b5d` |
| 7 | `security-audit/remediation/billing-adr/PAYMOB-STRIPE-COMPATIBILITY.md` | 19,813 | `2027-01-01 13:04:30` | `e1628f4f6e9ab60e06b2a5c7b033d1304826622cd7d2d27344d27f922e6a0561` |
| 8 | `security-audit/remediation/billing-adr/ARCHITECTURE-ANALYSIS.md` | 5,830 | `2027-01-01 13:37:49` | `f6a7f9fcd9e4613be2827e03eab804eac4917d110e39e230bbfa837ff13c3a9e` |
| 9 | `security-audit/remediation/billing-adr/REVISION-LOG.md` | 33,509 | `2027-01-01 13:04:30` | `cacffcda40f16adf39a6826f3207b6475e751d5232dd9f601d0d77b8e83cf7e6` |
| — | `security-audit/remediation/billing-adr/REV-2.2.2-VERIFICATION.md` | 11,065 | `2027-01-01 13:05:04` | `01b40e80c6600d8aec6dff38e987e22a8700b20145aa922298919b3a98b794b5` |
| — | `security-audit/remediation/billing-adr/REV-2.2.2-FINAL-CLOSURE.md` | 6,434 | `2027-01-01 13:37:58` | `8f206c1b0663bf3bf8b972fd67e2662a16daba97e57debda71565408341c6cda` |

---

## 3. Execution Worktree Status

- **Path:** `/root/.t3/userdata/providers/antigravity/64cac170c477f40591d26aa6c72323bd015c9b62b212c83ae59511ee66f5b7cf/antigravity-acp/worktrees/80666abf-bbaa-428b-bebd-e1600c161fbe/integration-phase-8-critical-remediation`
- **Branch:** `integration/phase-8-critical-remediation`
- **HEAD Commit:** `556fe76c5cdd64909fe54403866742c601b32ce9`
- **Working Tree:** Completely clean (`## integration/phase-8-critical-remediation`, `git diff --stat` empty, zero local modifications).
- **Presence of the 9 Docs:** **All 9 are ABSENT** in the integration worktree — zero filename or content conflicts.

---

## 4. Classification of Documentation (Categories A / B / C)

| File / Group | Category | Needed by Impl? | Needed by Reviewer? | Repo/Git Allowed? | Sensitive Data? | Action |
|---|---|---|---|---|---|---|
| `docs/adr/0034-billing-webhook-security.md` | **A** (Approved Design) | Yes | Yes | **Yes** (include in final PR) | No | Move to `docs/adr/` on implementation branch |
| `DATA-MODEL-PROPOSAL.md`, `WEBHOOK-FLOW.md`, `IMPLEMENTATION-PLAN.md`, `TEST-STRATEGY.md`, `FAILURE-RECOVERY.md`, `PAYMOB-STRIPE-COMPATIBILITY.md`, `ARCHITECTURE-ANALYSIS.md`, `REVISION-LOG.md` | **A** (Approved Design) | Yes | Yes | **Optional / Internal** *(keep outside GitHub PR unless owner approves docs path)* | Review before committing (contains internal line refs & attack-surface table) | Keep internal or copy read-only to local implementation workspace |
| `REV-2.2.2-VERIFICATION.md`, `REV-2.2.2-FINAL-CLOSURE.md`, `REV-2.2.1-VERIFICATION.md`, `REV-2.2-DELTA-REVIEW.md`, `DELTA-REVIEW.md`, `FINAL-APPROVAL-REVIEW.md`, `INDEPENDENT-ADR-REVIEW.md` | **B** (Review & Verification) | No | Yes | **No** (keep outside PR) | Low–Medium (internal finding IDs & paths) | Keep strictly outside Git |
| All other `security-audit/` files (`09-findings/`, `remediation/`, exploitation details, raw audit notes) | **C** (Sensitive Security Audit) | No | No (except scoped remediation brief) | **Strictly NO** | **Yes** (unpatched vuln details, exploit paths, internal architecture) | **MUST remain outside Git & GitHub permanently** |

---

## 5. Safe Transfer Plan (Future — DO NOT EXECUTE NOW)

1. **Files permitted into final Git PR:** `docs/adr/0034-billing-webhook-security.md` *(and code/migrations/tests from Stages 1–4)*.
2. **Files kept outside Git:** All of `security-audit/` (Category B & C, plus internal Category A working specs unless owner explicitly requests a redacted docs folder).
3. **Pre-transfer check:** Confirm SHA-256 of every source file in `/root/github.com/mmed555/MO7I-Cashier` matches Section 2 above.
4. **Copy (never move/delete source):** Copy `docs/adr/0034-billing-webhook-security.md` into the clean execution worktree only **after** Owner Approval & Implementation Authorization, verifying target path does not already exist (no blind overwrite).
5. **Post-transfer check:** Re-run `sha256sum` at destination and assert exact match against Section 2.
6. **Original preservation:** Leave `/root/github.com/mmed555/MO7I-Cashier/security-audit/` intact as the immutable local audit archive.
7. **PR hygiene gate:** Before opening the final single PR, run `git status --short` and `git diff --name-only 556fe76` to guarantee **zero** `security-audit/` files or secrets enter the PR.

---

## 6. Internal Implementation Stages (Single Comprehensive PR)

All 4 stages execute sequentially on a single approved branch created from `integration/phase-8-critical-remediation @ 556fe76`:

| Stage | Goal | Key Files | Dependencies | Risks | Required Verification | Stop Gate |
|---|---|---|---|---|---|---|
| **Stage 1** | Schema, config, routing isolation & hygiene | `config/services.php`, `SystemSetting.php`, `TenantSubdomain.php`, `IdentifyTenant.php`, `bootstrap/app.php`, `AuditLogService.php`, 6 additive migrations, 4 models | Owner approval + auth from `556fe76` | PG `CONCURRENTLY` index failure, `DECIMAL(12,3)` widening, `CHECK` constraints | Pre-flight SQL checks, migration up/down on PG 18 & SQLite `>= 3.35`, `indisvalid = true` | Stop on any duplicate data or `indisvalid = false` |
| **Stage 2** | Services, jobs, ops commands & writer hardening | `CurrencyAmount`, verifiers/normalizers, `PaymobInquiryClient`, `BillingFulfillmentService`, `CheckoutService`, `BillingCheckoutController`, `ExpireStripeCheckoutSessionJob`, `SendOnboardingInvitationJob`, `PasswordSetupController`, `PasswordResetController`, `SignupController`, `TenantProvisioningService`, `TenantController.php` *(TOCTOU + lock)*, `CheckTenantSubscriptions`, `PlatformInvoiceController`, `StoreSettingsController`, CLI commands, `routes/console.php` | Stage 1 | Lock-order regressions, outbound HTTP inside TX, Paymob/Stripe API contract drift | Unit tests (`StripeWebhookVerifierTest`, `PaymobWebhookVerifierTest`, `CurrencyAmountTest`, `AuditLogServiceRedactionTest`) | Stop on any HTTP-inside-TX or lock-order violation |
| **Stage 3** | Protected cutover + full security & PG 18 test suite | **`BillingWebhookController.php` (`AGENTS.md:133`)**, `routes/api.php`, `BillingWebhookTest`, `SuperAdminBillingAndCmsTest`, `BillingWebhookSecurityTest` (**28**), PG 18 concurrency (**10**) | Stage 2 + **explicit `AGENTS.md:133` owner sign-off** | Regression on live billing webhooks, fail-open reintroduction | Full PHPUnit on PG 18 (`>= 503` + unit + **28** security + **10** concurrency), `config:cache` test | Stop immediately if any Critical/High defect or failed test |
| **Stage 4** | Web checkout & onboarding password-setup UI | `apps/web/src/app/admin/settings/subscription/page.tsx`, `apps/web/src/app/setup-password/page.tsx` | Stage 3 | Referrer/log leakage of setup token | `npm run typecheck`, `npm --workspace=@mo7i/web run build`, `Referrer-Policy: no-referrer` check | Stop on typecheck/build failure |

---

## 7. Protected File Requirements (`AGENTS.md:133`)

- **Protected Rule (`AGENTS.md` §4.3, line 133):**
  > `- Direct payment webhook verification logic`
- **Affected File:** `apps/backend/app/Http/Controllers/Api/BillingWebhookController.php`
- **Untouched Protected Files:** `AuthController.php`, `config/sanctum.php`, `.github/workflows/`, hardware printer driver core.
- **Required Before Editing `BillingWebhookController.php`:**
  1. Explicit Owner Approval of `ADR-0034 Rev 2.2.2`.
  2. Separate explicit Implementation Authorization starting from `integration/phase-8-critical-remediation @ 556fe76`.
  3. Explicit owner sign-off lifting `AGENTS.md:133` **strictly** for `BillingWebhookController.php` only.
  *(Design approval alone does NOT lift this protection.)*

---

## 8. Single Comprehensive PR Policy

- **ONE single comprehensive PR** only at the end of all 4 internal stages.
- **Prohibited:** PR per stage, PR per finding, Draft PR, or PR 1–4 split.
- Final PR creation requires explicit separate owner approval after tests, independent code review, zero Critical/High findings, and clean diff inspection. Merge requires another separate owner approval.

---

## 9. Risks & Conflicts Identified

1. **Branch Divergence:** `main @ 90753df` lacks `StoreSettingsController::changePlan()` hardening (`2b138ab`). Never branch from `main`.
2. **Untracked Archive Risk:** `security-audit/` sits inside the main workspace (`88` files, `~92k` lines) with no `.gitignore` rule — risk of accidental `git add .` committing sensitive audit reports.
3. **Environmental Gates (`ADR34-R2-015`):** PG 18, Redis 7, Paymob regional URL/`integration_id`/`is_void` vs `is_voided`, Stripe `2025-03-31.basil` pin, non-`log` `mail.default`, Nginx `token` redaction, and pre-flight SQL checks remain pending runtime validation.

---

## 10. Final Stop Gate

Waiting for explicit owner approval before any file transfer, branch creation, code edit, or PR action.
