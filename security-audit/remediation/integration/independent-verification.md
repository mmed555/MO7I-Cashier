# Independent Verification — Phase 8.5 (`integration/phase-8-critical-remediation` @ `556fe76`)

Both required independent reviews executed strictly read-only against the integrated commit `556fe76` (base `origin/main` @ `6198e4c`).

## 1. Fresh Independent Security Verifier

- **Agent:** `b32ed0b5e16fc5352de3e1af18109866` (`self`, read-only)
- **Verdict:** **`APPROVED`**
- **Critical/High Cross-Branch Bypasses Found:** **`0`**
- **Verified Controls:**
  - `TenantScope.php` (lines 41–58, 62–78, 81): SEC-002 tracking exemptions removed, SEC-001 `is_active` enforced, SEC-004 impersonation exclusion enforced, fail-closed `1 = 0`.
  - `IdentifyTenant.php` (lines 21, 31–38, 44–49, 55–98, 101–118, 123–142, 147, 176, 198, 243, 324–380, 431–453): container reset, `ACCOUNT_INACTIVE`, impersonation expiration, owner-only `user` KillSwitch exemption, authoritative tenant binding, `ctype_digit` BIGINT guard, comma-separated header normalization, missing impersonated tenant `403`.
  - `EnsureSuperAdmin.php` (lines 30–35, 37–42, 44–49, 51–77, 82–122): SEC-004 impersonation rejection executes **before** SEC-003 platform-role check; `ImpersonationController@end` falls through to `super_admin:owner,support`; empty/malformed role args fail closed to `['owner']`. All `routes/super_admin*.php` routes explicitly carry `super_admin:<roles>`.
  - Integration commits `c947f8b`, `08227be`, `556fe76`: verified safe (`is_active` explicit/DB `false` unaffected; `TENANT_REQUIRED` vs `TENANT_MISMATCH` accurate; `SalesController` drops legacy `role` fallback; `WarrantyController` & `MaintenanceTicketController` only load `phone_1,phone_2` on `auth:sanctum` + `can_action:maintenance_manage` endpoints).
  - Protected paths: `BillingWebhookController.php` byte-for-byte untouched; zero modifications to `AGENTS.md`, `.github/workflows/`, `database/migrations/`, or lockfiles.
  - Spot-checks on SEC-005, SEC-007 (`StoreSettingsController::changePlan`), SEC-009, and SEC-010 all confirmed intact.

### Non-Blocking Security Follow-Ups (Low / Info)
| Severity | Location | Finding |
|---|---|---|
| **Low** | `IdentifyTenant.php:194` vs `SyncController.php:137` | Header/body precedence mismatch for `device_fingerprint` could allow bypassing a `scope='device'` KillSwitch when the same tenant has another healthy approved device. Reject header/body mismatch in `SyncController::batch()` or check device KillSwitch on `$cleanFingerprint`. |
| **Low** | `User.php:20-22` vs migration `2026_06_07_194706:17` | Model `$attributes['is_active'] = true` overrides the DB default `false` on omitted `is_active` inserts (all 3 current prod call sites pass `is_active` explicitly). |
| **Low** | `TenantScope.php:69-74` | Does not query `ImpersonationSession::where('token_id', ...)` directly (covered on `api/*` by globally prepended `IdentifyTenant`). |
| **Info (pre-existing)** | `WarrantyController.php:74-80,90`, `MaintenanceTicketController.php:142,160` | Unscoped `exists:` rules and fallback `tenantId = 1` on `store()` (mitigated by `can_action:maintenance_manage` and `BelongsToTenant` on `Customer`). |
| **Info (pre-existing)** | `InventoryAccessService.php:63-64`, `PermissionController.php:951` | Legacy `$user->role` checks remain outside this diff. |

## 2. Integration Regression Critic

- **Agent:** `dd5fa7f369d3c08ae561ca3328e33b18` (`self`, read-only)
- **Verdict:** **`APPROVED`**
- **Verified Checks:**
  - Zero dropped test files or methods across all 9 source branches + `origin/main` (`6198e4c`): `63` → `72` `*Test.php` files (`427` existing + `76` new security = `503` unique methods).
  - Exact cherry-pick fidelity confirmed for SEC-001, 002, 003, 004, 005, 006, 007, 009, and 010.
  - `2b57645` (`PublicWarrantyTrackingTest.php`): split 1 method into 2 stronger methods (`ACCOUNT_INACTIVE`, `TENANT_MISMATCH`) with explicit PII non-disclosure assertions on both warranty and maintenance tracking endpoints.
  - `origin/main` (`6198e4c`) additions verified preserved: `POST /api/whatsapp/logs/resend` (`routes/api.php:737`), `'code' => 'MAIN'` (`SuperAdminPlansAndDevicesTest.php:432`), `'user_type' => 'admin'` (`InvoiceTemplatesAndPdfTest.php:51`).
  - No assertions weakened across modified existing test suites.

### Non-Blocking Regression Follow-Ups
1. **`User.php:20-22` design drift:** Matches Low note above (omitted `is_active` defaults to `true` in PHP memory vs `false` in DB migration).
2. **Dart fallback (`packages/muqtaren_api/lib/src/maintenance/maintenance.dart:202-207`):** Web UI reads top-level `customer_phone` (unaffected) and `shared-types` accepts `phone_1?`, but the Dart client falls back to `customer['phone']` if top-level `customer_phone` is null (since `Customer::getPhoneAttribute()` is not in `$appends`). Recommend updating Dart fallback to read `phone_1`/`phone_2` or explicitly appending `phone` on those relation responses.
