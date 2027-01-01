# Regression Analysis — Phase 8.5

## 1. Cross-Branch Integration Fixes Applied

| Commit | Category | Root Cause | Fix Applied | Security Impact |
|---|---|---|---|---|
| `2b57645` | **Test Expectation Update** (`MO7I-SEC-001` × `MO7I-SEC-002`) | `PublicWarrantyTrackingTest` expected `422 PHONE_VERIFICATION_REQUIRED` for inactive & cross-tenant authenticated users; once `SEC-001` was merged, `IdentifyTenant` runs earlier and rejects them with `403 ACCOUNT_INACTIVE` / `403 TENANT_MISMATCH`. | Updated assertions to expect `403 ACCOUNT_INACTIVE` / `403 TENANT_MISMATCH` and kept/expanded non-disclosure assertions (`18` tests total vs `17` originally). | **Strictly stronger** — security code untouched. |
| `c947f8b` | **Functional Regression** | 1) Existing callers/factories creating `User` without explicit `is_active` defaulted to `null`/`false` in PHP memory before DB reload. 2) Orphan non-super-admin users (`tenant_id = null`) with no tenant header returned `TENANT_MISMATCH` instead of `TENANT_REQUIRED`. | Added `$attributes = ['is_active' => true]` on `User` (explicit `false` / DB `false` unaffected); split `ActionPermissionMiddleware` & `EnsureStoreManager` to return `403 TENANT_REQUIRED` when no tenant header is sent, and `403 TENANT_MISMATCH` when a tenant header is spoofed. | Preserves full fail-closed isolation. |
| `08227be` | **Functional Regression** | `SalesController::storeReturn()` and `authorizeSensitiveAction()` omitted `tenant_admin` (unlike `SalesController.php:2256` and `TreasuryController.php:56,73`) and still checked legacy `$user->role === 'super_admin'`. | Added `'tenant_admin'` to `user_type` allowlist at lines 1438 & 2331 and removed legacy `role` column fallback at line 2331. | **Tighter** (drops legacy `role` fallback) while fixing `tenant_admin` lockout. |
| `556fe76` | **Security Integration Bug / PostgreSQL Compatibility** | Discovered only by running full suite on real **PostgreSQL 16.16**: (1) `SyncController.php:900` passed `'type' => 'sales'`, violating `journal_entries_type_check` (rolling back offline sync sales); (2) `WarrantyController.php:27,133` & `MaintenanceTicketController.php:27,189` selected nonexistent `customers.phone` (`SQLSTATE[42703]`); (3) `BillingUpgradeSecurityTest.php:48` used `'trial'` instead of `'trialing'`. | (1) `'type' => 'automated'` (matching `SalesController.php:2117,2225`); (2) `'customer:id,name,phone_1,phone_2'` (compatible with `Customer::getPhoneAttribute()` accessor); (3) `'subscription_status' => 'trialing'`. | Unblocks real PostgreSQL offline sync GL posting & warranty/maintenance endpoints without altering any security control. |

## 2. Classification of Initial PG 16.16 Failures (Before `556fe76`)

| Test(s) | Count | Classification | Resolved in `556fe76`? |
|---|---:|---|---|
| `OfflineSyncSecurityTest` (2 failures) | 2 | **Functional / Security Integration Bug** (`'type' => 'sales'` check constraint) | YES (`SyncController.php:900`) |
| `PublicWarrantyTrackingTest` (1 failure) | 1 | **Unrelated Existing Failure** surfaced by `SEC-002` test on PG (`customers.phone` nonexistent) | YES (`WarrantyController` & `MaintenanceTicketController`) |
| `BillingUpgradeSecurityTest` (3 errors) | 3 | **Test Expectation / Fixture Bug** (`'trial'` vs `'trialing'`) | YES (`BillingUpgradeSecurityTest.php:48`) |
| `PdfSanitizerSecurityTest` (1 failure) | 1 | **Environment Failure** (symlinked `vendor/` resolved `$baseDir` outside repo layout) | YES (real hardlinked `vendor/` copy in runner) |
| `ThemeMarketplaceApiTest` (3 failures, 2 errors) | 5 | **Environment Failure** (same symlinked `vendor/` `$baseDir` resolution issue) | YES (real hardlinked `vendor/` copy in runner) |

## 3. Operational & UX Impacts (Intentional Security Behavior — NOT Weakened)

### 3.1 POS Device Onboarding (`MO7I-SEC-005` × `MO7I-SEC-003`)
- `RegisteredDevice::bindOrTouch()` now inserts unknown devices with `status = 'pending'`, `is_approved = false`.
- `RegisteredDevice::assertApprovedForSync()` blocks offline sync for unapproved devices with `403 DEVICE_PENDING_APPROVAL`.
- The only device approval endpoint currently is `POST /api/super-admin/tenants/{tenantId}/devices/{deviceId}/approve`, restricted by `MO7I-SEC-003` to `super_admin:owner,support`.
- **Operational Impact:** Existing approved terminals continue syncing uninterrupted; every newly provisioned POS terminal requires platform `owner`/`support` approval before offline sync succeeds.
- **No self-service tenant-admin approval endpoint was added** — requires an explicit architectural/security decision if desired later.

### 3.2 Subscription Upgrade UI (`MO7I-SEC-007`)
- `apps/web/src/app/admin/settings/subscription/page.tsx:133` calls `POST /api/store/subscription/change-plan`.
- Paid upgrades without a verified `paid` `PlatformInvoice` now return HTTP `402 PAYMENT_REQUIRED` with Arabic message: `"تتطلب الترقية إلى هذه الباقة المدفوعة إتمام الدفع وتأكيده أولاً عبر بوابة الدفع المعتمدة."`
- `handleChangePlan()` parses `json?.message` safely and renders it inside the red error banner (lines 180–184) without crashing the UI.
- **UX Impact:** Self-service paid plan upgrades remain blocked in the UI until a real server-side checkout-initiation flow is implemented alongside the `BillingWebhookController.php` ADR.
