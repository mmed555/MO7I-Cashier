# Remediation Report — MO7I-SEC-003

- **Finding ID**: `MO7I-SEC-003`
- **Title**: Platform Staff Vertical Privilege Escalation Across 65 Unscoped `super_admin` Routes (Including Owner Lockout via Kill Switch)
- **Severity**: Critical
- **Status**: **Fixed**
- **Branch**: `security/fix-MO7I-SEC-003` (base `90753df`, uncommitted isolated worktree)
- **Worktree**: `/root/.t3/userdata/providers/antigravity/64cac170c477f40591d26aa6c72323bd015c9b62b212c83ae59511ee66f5b7cf/antigravity-acp/worktrees/80666abf-bbaa-428b-bebd-e1600c161fbe/security-fix-MO7I-SEC-003`
- **Independent Security Review**: **APPROVED** (2 rounds; 5 Round 1 findings resolved and verified)

---

## 1. Root Cause Analysis

1. `routes/super_admin.php` registered an outer `Route::middleware(['auth:sanctum', 'super_admin'])` group without explicit role parameters on 65+ sensitive canonical routes and all legacy central routes (`/api/settings`, `/api/tenants`, `/api/plans`, etc.), resulting in **104 unscoped `super_admin` routes** in total.
2. `EnsureSuperAdmin::handle()` skipped role enforcement whenever `$roles` was empty (`if (!empty($roles) && ...)`), and delegated to `User::hasPlatformRole()`, which also returned `true` for empty/whitespace role lists and allowed `null`/invalid `platform_role` accounts onto unscoped routes.
3. `KillSwitchController::store()` allowed any platform staff (and even owners) to activate `scope: 'user'` against a platform `owner` (or themselves), revoking all owner Sanctum tokens immediately, and `IdentifyTenant` enforced user-scoped KillSwitches even against active platform owners.
4. Independent review additionally surfaced subtle bypasses now eliminated:
   - Blank/delimiter-only role parameters (`super_admin:`, `super_admin: `, `super_admin:,`) hitting `User::hasPlatformRole()`'s empty-list `return true`.
   - Conflicting `user_id`/`tenant_id` vs `target_id` pairs in `KillSwitchController::store()` allowing dual-target lockout/owner-ID poisoning.
   - `tenant`-scope and `device`-scope KillSwitch revocations not excluding platform owner tokens.

---

## 2. Blast Radius & Compatibility

- **Verified against frontend RBAC**: Checked `apps/web/src/lib/super-admin-nav.ts` and `super-admin-nav.test.ts` (which already fail closed for `null`/unknown `platform_role` and map `owner`, `support`, and `billing` capabilities).
- **Enforced Platform Role Matrix**:
  - **`owner` only**: `staff`, `audit-logs`, `backups/*`, `queue/*`, `error-logs`, `settings/*` (canonical + legacy `/api/settings` + Nova AI test endpoints), `kill-switches/*`, `tenants` mutations (`POST/PUT/DELETE` + `/demo`), `plans` mutations (`POST/PUT/DELETE`), `tenants/{id}/overrides/*`, `themes/*`, `catalog-themes/*`, `system-pages`/`page-sections` mutations, `catalog/import-image-url`, `DELETE catalog/{id}`, `whatsapp/settings`, `whatsapp/sessions/*`, `whatsapp/test-send`, `tours` mutations.
  - **`owner,billing`**: `invoices/*`, `plans` read (`index`, `show` canonical + legacy).
  - **`owner,support`**: `tenants/{id}/impersonate`, `impersonation/end`, `feedbacks` management, `tenants/{id}/devices/*`, `tenants/{id}/domain/*`, `whatsapp/overview`, `whatsapp/tenants/{id}/toggle`, `system-health`, `system-pages`/`page-sections` reads, `catalog` moderation reads/approve/reject, `tours` reads.
  - **`owner,support,billing`**: `tenants` read (`index`, `show` canonical + legacy), `analytics` (canonical + legacy).
- **Legacy test fixture updates (explicitly aligned with hardened policy)**:
  - `SuperAdminAuthTest.php`: updated `billing` general-route assertion from `/api/super-admin/audit-logs` (now owner-only, asserting `403`) to `/api/super-admin/analytics` (`200`), and updated `null` `platform_role` assertion on `/api/tenants` to fail-closed `403 INSUFFICIENT_PLATFORM_ROLE`.
  - `SuperAdminOpsTest.php`: updated owner-only `GET /api/super-admin/queue/failed-jobs`, `GET /api/super-admin/error-logs`, and `GET /api/super-admin/backups` calls from `'support'` to `'owner'` (and asserted `'support'` receives `403` on backups).
  - `SuperAdminPlansAndDevicesTest.php`: fixed 5 stale fixture calls passing invalid `'admin'` (not in `User::PLATFORM_ROLES`) to `'owner'`.
- **No schema changes, no dependency changes, no `AGENTS.md` protected paths touched.**

---

## 3. Files Modified / Added

- `apps/backend/app/Http/Middleware/EnsureSuperAdmin.php`: Enforced valid `User::PLATFORM_ROLES` membership for `$user->platform_role`, normalized role parameters directly in middleware, and defaulted empty/blank/malformed `$roles` to `['owner']` (deny-by-default).
- `apps/backend/app/Http/Middleware/IdentifyTenant.php`: Exempted active platform `owner` from `user`-scoped KillSwitch lockout as defense-in-depth.
- `apps/backend/app/Http/Controllers/Api/SuperAdmin/KillSwitchController.php`: Blocked targeting any platform `owner` (`403 OWNER_KILL_SWITCH_FORBIDDEN`) or self-lockout (`403 SELF_LOCKOUT_FORBIDDEN`), rejected conflicting `user_id`/`tenant_id` vs `target_id` pairs (`422`), canonicalized scope fields and nulled unrelated foreign keys, and excluded platform `owner` tokens from `PersonalAccessToken` deletions across `tenant`, `user`, and all `device` revocation paths.
- `apps/backend/routes/super_admin.php`, `super_admin_ops.php`, `super_admin_tenants.php`, `super_admin_billing_cms.php`, `super_admin_plans_devices.php`, `super_admin_catalog.php`, `super_admin_themes.php`, `super_admin_whatsapp.php`: Replaced unscoped `super_admin` middleware with explicit `super_admin:<roles>` on 100% of canonical and legacy Super-Admin routes.
- `apps/backend/tests/Feature/Security/SuperAdminRoleMatrixTest.php` *(new)*: 8 comprehensive tests auditing every `api/super-admin/*` and `super_admin`-protected route for `auth:sanctum` + valid explicit roles, full `support` and `billing` 403 matrices, null/unknown role rejection, empty/malformed middleware param fail-closed checks, KillSwitch owner/self-lockout/conflicting-target/token-preservation tests, and positive role-scoped access tests.
- `apps/backend/tests/Feature/SuperAdminAuthTest.php`, `SuperAdminOpsTest.php`, `SuperAdminPlansAndDevicesTest.php`: Aligned stale fixtures with hardened RBAC policy.

---

## 4. TDD Verification Evidence

- **Before fix (RED)**:
  - Command: isolated PHPUnit runner (SQLite `:memory:`) on `SuperAdminRoleMatrixTest.php`
  - Result: **6 tests, 1 passed (positive control), 5 FAILED** — detected **104** unscoped `super_admin` routes; `support` and `billing` received `200` on `/api/super-admin/backups`; `null`/`unknown` roles received `200` on `/api/tenants`; `support` activated a `KillSwitch` against `owner` (`201`).
- **After fix + Round 2 review hardening (GREEN)**:
  - Core suite (`SuperAdminRoleMatrixTest`, `SuperAdminAuthTest`, `SuperAdminBillingAndCmsTest`, `SuperAdminTenantLifecycleTest`, `GlobalCatalogTest`, `OnboardingAndGuidedToursTest`): **`{"tool":"phpunit","result":"passed","tests":41,"passed":41,"assertions":793,"duration_ms":3253}`**
  - Compatible `SuperAdminOpsTest` + `SuperAdminPlansAndDevicesTest` tests (excluding 2 pre-existing SQLite `:memory:` vs PostgreSQL tests): **`{"tool":"phpunit","result":"passed","tests":10,"passed":10,"assertions":192,"duration_ms":1631}`**
  - Combined: **51 / 51 compatible tests passed (985 assertions)**.

---

## 5. Independent Security Review Summary

- **Round 1 Verdict**: `CHANGES_REQUIRED` — Flagged (1) blank/delimiter role parameter bypass in `EnsureSuperAdmin`, (2) conflicting `user_id`/`tenant_id` vs `target_id` smuggling in `KillSwitchController::store()`, (3) owner token exclusion in `tenant` and `device` KillSwitch revocation branches, (4) missed `'support'` fixture in `SuperAdminOpsTest.php:438`, and (5) route audit & test coverage gaps.
- **Round 2 Verdict**: **APPROVED** — All 5 findings verified resolved in code and tests.

---

## 6. Needs Validation / Notes

- Two pre-existing PostgreSQL-dependent tests (`SuperAdminOpsTest::test_platform_backup_command_and_backup_api_endpoints_and_traversal_protection` requiring `pg_dump`, and `SuperAdminPlansAndDevicesTest::test_quota_guard_enforces_plan_limits_across_resources_and_respects_active_overrides` hitting SQLite `branches.code NOT NULL`) should be executed on the CI PostgreSQL 18 runner.
