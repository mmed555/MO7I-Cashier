# Remediation Report — `MO7I-SEC-004`

- **Finding ID**: `MO7I-SEC-004`
- **Title**: Impersonation Token Retains Full Super-Admin Privileges & Cross-Tenant Bypass
- **Severity**: Critical (CVSS 4.0: 9.2)
- **Branch**: `security/fix-MO7I-SEC-004` (isolated worktree from base `90753df`, zero commits/pushes/merges)
- **Status**: **Fixed**
- **Independent Security Review**: **APPROVED** (Subagent `6687b7ae98ff85d818759d2e43d3d3d0`, with optional non-scalar `session_id` hardening also applied)

---

## 1. Root Cause Analysis

1. `ImpersonationController::start()` issued a Sanctum token on the Super-Admin `User` model (`user_type = 'super_admin'`, `platform_role = 'owner'|'support'`), so every middleware and Eloquent scope checking `$user->isSuperAdmin()` treated an impersonation token identically to a full platform administrator token.
2. `EnsureSuperAdmin::handle()` checked only `$user->isSuperAdmin()` and `$user->hasPlatformRole($roles)` without rejecting impersonation tokens, enabling an impersonation token to call `/api/super-admin/backups`, `/api/super-admin/staff` (creating a backdoor `owner`), `/api/super-admin/settings`, `/api/super-admin/kill-switches`, `/api/super-admin/tenants/{other}/impersonate` (lateral chaining), and legacy Super-Admin routes (`/api/tenants`, `/api/settings`, etc.).
3. `ImpersonationController::end()` allowed an impersonation token to pass another administrator's `session_id` and terminate another active impersonation session.
4. `IdentifyTenant::handle()` did not reject conflicting tenant selector headers (`X-Tenant-ID`, `X-Tenant-Slug`, `X-Tenant-Custom-Domain`, or `Host` subdomain/custom domain) during impersonation, nor did it enforce `global`/`device`/`tenant` kill switches on impersonated contexts, and `TenantScope::apply()` granted the `super_admin` global-scope bypass even when operating under an impersonation token.

---

## 2. Blast Radius & Compatibility Analysis

- **Frontend UX Compatibility**: Inspected `apps/web/src/components/ImpersonationBanner.tsx:121-123`. The banner calls `POST /api/super-admin/impersonation/end` with `{ session_id }` while still authenticated with the impersonation token before restoring `backupToken`. Therefore, `EnsureSuperAdmin` permits ONLY `POST ImpersonationController@end` for impersonation contexts, and `ImpersonationController::end()` strictly restricts an impersonation token to ending **its own** `ImpersonationSession` (rejecting any other `session_id` or non-scalar payload with `403 IMPERSONATION_FORBIDDEN`).
- **Protected Paths**: Untouched (`AuthController.php`, `BillingWebhookController.php`, `config/sanctum.php`, migrations, lockfiles).

---

## 3. Changes Implemented

| File | Change Summary |
|---|---|
| `apps/backend/app/Http/Middleware/EnsureSuperAdmin.php` | Added `isImpersonationContext()` (checks `impersonation_session` request attribute, Sanctum abilities `impersonation` / `tenant:impersonate`, `impersonation:` token name prefix, and `impersonation_sessions.token_id` lookup) and `isAllowedImpersonationEndRoute()` (exact match `POST ImpersonationController@end`). Rejects all other Super-Admin routes with `403 IMPERSONATION_SUPER_ADMIN_FORBIDDEN`. |
| `apps/backend/app/Http/Controllers/Api/SuperAdmin/ImpersonationController.php` | Enforced 30-minute TTL (`IMPERSONATION_TTL_MINUTES = 30`) and explicit scoped abilities (`IMPERSONATION_ABILITIES = ['impersonation', 'tenant:impersonate']`) on `start()`; blocked nested impersonation chaining from an impersonation token (`403 IMPERSONATION_SUPER_ADMIN_FORBIDDEN`); restricted `end()` so an impersonation token can only end its own session (`403 IMPERSONATION_FORBIDDEN` on mismatch or non-scalar `session_id`). |
| `apps/backend/app/Http/Middleware/IdentifyTenant.php` | Enforced impersonation session & Sanctum token expiration (`401 IMPERSONATION_EXPIRED`), bound tenant context strictly to the impersonation session before header/host fallback, added `hasConflictingTenantSelectorForImpersonation()` inspecting multi-value `X-Tenant-ID`, `X-Tenant-Slug`, `X-Tenant-Custom-Domain`, and normalized `Host` (port/trailing-dot/case) -> `403 TENANT_MISMATCH`, and enforced `global`/`device`/`tenant` kill switches during impersonation. |
| `apps/backend/app/Models/Scopes/TenantScope.php` | Blocked the `super_admin` global-scope exemption whenever `$request->attributes->has('impersonation_session')` OR the current Sanctum token carries impersonation abilities/name prefix (defense-in-depth fail-closed). |
| `apps/backend/tests/Feature/Security/ImpersonationIsolationTest.php` | Added 4 comprehensive security regression tests covering 17 canonical/legacy Super-Admin routes, cross-tenant header/host pivots, lateral impersonation chaining, self-only session termination + token revocation, and expiration enforcement. |

---

## 4. TDD Verification Evidence

### RED Phase (Before Fix)
- Command: `phpunit tests/Feature/Security/ImpersonationIsolationTest.php`
- Result: **4 tests, 1 passed, 3 FAILED** (impersonation token received `200` on `/api/super-admin/backups`, `200` pivoting via `X-Tenant-Slug`, and `200` ending another admin's impersonation session).

### GREEN Phase & Existing Regression Suite (After Fix)
- Test runner: Isolated SQLite `:memory:` PHPUnit runner (`APP_ENV=testing DB_CONNECTION=sqlite DB_DATABASE=:memory: CACHE_STORE=array SESSION_DRIVER=array QUEUE_CONNECTION=sync`)
- Suites executed:
  - `tests/Feature/Security/ImpersonationIsolationTest.php`
  - `tests/Feature/SuperAdminTenantLifecycleTest.php`
  - `tests/Feature/SuperAdminAuthTest.php`
  - `tests/Feature/MultiTenancyIsolationTest.php`
- Result: **25 / 25 tests passed (354 assertions, 0 failures, 0 errors)**.

---

## 5. Independent Security Review

- **Reviewer**: Fresh `research` subagent (`MO7I-SEC-004 Security Reviewer`, `6687b7ae98ff85d818759d2e43d3d3d0`)
- **Verdict**: **APPROVED**
- **Optional Observation Addressed**: Added `!is_scalar($sessionId)` guard in `ImpersonationController::end()` so array payloads like `{"session_id": [1]}` return `403 IMPERSONATION_FORBIDDEN` cleanly rather than a PHP cast error; re-verified 25/25 passing.

---

## 6. Needs Validation (Environment Notes)

- Verified on SQLite `:memory:`; PostgreSQL 18 runtime verification is recommended during CI integration merge.
