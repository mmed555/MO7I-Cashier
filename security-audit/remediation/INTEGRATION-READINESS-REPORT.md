# MO7I Cashier — Critical Remediation Integration Readiness Report

- **Review Date:** 2026-12-31
- **Audit Scope:** Phase 8 Critical Remediation Branches (`security/fix-MO7I-SEC-001` through `007`, `009`, `010`)
- **Verified Main Base Commit:** `90753df47a4f7a25236c302076c2172f57a343ca` (`main`, local)
- **Verified Remote Main Commit:** `6198e4c470839b34ee7d4d94d0bd133d8a5b14ad` (`origin/main` — **1 commit ahead of local `main`**)
- **Mode:** Strictly Read-Only Audit (zero merges, cherry-picks, commits, pushes, code edits, or worktree modifications executed)
- **Final Integration Readiness Decision:** **`READY WITH BLOCKERS`**

---

## 1. Git State

Direct verification against `/root/github.com/mmed555/MO7I-Cashier` and all linked worktrees reveals three critical Git facts that **must** be handled before any merge command is run:

| Property | Measured Value | Readiness Impact |
|---|---|---|
| Local `main` HEAD | `90753df` (`fix(whatsapp): include queued status in WhatsAppMessageLog type (#275)`) | Clean of tracked modifications; contains **only** untracked `security-audit/` (55 files prior to this report). |
| `origin/main` HEAD | `6198e4c` (`feat(whatsapp): add message selection and bulk/single resend (#276)`) | **1 commit ahead of local `main` (`0` behind / `1` ahead).** Touches 11 files, including **3 files overlapping** with the remediation branches (`routes/api.php`, `InvoiceTemplatesAndPdfTest.php`, `SuperAdminPlansAndDevicesTest.php`). |
| Remediation Branch Commits | **0 commits ahead of `90753df` on ALL 9 branches** | **Blocker:** Every single remediation edit (50 tracked file modifications + 9 untracked `tests/Feature/Security/*.php` files) currently exists only as **uncommitted working-tree state** inside each worktree. Running `git merge` right now would merge nothing (no-op). |
| Stashes | `0` stashes | Clean. |
| Protected Paths Scan | **`0` hits across all 9 worktrees** | Verified zero edits to `BillingWebhookController.php`, `AuthController.php`, `config/sanctum.php`, printer driver core, `database/migrations/`, lockfiles, `.github/workflows/`, and `AGENTS.md`. |
| Total Repository Worktrees | **15 total** (`main` + 9 security worktrees + 5 unrelated pre-existing worktrees) | Unrelated worktrees (`feat/whatsapp-rate-limit-queue` @ `957f258`, `fix/homepage-windows-download-url` @ `8c026cc`, `feat/whatsapp-bulk-resend` @ `ab8e0f2`, `t3/50b563b3` @ `90753df`, `feat/customer-credit-payout` @ `2af9a97`) are isolated and unaffected. |

### `origin/main` (`6198e4c`) Overlap Breakdown
Commit `6198e4c` modifies 11 files (`WhatsAppController.php`, `routes/api.php`, 7 backend test files, `whatsapp-hub.tsx`, `whatsapp.ts`). Exact overlaps with Phase 8 branches:
1. `apps/backend/routes/api.php` (line 732: adds `POST /api/whatsapp/logs/resend`) — **Non-overlapping** with `002` (lines 607–613) and `010` (lines 111–125).
2. `apps/backend/tests/Feature/InvoiceTemplatesAndPdfTest.php` (line 51: adds `'user_type' => 'admin'`) — **Identical 1-line addition** as `MO7I-SEC-010` (trivial dedup/auto-merge).
3. `apps/backend/tests/Feature/SuperAdminPlansAndDevicesTest.php` (line 432: adds `'code' => 'MAIN'` on branch insert) — **Non-overlapping** with `003` and `005`, and **positively resolves** the SQLite `branches.code NOT NULL` failure that was previously skipped in `003` and `005`.
4. `NovaAiTest.php`, `NovaProviderTest.php`, and `WhatsAppAutomationTest.php` — Fixes the 3 pre-existing baseline test failures documented in `MO7I-SEC-009.md`.

---

## 2. Branch Inventory

All 9 worktrees reside under:
`/root/.t3/userdata/providers/antigravity/64cac170c477f40591d26aa6c72323bd015c9b62b212c83ae59511ee66f5b7cf/antigravity-acp/worktrees/80666abf-bbaa-428b-bebd-e1600c161fbe/`

| # | Branch | Worktree Directory | Base / HEAD | Commits Ahead | Staged | Unstaged Modified | Untracked New | Diff Size (Tracked) | Unexpected / Protected Files |
|---|---|---|---|---:|---:|---:|---:|---|---|
| 1 | `security/fix-MO7I-SEC-001` | `security-fix-MO7I-SEC-001` | `90753df` | 0 | 0 | 4 | 1 | `+287 / -64` | None (0) |
| 2 | `security/fix-MO7I-SEC-002` | `security-fix-MO7I-SEC-002` | `90753df` | 0 | 0 | 5 | 1 | `+372 / -68` | None (0) |
| 3 | `security/fix-MO7I-SEC-003` | `security-fix-MO7I-SEC-003` | `90753df` | 0 | 0 | 14 | 1 | `+276 / -113` | None (0) |
| 4 | `security/fix-MO7I-SEC-004` | `security-fix-MO7I-SEC-004` | `90753df` | 0 | 0 | 4 | 1 | `+268 / -13` | None (0) |
| 5 | `security/fix-MO7I-SEC-005` | `security-fix-MO7I-SEC-005` | `90753df` | 0 | 0 | 7 | 1 | `+911 / -155` | None (0) |
| 6 | `security/fix-MO7I-SEC-006` | `security-fix-MO7I-SEC-006` | `90753df` | 0 | 0 | 2 | 1 | `+655 / -199` | None (0) |
| 7 | `security/fix-MO7I-SEC-007` | `security-fix-MO7I-SEC-007` | `90753df` | 0 | 0 | 2 | 1 | `+101 / -5` | None (0; `BillingWebhookController.php` untouched) |
| 8 | `security/fix-MO7I-SEC-009` | `security-fix-MO7I-SEC-009` | `90753df` | 0 | 0 | 5 | 1 | `+292 / -27` | None (0) |
| 9 | `security/fix-MO7I-SEC-010` | `security-fix-MO7I-SEC-010` | `90753df` | 0 | 0 | 7 | 1 | `+1013 / -137` | None (0) |

---

## 3. Changed Files Matrix

Across the 9 branches, **50 unique file paths** are modified or created (`41` unique modified tracked files + `9` new security test files). **5 files** are shared between two or more remediation branches, and **3 files** overlap with `origin/main` (`6198e4c`):

| File Path | 001 | 002 | 003 | 004 | 005 | 006 | 007 | 009 | 010 | `origin/main` (`6198e4c`) | Overlap Type |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|---|
| `apps/backend/app/Http/Middleware/IdentifyTenant.php` | **M** | | **M** | **M** | | | | | | | **Shared (3 branches — Textual + Logical)** |
| `apps/backend/app/Models/Scopes/TenantScope.php` | **M** | **M** | | **M** | | | | | | | **Shared (3 branches — Textual + Silent Regression Risk)** |
| `apps/backend/app/Http/Middleware/EnsureSuperAdmin.php` | | | **M** | **M** | | | | | | | **Shared (2 branches — Textual + Ordering Logic)** |
| `apps/backend/routes/api.php` | | **M** | | | | | | | **M** | **M** | **Shared (2 branches + `origin/main` — Non-overlapping)** |
| `apps/backend/tests/Feature/SuperAdminPlansAndDevicesTest.php` | | | **M** | | **M** | | | | | **M** | **Shared (2 branches + `origin/main` — Non-overlapping)** |
| `apps/backend/tests/Feature/InvoiceTemplatesAndPdfTest.php` | | | | | | | | | **M** | **M** | **Overlap w/ `origin/main` (Identical 1-line edit)** |
| `apps/backend/app/Http/Middleware/ActionPermissionMiddleware.php` | M | | | | | | | | | | Disjoint |
| `apps/backend/app/Http/Middleware/EnsureStoreManager.php` | M | | | | | | | | | | Disjoint |
| `apps/backend/app/Http/Controllers/Api/MaintenanceTicketController.php` | | M | | | | | | | | | Disjoint |
| `apps/backend/app/Http/Controllers/Api/WarrantyController.php` | | M | | | | | | | | | Disjoint |
| `apps/backend/app/Models/MaintenanceTicket.php` | | M | | | | | | | | | Disjoint |
| `apps/backend/app/Http/Controllers/Api/SuperAdmin/KillSwitchController.php` | | | M | | | | | | | | Disjoint |
| `apps/backend/routes/super_admin*.php` (8 route files) | | | M | | | | | | | | Disjoint |
| `apps/backend/tests/Feature/SuperAdminAuthTest.php` | | | M | | | | | | | | Disjoint |
| `apps/backend/tests/Feature/SuperAdminOpsTest.php` | | | M | | | | | | | | Disjoint |
| `apps/backend/app/Http/Controllers/Api/SuperAdmin/ImpersonationController.php` | | | | M | | | | | | | Disjoint |
| `apps/backend/app/Http/Controllers/Api/SyncController.php` | | | | | M | | | | | | Disjoint |
| `apps/backend/app/Models/RegisteredDevice.php` | | | | | M | | | | | | Disjoint |
| `apps/backend/app/Services/Inventory/InventoryLedgerService.php` | | | | | M | | | | | | Disjoint |
| `apps/backend/tests/Feature/BrandAndBarcodeRegistryTest.php` | | | | | M | | | | | | Disjoint |
| `apps/backend/tests/Feature/InventoryLedgerServiceTest.php` | | | | | M | | | | | | Disjoint |
| `apps/backend/tests/Feature/SyncAuthContractTest.php` | | | | | M | | | | | | Disjoint |
| `apps/backend/app/Http/Controllers/Api/SalesController.php` | | | | | | M | | | | | Disjoint |
| `apps/backend/app/Http/Controllers/Api/TreasuryController.php` | | | | | | M | | | | | Disjoint |
| `apps/backend/app/Http/Controllers/Api/StoreSettingsController.php` | | | | | | | M | | | | Disjoint |
| `apps/backend/tests/Feature/QaAuditFixesUnit1Test.php` | | | | | | | M | | | | Disjoint |
| `apps/backend/app/Http/Controllers/Api/MetaWebhookController.php` | | | | | | | | M | | | Disjoint |
| `apps/backend/app/Services/Nova/NovaChatService.php` | | | | | | | | M | | | Disjoint |
| `apps/backend/app/Services/Nova/NovaToolRegistry.php` | | | | | | | | M | | | Disjoint |
| `apps/backend/app/Services/WhatsApp/WhatsAppAutomationService.php` | | | | | | | | M | | | Disjoint |
| `apps/backend/tests/Feature/WhatsAppPhase3And4Test.php` | | | | | | | | M | | | Disjoint |
| `apps/backend/app/Services/Printing/CustomHtmlSanitizer.php` | | | | | | | | | M | | Disjoint |
| `apps/backend/app/Services/Printing/InvoiceTemplateRenderer.php` | | | | | | | | | M | | Disjoint |
| `apps/backend/app/Services/Printing/Renderers/ChromiumPdfRenderer.php` | | | | | | | | | M | | Disjoint |
| `apps/backend/resources/views/printing/document.blade.php` | | | | | | | | | M | | Disjoint |
| `deploy/gotenberg-compose.yml` | | | | | | | | | M | | Disjoint |
| `apps/backend/tests/Feature/Security/*.php` (9 new test files — 1 per branch) | A | A | A | A | A | A | A | A | A | | Disjoint |

---

## 4. Shared Files Conflict Analysis

Line-by-line diff verification of the 5 shared files in `CRITICAL-REMEDIATION-REPORT.md` (plus `InvoiceTemplatesAndPdfTest.php` against `origin/main`) uncovered **three concrete textual+logical conflicts** where naive conflict resolution would **silently revert a security fix**:

### 4.1 `apps/backend/app/Models/Scopes/TenantScope.php` (`001`, `002`, `004`) — **CRITICAL SILENT-REGRESSION RISK**
- **Exact Hunks:**
  - `002` (lines 54–61): Removes `'api/maintenance-tickets/track/*'`, `'api/warranties/check'`, and `'api/warranties/check/*'` from `$request->is(...)` exemption list. Clean merge (4 lines above the `super_admin` guard).
  - `001` (lines 64–70): Replaces `if (auth()->hasUser() && (auth()->user()?->user_type ?? null) === 'super_admin')` with an added `&& (bool) (auth()->user()?->is_active ?? false)` guard.
  - `004` (lines 64–81): Replaces the **exact same `if` line** with `&& !$request->attributes->has('impersonation_session')` plus `$isImpersonationToken` (`abilities` / `impersonation:` name prefix) inspection — **without** `(bool) (auth()->user()?->is_active ?? false)`.
- **Logical Conflict / Regression Risk:** If merge resolution chooses `004`'s block over `001`'s, **the inactive `super_admin` TenantScope bypass fix (`MO7I-SEC-001` F-01) is silently undone**. Conversely, choosing `001` over `004` re-opens impersonation global-scope escape (`MO7I-SEC-004`).
- **Required Merged Invariant:** Combine all three guards into one condition:
  - Keep `002`'s removed tracking paths.
  - Allow the `super_admin` global-scope bypass **only** when `auth()->hasUser() && user_type === 'super_admin' && (bool) is_active === true && !$request->attributes->has('impersonation_session') && !$isImpersonationToken`.

### 4.2 `apps/backend/app/Http/Middleware/IdentifyTenant.php` (`001`, `003`, `004`) — **HIGH-RISK TEXTUAL + LOGICAL CONFLICT**
- **Exact Hunks:**
  - `001` (lines 17–50, 81–150, 296–450): Resets container/config bindings at request start (`forgetInstance`), rejects `!$user->is_active` immediately (`403 ACCOUNT_INACTIVE`), enforces authoritative tenant binding for both `$impersonationSession` and authenticated non-super-admin users via `rejectMismatchedTenantSelectors()`, adds PostgreSQL 18 `ctype_digit()` guard on `X-Tenant-ID`, normalizes host `:port` and trailing `.`, and prioritizes exact custom `domain` over `subdomain`.
  - `003` (lines 61–67): Exempts active platform `owner` (`$user && $user->isSuperAdmin() && $user->is_active && $user->platform_role === 'owner'`) from `user`-scoped KillSwitch lockout.
  - `004` (lines 33–39, 50–67, 81–112, 296–444):
    1. Expands impersonation token detection to also match `tenant:impersonate` ability and `impersonation:` token name prefix.
    2. Adds `$tokenExpired` validation on `$token->expires_at` (`401 IMPERSONATION_EXPIRED`).
    3. Adds explicit `if (!$tenant) { return 403 TENANT_MISMATCH; }` when the impersonated tenant record no longer exists (whereas `001` falls through with `$tenant = null`).
    4. Introduces a parallel helper `hasConflictingTenantSelectorForImpersonation()` with comma-separated header splitting (`explode(',', $entry)`) — duplicating `001`'s `rejectMismatchedTenantSelectors()` but **lacking** `001`'s `ctype_digit()` BIGINT guard and normal-user enforcement.
- **Logical Conflicts & Invariants to Preserve:**
  - **Do NOT accept `004`'s lines 81–112 over `001`:** Doing so would drop `001`'s authoritative binding for normal tenant users (`elseif ($user && !$isSuperAdmin)`), re-opening `MO7I-SEC-001`!
  - **Consolidate duplicate selector validators:** Retain `001`'s unified `rejectMismatchedTenantSelectors()` + `normalizedHeaderValues()`, enhance `normalizedHeaderValues()` with `004`'s comma-splitting (`explode(',', $value)`), keep `004`'s `if (!$tenant) -> 403` guard inside the `if ($impersonationSession)` branch, and retain `004`'s expanded `$hasImpersonationAbility` + `$tokenExpired` checks.
  - **Verify `003` × `004` KillSwitch interaction:** `003`'s `$isPlatformOwner` exemption applies strictly to `user`-scoped KillSwitches (line 64). On `main` (`IdentifyTenant.php:154, 176, 221`), `global`, `device`, and `tenant` KillSwitches already evaluate `(!$isSuperAdmin || $impersonationSession !== null)` — so an impersonating `owner` remains properly subject to `global`/`device`/`tenant` KillSwitches while still immune to `user`-scoped self/owner lockout.

### 4.3 `apps/backend/app/Http/Middleware/EnsureSuperAdmin.php` (`003`, `004`) — **TEXTUAL CONFLICT + EXECUTION-ORDER REQUIREMENT**
- **Exact Hunks:**
  - `003` (lines 42–67): Replaces `if (!empty($roles) && !$user->hasPlatformRole($roles))` with strict `User::PLATFORM_ROLES` check + comma/pipe role normalization defaulting empty/malformed `$roles` to `['owner']` (`403 INSUFFICIENT_PLATFORM_ROLE`).
  - `004` (lines 42–51, 58–102): Inserts `if ($this->isImpersonationContext($request, $user) && !$this->isAllowedImpersonationEndRoute($request))` (`403 IMPERSONATION_SUPER_ADMIN_FORBIDDEN`) immediately above line 44, plus helper methods.
- **Logical Ordering Requirement (Critical):**
  - **`004`'s impersonation block MUST execute BEFORE `003`'s platform-role block.**
  - *Why:* If `003` ran first and an impersonating `support` user attempted an `owner`-only route (e.g., `GET /api/super-admin/backups`), middleware would return `INSUFFICIENT_PLATFORM_ROLE` instead of `IMPERSONATION_SUPER_ADMIN_FORBIDDEN` (breaking `ImpersonationIsolationTest` and obscuring impersonation abuse telemetry).
  - Running `004` first immediately blocks all Super-Admin routes except `POST ImpersonationController@end` with `IMPERSONATION_SUPER_ADMIN_FORBIDDEN`, and allows `POST /api/super-admin/impersonation/end` to fall through to `003`'s `super_admin:owner,support` check — preserving both fixes and frontend `ImpersonationBanner.tsx` compatibility.

### 4.4 `apps/backend/routes/api.php` (`002`, `010`, + `origin/main` `6198e4c`) — **LOW RISK**
- `010`: Lines 111–125 (`preview-html`, `preview-pdf` moved inside `store_manager` + `can_action:settings_general` with throttles; `print/report/pdf` throttled).
- `002`: Lines 607–613 (`maintenance-tickets/track/{ticketNumber}` and `warranties/check` throttled).
- `origin/main` (`6198e4c`): Line 732 (`POST /api/whatsapp/logs/resend`).
- **Assessment:** Completely disjoint line ranges; zero textual or logical conflict.

### 4.5 `apps/backend/tests/Feature/SuperAdminPlansAndDevicesTest.php` (`003`, `005`, + `origin/main` `6198e4c`) — **LOW RISK**
- `origin/main` (`6198e4c`): Line 432 (`'code' => 'MAIN'`).
- `003`: Lines 150, 228, 300, 453, 640 (`createSuperAdmin('admin')` → `createSuperAdmin('owner')`).
- `005`: Lines 474–475 & 516–539 (pending device state after login + explicit approval before sync).
- **Assessment:** Disjoint lines; combining all three fixes both RBAC alignment and SQLite compatibility in this suite.

### 4.6 `apps/backend/tests/Feature/InvoiceTemplatesAndPdfTest.php` (`010` + `origin/main` `6198e4c`) — **TRIVIAL**
- Both `010` and `6198e4c` insert the exact same line (`'user_type' => 'admin',`) at line 51. Auto-merges cleanly.

---

## 5. Recommended Integration Order

Do **not** merge directly into `main` until integration testing passes on a dedicated integration branch:

1. **Pre-Step (Mandatory Git Prep):**
   - Fast-forward local `main` to `origin/main` (`6198e4c`) or create an integration branch `integration/phase-8-critical-remediation` from `origin/main` (`6198e4c`).
   - Stage and commit each of the 9 worktrees on its own `security/fix-MO7I-SEC-*` branch (clean atomic commits per finding).
2. **Wave 1 — Multi-Tenancy, Public Tracking, Super-Admin RBAC & Impersonation (Resolves all 3 core shared-file conflicts):**
   - `1.` `security/fix-MO7I-SEC-001` (establishes authoritative `IdentifyTenant`, `EnsureStoreManager`, `ActionPermissionMiddleware`, `TenantScope`)
   - `2.` `security/fix-MO7I-SEC-002` (clean merge on `TenantScope` + `routes/api.php`; **immediately update `PublicWarrantyTrackingTest.php:435,451`** — see §6.1)
   - `3.` `security/fix-MO7I-SEC-003` (clean merge on `IdentifyTenant` KillSwitch + establishes `EnsureSuperAdmin` fail-closed RBAC)
   - `4.` `security/fix-MO7I-SEC-004` (careful manual merge into `IdentifyTenant`, `TenantScope`, and `EnsureSuperAdmin` enforcing the §4.1–§4.3 invariants)
3. **Wave 2 — Financial Integrity (Zero conflict with Wave 1):**
   - `5.` `security/fix-MO7I-SEC-005` (non-overlapping merge on `SuperAdminPlansAndDevicesTest.php`)
   - `6.` `security/fix-MO7I-SEC-006` (completely disjoint)
4. **Wave 3 — SaaS Billing (Non-Protected Half):**
   - `7.` `security/fix-MO7I-SEC-007` (`StoreSettingsController::changePlan()` — completely disjoint; track `BillingWebhookController.php` separately under §8)
5. **Wave 4 — Webhooks, AI Tool Isolation & PDF/Chromium Sandbox:**
   - `8.` `security/fix-MO7I-SEC-009` (completely disjoint)
   - `9.` `security/fix-MO7I-SEC-010` (clean merge on `routes/api.php` + identical-line dedup on `InvoiceTemplatesAndPdfTest.php`)
6. **Wave 5 — Unified Integration Testing Gate:**
   - Execute full backend PHPUnit suite (**all 62 existing test files + 9 new security test files**) on **PostgreSQL 18 + Redis 7**, plus frontend `apps/web` tests and `deploy/gotenberg-compose.yml` smoke test.

---

## 6. Cross-Branch Regression Risks

Beyond Git text conflicts, direct inspection identified **6 concrete behavioral / operational cross-branch risks**:

1. **CONFIRMED TEST FAILURE ON MERGE (`MO7I-SEC-001` × `MO7I-SEC-002`):**
   - In `security/fix-MO7I-SEC-002`, [`PublicWarrantyTrackingTest::test_inactive_and_cross_tenant_authenticated_users_cannot_obtain_staff_view()`](file:///root/.t3/userdata/providers/antigravity/64cac170c477f40591d26aa6c72323bd015c9b62b212c83ae59511ee66f5b7cf/antigravity-acp/worktrees/80666abf-bbaa-428b-bebd-e1600c161fbe/security-fix-MO7I-SEC-002/apps/backend/tests/Feature/Security/PublicWarrantyTrackingTest.php#L421-L453) asserts `422 PHONE_VERIFICATION_REQUIRED` for an inactive admin (`line 435`) and a cross-tenant admin sending `X-Tenant-Slug: tenant-a` (`line 451`).
   - Once `MO7I-SEC-001` is merged, `IdentifyTenant::handle()` runs earlier in the API middleware pipeline and rejects those two requests with **`403 ACCOUNT_INACTIVE`** and **`403 TENANT_MISMATCH`** before `WarrantyController::check()` executes.
   - *Security impact:* Strictly stronger defense. *Integration impact:* Test **will fail** until lines 435 and 451 are updated to expect `403 ACCOUNT_INACTIVE` and `403 TENANT_MISMATCH`.
2. **Silent Security Regression via Naive Merge (`001` × `004`):**
   - Merging `TenantScope.php` or `IdentifyTenant.php` with standard `--theirs`/`--ours` strategies will silently revert either `MO7I-SEC-001` or `MO7I-SEC-004` (detailed in §4.1–§4.2).
3. **Middleware Error-Code Contract Shift (`003` × `004`):**
   - Placing `003` before `004` in `EnsureSuperAdmin.php` alters the error code for impersonating `support` accounts hitting `owner`-only routes (`INSUFFICIENT_PLATFORM_ROLE` vs `IMPERSONATION_SUPER_ADMIN_FORBIDDEN`).
4. **Operational POS Onboarding Workflow Change (`005` × `003`):**
   - `MO7I-SEC-005` changed `RegisteredDevice::bindOrTouch()` (invoked by `AuthController::login()` at lines 79 and 184) to register newly seen devices as `status = 'pending', is_approved = false`, while `SyncController::batch()` now rejects unapproved devices (`403 DEVICE_PENDING_APPROVAL`).
   - Codebase audit confirms the **only** device approval endpoint is `POST /api/super-admin/tenants/{tenantId}/devices/{deviceId}/approve`, restricted by `MO7I-SEC-003` to `super_admin:owner,support` (no tenant-admin self-service approval endpoint exists).
   - *Operational impact:* Existing approved POS terminals keep working, but every newly installed POS terminal will require platform `owner`/`support` approval before offline sync succeeds.
5. **Frontend / Client Contract Shifts (`002` & `007`):**
   - **`MO7I-SEC-002`:** Any public maintenance/warranty tracking UI must send `?phone_last4=XXXX` alongside tenant `Host` or `X-Tenant-Slug`; legacy unauthenticated calls without `phone_last4` now return `422 PHONE_VERIFICATION_REQUIRED`.
   - **`MO7I-SEC-007`:** `apps/web/src/app/admin/settings/subscription/page.tsx:133` calls `POST /api/store/subscription/change-plan` directly. Paid upgrades without a recorded paid `PlatformInvoice` now return `402 PAYMENT_REQUIRED` (rendered cleanly in the page's error banner without crashing, but self-service paid upgrades cannot complete until a real checkout flow is wired).
6. **Runtime Environment Parity Gap (All Branches):**
   - All Phase 8 verification ran on SQLite `:memory:` + `CACHE_STORE=array` + `QUEUE_CONNECTION=sync` without live PostgreSQL 18, Redis 7, or Gotenberg Docker Compose containers.

---

## 7. Test Coverage Analysis

### 7.1 Forensic Audit of the Reported `315 Tests / 3,796 Assertions`
Direct verification against every test file proves that **`315` is the arithmetic sum of 9 isolated branch runs — NOT 315 distinct tests, and NOT evidence of combined cross-branch compatibility:**

| Category | Count | Details |
|---|---:|---|
| Reported Sum Across 9 Branches | **315** | `53 + 23 + 51 + 25 + 25 + 47 + 25 + 46 + 20 = 315` (3,796 assertions summed across isolated runs) |
| **Unique New Security Test Methods** | **75** | **Correction to prior report:** `CRITICAL-REMEDIATION-REPORT.md` & `MO7I-SEC-009.md` counted `9` tests for `MetaWebhookAndNovaIsolationTest.php` (`81` total), whereas the file actually defines **3 PHPUnit test methods** (packing ~9 scenarios inside those 3 methods). Actual total = `16+17+8+4+8+8+3+3+8 = 75`. |
| Existing Test Executions in Reports | **240** | `315 - 75 = 240` |
| **Duplicated Existing Test Executions** | **48** | Repeated across multiple branches: `SuperAdminAuthTest` (9×2 extra = 18), `SuperAdminTenantLifecycleTest` (8×1 = 8), `SuperAdminBillingAndCmsTest` (6×1 = 6), `RbacGranularRoutesTest` (6×1 = 6), `InventoryLedgerServiceTest` (5×1 = 5), `MultiTenancyIsolationTest` (4×1 = 4), `SuperAdminPlansAndDevicesTest` filtered device test (1×1 = 1). |
| **Unique Existing Tests Exercised** | **192** | `240 - 48 = 192` unique existing tests out of **420** total test methods across **62** existing backend test files (`57` Feature + `5` Unit). |
| **Unique Existing Backend Tests NOT Run** | **~228** | Across **33 untouched existing test files** (including Auth, Checkout/Storefront, Accounting/GL, Purchasing, Shifts, Reports, etc.). |
| **Combined Cross-Branch Integration Tests** | **0** | Zero tests have executed on the combined merged codebase. |
| **Frontend (`apps/web`) & Mobile Tests** | **0** | Not executed during Phase 8. |

### 7.2 Tests Covering Multiple Findings (Shared Existing Suites)
- `SuperAdminAuthTest` (9 tests): covers `001`, `003`, `004`.
- `MultiTenancyIsolationTest` (4 tests): covers `001`, `004`.
- `SuperAdminTenantLifecycleTest` (8 tests): covers `003`, `004` (and touches `registered_devices` relevant to `005`).
- `SuperAdminPlansAndDevicesTest` (6 tests): covers `003`, `005`.
- `SuperAdminBillingAndCmsTest` (6 tests): covers `003`, `007`.
- `InventoryLedgerServiceTest` (5 tests): covers `005`, `006`.
- `RbacGranularRoutesTest` (6 tests): covers `006`, `010`.

### 7.3 Findings with Insufficient Regression Coverage & Post-Merge Gaps
1. **`MO7I-SEC-007` — CRITICAL COVERAGE GAP:** Zero security tests exist for `BillingWebhookController.php` (fail-closed secrets, Paymob unsigned `order.data` forgery, amount/currency tampering, Stripe/Paymob replay protection). Worse, all 4 existing webhook tests in `BillingWebhookTest.php` currently depend on the fail-open `! app()->isProduction()` bug!
2. **`MO7I-SEC-009` — Test Atomicity Gap:** `MetaWebhookAndNovaIsolationTest.php` consolidates ~9 distinct security assertions into only 3 large test methods; an early failure masks subsequent checks in the same method.
3. **Missing Cross-Branch Integration Tests (Needed Post-Merge):**
   - `001` × `002`: Inactive user and cross-tenant user hitting `/api/maintenance-tickets/track/*` and `/api/warranties/check` (`403` precedence over `422`).
   - `001` × `003` × `004`: Inactive `super_admin` + impersonation token + `TenantScope` + `EnsureSuperAdmin` error-code precedence (`IMPERSONATION_SUPER_ADMIN_FORBIDDEN` vs `INSUFFICIENT_PLATFORM_ROLE`) + owner exemption from `user` KillSwitch while honoring `tenant`/`global` KillSwitch during impersonation.
   - `001` × `010`: `POST /api/invoice-templates/preview-pdf` under `001`'s hardened `EnsureStoreManager` / `ActionPermissionMiddleware` (inactive manager, impersonating admin, `tenant_id = null`).
   - `005` × `006`: Offline synced sale followed by live POS partial return, void, and shift reconciliation.
4. **Missing Real-Infra Tests:**
   - PostgreSQL 18 native tests (`BIGINT` `22P02`, `pg_dump` backup test, `EXTRACT(HOUR)` sales report, concurrent `lockForUpdate` / webhook race tests).
   - Redis 7 rate-limiter persistence (`002`, `009`, `010`).
   - Live `deploy/gotenberg-compose.yml` container test (`127.0.0.1:3001/health` reachable via `gotenberg-proxy`; SSRF to `169.254.169.254` / internet blocked by `gotenberg_internal` `internal: true`).

---

## 8. MO7I-SEC-007 Remaining Work (Separated Review)

`MO7I-SEC-007` consists of two distinct halves that **must not** be conflated:

### 8.1 Completed Half — `StoreSettingsController::changePlan()` (Non-Protected)
- **Branch:** `security/fix-MO7I-SEC-007` (Independently `APPROVED`, 25/25 tests passing).
- **What is closed:** Authenticated tenant admins can no longer self-upgrade from a Free/Starter tier to Enterprise via `POST /api/store/subscription/change-plan` without an active, unexpired, matching-currency, sufficient-amount `status = 'paid'` `PlatformInvoice` inside a `lockForUpdate()` transaction. Simultaneous `plan_id` + `plan_slug` smuggling and tenant mismatches are also closed.
- **Integration readiness:** Safe to merge as part of Wave 3 (note UI UX impact in §6.5).

### 8.2 Open Half — `apps/backend/app/Http/Controllers/Api/BillingWebhookController.php` (Protected File — STILL VULNERABLE)
- **Project Rule Compliance:** Protected by [`AGENTS.md:133`](file:///root/github.com/mmed555/MO7I-Cashier/AGENTS.md#L133) (`Direct payment webhook verification logic`) and requires an Architecture Decision Record in `docs/adr/` per [`AGENTS.md:117`](file:///root/github.com/mmed555/MO7I-Cashier/AGENTS.md#L117) (`modifying billing gateways`). Currently **byte-for-byte untouched** — therefore **`MO7I-SEC-007` is NOT closed**.
- **Security Reasons It Remains Critical:**
  1. **Fail-Open Signature Verification (`lines 290–292, 341–343`):** Empty `STRIPE_WEBHOOK_SECRET` / `PAYMOB_HMAC_SECRET` returns `! app()->isProduction()`, allowing completely unauthenticated webhook forgery in staging/QA or misconfigured environments.
  2. **Paymob Unsigned Metadata Forgery (`lines 185–197, 365–391`):** Paymob's 20-field HMAC concatenation does **not** cover `$obj['order']['data']` (`plan_id`, `store_slug`, `billing_period`, `owner_email`), allowing an attacker with a real `1.00 SAR` Paymob transaction to forge an Enterprise plan upgrade or provision arbitrary tenants.
  3. **Missing Amount, Currency & `payment_status` Validation (`lines 42–86, 184–225`):** Neither Stripe `checkout.session.completed` nor Paymob checks `payment_status === 'paid'` or compares paid cents/currency against the DB `SubscriptionPlan`.
  4. **Replay & Subscription Extension (`lines 47–79, 98–124, 188–222`):** `provisionTenantFromPayment()` and `invoice.payment_succeeded` extend `subscription_expires_at` **before** `recordInvoiceIdempotently()` checks `external_reference`, enabling infinite subscription renewal by replaying any historical valid webhook.

### 8.3 Critical Audit of the Draft Patch Proposal in `MO7I-SEC-007.md`
Inspecting the actual codebase and schema revealed **6 material flaws in the draft Patch Proposal (`MO7I-SEC-007.md` §4)** that **must be corrected in the formal ADR (`docs/adr/0034-payment-webhook-hardening-and-order-binding.md`) before applying any patch**:

| # | Area | Flaw Found in Draft Patch Proposal | Required Correction in ADR & Implementation |
|---|---|---|---|
| 1 | **Paymob Regression (CRITICAL)** | Proposal queries `PlatformInvoice` where `external_reference = 'paymob_order_' . $orderId` and `status = 'pending'`. **Codebase verification proves:** (a) NO Paymob checkout-initiation endpoint currently creates a pending `PlatformInvoice`; and (b) [`platform_invoices.tenant_id`](file:///root/github.com/mmed555/MO7I-Cashier/apps/backend/database/migrations/2026_11_24_220001_create_platform_invoices_table.php#L16) is **`NOT NULL`**, making it impossible to create a pending `PlatformInvoice` for brand-new tenant onboarding (which breaks `ADR-0011`). | Introduce a server-side checkout-initiation flow + dedicated `pending_platform_checkouts` table (or nullable `tenant_id` migration) that persists `(gateway, gateway_order_id, tenant_id?, plan_id, billing_period, expected_amount_cents, currency, store_metadata, status)` **before** redirecting to Paymob/Stripe, and bind webhook fulfillment strictly to that server-side record via HMAC-covered `order.id`. |
| 2 | **Paymob Signature Verification** | [`BillingWebhookController.php:359-362`](file:///root/github.com/mmed555/MO7I-Cashier/apps/backend/app/Http/Controllers/Api/BillingWebhookController.php#L359-L362) currently accepts `$expectedRaw512 = hash_hmac('sha512', $request->getContent(), $secret)` and `X-Paymob-Hmac` / body `hmac` alongside Paymob's official 20-field concatenation. The draft patch left this dual-fallback intact. | Verify strictly against Paymob's official query `hmac` + 20-field HMAC-SHA512 concatenation (drop raw-body fallback unless explicitly documented in ADR for a verified Paymob API mode). |
| 3 | **Stripe Replay Protection (`invoice.payment_succeeded`)** | Draft patch only guarded `checkout.session.completed`, leaving `invoice.payment_succeeded` (`lines 88–128`) vulnerable to replaying an old invoice webhook to extend `subscription_expires_at` indefinitely. | Apply atomic idempotency check (`gateway = 'stripe'`, `external_reference = $invoiceId`) **before** updating `tenants.subscription_expires_at` in `invoice.payment_succeeded` (and `invoice.payment_failed`), and reject missing `invoice['id']`. |
| 4 | **Concurrency / DB Idempotency** | [`platform_invoices.external_reference`](file:///root/github.com/mmed555/MO7I-Cashier/apps/backend/database/migrations/2026_11_24_220001_create_platform_invoices_table.php#L22) has only a non-unique `->index()`. In PostgreSQL, `lockForUpdate()->exists()` locks **0 rows** when the row does not yet exist — concurrent webhook deliveries race right past it. | Add a DB migration creating a partial/composite `UNIQUE (gateway, external_reference)` index (or dedicated `processed_webhook_events` unique table) and handle unique-constraint violation as idempotent `200 already_processed`. |
| 5 | **Existing-Tenant Plan Upgrade via Webhook** | [`provisionTenantFromPayment()`](file:///root/github.com/mmed555/MO7I-Cashier/apps/backend/app/Http/Controllers/Api/BillingWebhookController.php#L249-L260) updates `subscription_status` and `subscription_expires_at` for existing tenants, but does **not** update `plan_id` / `subscription_plan` on paid plan upgrades. | Update `plan_id` and `subscription_plan` strictly from the verified server-side checkout record / DB `SubscriptionPlan` once payment amount & currency are confirmed. |
| 6 | **Existing Test Suite Regression** | All 4 webhook tests in [`BillingWebhookTest.php`](file:///root/github.com/mmed555/MO7I-Cashier/apps/backend/tests/Feature/BillingWebhookTest.php) send unsigned payloads (relying on `! app()->isProduction()`), omit `payment_status: 'paid'`, omit amounts, and seed no `SubscriptionPlan` or pending checkout. | Update `BillingWebhookTest.php` and add `BillingWebhookSecurityTest.php` in the same owner-approved PR to test fail-closed `401` in `APP_ENV=testing`, Paymob `order.data` forgery `422`, amount/currency mismatch `422`, Stripe/Paymob replay `200 already_processed` without extending `subscription_expires_at`, and concurrent delivery idempotency. |

---

## 9. Integration Blockers

### Hard Blockers (Before Merging to `main` / Production Release)
- **B-1 — Uncommitted Changes on All 9 Branches:** Every `security/fix-MO7I-SEC-*` branch is at `0` commits ahead of `90753df`. Must commit each worktree cleanly before any merge.
- **B-2 — Local `main` Behind `origin/main` (`6198e4c`):** Must reconcile against `origin/main` (`6198e4c`) so commit `#276` (`routes/api.php`, `InvoiceTemplatesAndPdfTest.php`, `SuperAdminPlansAndDevicesTest.php`) is preserved.
- **B-3 — Manual Conflict Resolution Required on 3 Core Security Files:** `IdentifyTenant.php`, `TenantScope.php`, and `EnsureSuperAdmin.php` require deliberate logical merging per §4.1–§4.3 to avoid silent security regressions.
- **B-4 — Confirmed Cross-Branch Test Breakage (`001` × `002`):** `PublicWarrantyTrackingTest.php:435,451` will fail on merge (`403` vs `422`) and requires a 2-assertion update on the integration branch.
- **B-5 — `MO7I-SEC-007` Protected Webhook Vulnerability Still Open (Production Release Blocker):** `BillingWebhookController.php` remains vulnerable, and its draft Patch Proposal requires ADR `0034` + Paymob checkout-binding design + DB unique idempotency index + `invoice.payment_succeeded` replay guard before applying.

### Pre-Release Verification Blockers (Must Pass in Integration Testing)
- **B-6 — Zero Combined-Codebase Test Verification:** Full backend test suite (`420` existing + `75` new security tests + cross-branch integration tests) and frontend tests have not been executed on the merged tree.
- **B-7 — Zero Live Infrastructure Validation:** PostgreSQL 18, Redis 7, and Gotenberg Docker Compose (`deploy/gotenberg-compose.yml`) remain unverified in staging/CI.

---

## 10. Final Integration Readiness Decision

### Decision: **`READY WITH BLOCKERS`**

- **Can we proceed to a Staging Integration Branch & Integration Testing?** **YES** — for all 8 fixed branches plus the `StoreSettingsController` half of `MO7I-SEC-007`, **immediately after** resolving mechanical blockers **B-1** (commit all 9 worktrees), **B-2** (base on `origin/main` `6198e4c`), **B-3** (resolve `IdentifyTenant.php`, `TenantScope.php`, `EnsureSuperAdmin.php` per §4), and **B-4** (update `PublicWarrantyTrackingTest.php:435,451`).
- **Can we merge to `main` / ship to Production as "All 9 Criticals Closed"?** **NO** — Production release remains **blocked** on **B-5** (owner-approved ADR + revised `BillingWebhookController.php` implementation & tests), **B-6** (full combined PHPUnit + frontend regression suite), and **B-7** (PostgreSQL 18 + Redis 7 + Gotenberg Docker Compose live verification).
