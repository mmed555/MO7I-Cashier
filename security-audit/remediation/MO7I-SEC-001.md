# Remediation Report — MO7I-SEC-001

- **Finding ID**: `MO7I-SEC-001`
- **Title**: Cross-Tenant Data Access & Write via Spoofed `X-Tenant-Slug` / `X-Tenant-Custom-Domain` Headers
- **Severity**: Critical
- **Status**: **Fixed**
- **Branch**: `security/fix-MO7I-SEC-001` (base `90753df`, uncommitted isolated worktree)
- **Worktree**: `/root/.t3/userdata/providers/antigravity/64cac170c477f40591d26aa6c72323bd015c9b62b212c83ae59511ee66f5b7cf/antigravity-acp/worktrees/80666abf-bbaa-428b-bebd-e1600c161fbe/security-fix-MO7I-SEC-001`
- **Independent Security Review**: **APPROVED** (2 rounds; 5 initial review findings F-01..F-05 resolved and verified)

---

## 1. Root Cause Analysis

1. In [`IdentifyTenant::handle()`](file:///root/github.com/mmed555/MO7I-Cashier/apps/backend/app/Http/Middleware/IdentifyTenant.php), steps `2b` (`X-Tenant-Slug`) and `2c` (`X-Tenant-Custom-Domain`) resolved `$tenant` directly from client-controlled headers **without** verifying that the resolved tenant matched the authenticated user's `$user->tenant_id` (or active `$impersonationSession->tenant_id`), violating `AGENTS.md` §6.1.
2. Stale container/config tenant bindings (`current_tenant`, `current_tenant_id`, `current_branch_id`) were not cleared at request start, creating cross-request state leakage risks in long-lived workers/tests.
3. Independent review also uncovered defense-in-depth gaps:
   - Inactive `super_admin` accounts (`user_type = 'super_admin'`, `is_active = false`) were not rejected in `IdentifyTenant`, `EnsureStoreManager`, `ActionPermissionMiddleware`, or `TenantScope`.
   - `EnsureStoreManager` and `ActionPermissionMiddleware` did not verify `$impersonationSession` before early-returning for `isSuperAdmin()`, and failed open when a non-super-admin had `tenant_id = null`.
   - Single-value header lookup (`$request->header()`) ignored duplicate header values, and unguarded `Tenant::find($headerTenantId)` could trigger PostgreSQL 18 `SQLSTATE[22P02]` on non-numeric input.

---

## 2. Blast Radius & Compatibility

- **Verified callers**: `rg` across `apps/` and `packages/` confirmed `X-Tenant-Slug` and `X-Tenant-Custom-Domain` are sent solely by unauthenticated Next.js Public Storefront (`StorefrontProvider.tsx`, `storefront-server.ts`, `checkout/page.tsx`) without `Authorization: Bearer`.
- **Preserved behavior**:
  - Unauthenticated Public Storefront (`/api/public/storefront`, `/api/public/storefront/orders`, `/api/products`) continues resolving via `X-Tenant-Slug`, `X-Tenant-Custom-Domain`, `X-Tenant-ID`, or `Host`.
  - Active non-impersonating SuperAdmin continues targeting tenants via headers or operating globally.
  - Active Impersonation sessions continue operating strictly within their assigned `impersonation_session->tenant_id`.
  - Normal tenant users continue operating with matching headers, reserved hostnames, or no tenant headers.
- **No schema changes, no dependency changes, no `AGENTS.md` protected paths touched.**

---

## 3. Files Modified / Added

- `apps/backend/app/Http/Middleware/IdentifyTenant.php`
  - Resets `current_tenant`, `current_tenant_id`, `current_branch_id`, and `config('tenant.*')` at start of `handle()`.
  - Rejects any authenticated user with `!$user->is_active` immediately (`403 ACCOUNT_INACTIVE`).
  - Authoritatively binds `$tenant` strictly from `$impersonationSession->tenant_id` or `$user->tenant_id` for impersonation sessions and authenticated non-super-admin users.
  - Validates **all** client-supplied selector values (including duplicate headers via `$request->headers->all()`) across `X-Tenant-ID`, `X-Tenant-Slug`, `X-Tenant-Custom-Domain`, and `Host` via `rejectMismatchedTenantSelectors()`, rejecting mismatches or unknown slugs with `403 TENANT_MISMATCH`.
  - Guards `Tenant::find()` with `ctype_digit()` for PostgreSQL 18 `BIGINT` safety, normalizes `:port` and trailing DNS `.`, and resolves exact custom `domain` before `subdomain`.
- `apps/backend/app/Http/Middleware/EnsureStoreManager.php`
  - Rejects `!$user->is_active` (`403 ACCOUNT_INACTIVE`).
  - Evaluates `$impersonationSession` binding **before** `isSuperAdmin()` bypass.
  - Fails closed (`403 TENANT_MISMATCH`) for non-super-admin users with empty or mismatched `tenant_id`, and enforces `$role->tenant_id` scoping.
- `apps/backend/app/Http/Middleware/ActionPermissionMiddleware.php`
  - Rejects `!$user->is_active` (`403 ACCOUNT_INACTIVE`).
  - Evaluates `$impersonationSession` binding **before** `isSuperAdmin()` bypass.
  - Fails closed (`403 TENANT_MISMATCH`) for non-super-admin users with empty or mismatched `tenant_id`.
  - Guards `SupervisorOverride::consumeToken()` with `$tenantId !== null` and requires `$tenantId !== null && (int) $role->tenant_id === $tenantId` for tenant-scoped roles.
- `apps/backend/app/Models/Scopes/TenantScope.php`
  - Requires `(bool) (auth()->user()?->is_active ?? false)` before applying the `super_admin` global-scope exemption.
- `apps/backend/tests/Feature/Security/TenantIsolationRegressionTest.php` *(new)*
  - 16 regression tests covering all cross-tenant header/host spoofing vectors, conflicting/duplicate/cased/whitespace/port/dot headers, non-numeric `X-Tenant-ID`, slug enumeration, impersonation escape, inactive `super_admin`, `tenant_id = null` non-super-admin, `store_manager` & `can_action` defense-in-depth, plus positive tests for normal tenant, public storefront, SuperAdmin, and impersonation flows.

---

## 4. TDD Verification Evidence

- **Before fix (RED)**:
  - Command: isolated PHPUnit runner (SQLite `:memory:`) on `TenantIsolationRegressionTest.php`
  - Result: **10 tests, 4 passed (positive baseline), 6 FAILED** — `X-Tenant-Slug` returned `200` (read) and `201` (write into Tenant B), `X-Tenant-Custom-Domain` returned `200`, conflicting headers returned `200`, unknown slug returned `200`, impersonation escape returned `200` (all expected `403`).
- **After fix + independent review hardening (GREEN)**:
  - Command: isolated PHPUnit runner (SQLite `:memory:`) across:
    - `tests/Feature/Security/TenantIsolationRegressionTest.php` (16 tests)
    - `tests/Feature/MultiTenancyIsolationTest.php`
    - `tests/Feature/CustomerCreateTenantIsolationTest.php`
    - `tests/Feature/SuperAdminAuthTest.php`
    - `tests/Feature/ProductCreationAndShiftTenancyTest.php`
    - `tests/Feature/GranularPermissionsSupervisorOverridesTest.php`
  - Result: **`{"tool":"phpunit","result":"passed","tests":53,"passed":53,"assertions":608,"duration_ms":2582}`**

---

## 5. Independent Security Review Summary

- **Round 1 Verdict**: `CHANGES_REQUIRED` — Identified F-01 (inactive `super_admin` bypass), F-02 (impersonation check order in downstream middlewares), F-03 (`tenant_id = null` fail-open in downstream middlewares), F-04 (multi-value headers, PostgreSQL 18 `BIGINT`, port/dot normalization), F-05 (expanded regression test coverage).
- **Round 2 Verdict**: **APPROVED** — All 5 findings verified resolved in code and tests.

---

## 6. Needs Validation / Notes

- All PHPUnit tests ran on isolated SQLite `:memory:` with synthetic data; PostgreSQL 18 `BIGINT` guard (`ctype_digit`) was verified in code and tests, and should be re-verified on staging PostgreSQL 18 during CI integration.
