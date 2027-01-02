# MO7I-SEC-005 — Offline Sync Financial & Device Integrity Remediation

- **Finding ID:** `MO7I-SEC-005`
- **Severity:** Critical
- **Branch / Worktree:** `security/fix-MO7I-SEC-005` (branched from `90753df`, no commit/push/merge)
- **Status:** **Fixed**
- **Independent Review:** **APPROVED** (Round 3, subagent `e18b8fdfb7af08429cde6c7d998e2c62`)

---

## 1. Root Cause Summary

`POST /api/sync/batch` (`SyncController::batch()`) and `InventoryLedgerService::resolveConversionFactor()` trusted client-supplied offline sync payloads without enforcing RBAC, device registration approval, catalog pricing, payment/credit rules, or DB-authoritative unit conversion factors:
1. Any authenticated tenant role (e.g., `driver` or `customer`) could submit `invoice_created` offline sync batches.
2. Unknown or revoked devices could bypass seat/approval checks because `SyncController` did not enforce `RegisteredDevice` approval and `RegisteredDevice::bindOrTouch()` auto-approved unknown devices on login (`status => 'active', is_approved => true`).
3. `InventoryLedgerService::resolveConversionFactor()` trusted client-supplied `$explicitFactor` (`conversion_factor: 0.001`), allowing inventory depletion bypass.
4. `SyncController` accepted client-supplied `unit_price`, `subtotal`, `grand_total`, `paid_amount`, `cashier_id`, and empty `items`, without recomputing totals from catalog prices, validating payment/credit limits, posting Safe transactions, or posting balanced canonical GL entries.

---

## 2. Changes Made

| File | Change Summary |
|---|---|
| `apps/backend/app/Http/Controllers/Api/SyncController.php` | Enforced POS/sync RBAC (`sync_offline_sales` / `create_sales`, rejecting `driver`, `customer`, and unauthorized custom roles); enforced approved non-revoked `RegisteredDevice` via `assertApprovedForSync()`; enforced server-authoritative catalog pricing (`resolveAuthoritativeUnitPrice()`), discount permission enforcement, finite-float validation, empty/zero-resolved-item rejection, open `shift_id` validation, strict `ALLOWED_PAYMENT_METHODS`, full payment on non-credit sales (`sync.underpayment_rejected`), verified active non-blacklisted tenant `Customer` (`is_active !== false` and `credit_status !== 'blacklisted'`) + `credit_limit` check + atomic `current_balance` increment on `credit` sales; authenticated cashier binding; cross-tenant `SyncEventLog::withoutGlobalScopes()` replay guard; Safe crediting + canonical GL posting (`2120` Output VAT, `5101` COGS, `1210` Inventory, `1112`/`1111`/`1120`/`1130`, `4101`); post-transaction audit log flushing (`flushAuditEvents()`) so `sync.price_tampering_rejected` persists even after rollback. |
| `apps/backend/app/Models/RegisteredDevice.php` | Changed `bindOrTouch()` so newly seen devices are created as `status => 'pending', is_approved => false` (preventing login-then-sync self-approval bypass); added `assertApprovedForSync()` requiring an approved, active, non-revoked device and recording unknown sync devices as `pending`. |
| `apps/backend/app/Services/Inventory/InventoryLedgerService.php` | Hardened `resolveConversionFactor(?ProductUnit $unit, mixed $explicitFactor = null)` to ignore `$explicitFactor` completely and exclusively use DB `$unit->factor` (> 0) or fallback `1.0`. |
| `apps/backend/tests/Feature/Security/OfflineSyncSecurityTest.php` | Added 8 comprehensive security regression tests covering RBAC denial, device approval/revocation & login-then-sync non-auto-approval, DB-only unit conversion factor (`resolveConversionFactor`), price/total tampering & post-rollback audit log persistence, Safe + canonical VAT (`2120`) GL posting, replay idempotency, cash underpayment, empty items, and blacklisted/inactive customer credit sale rejection. |
| `apps/backend/tests/Feature/SyncAuthContractTest.php`, `BrandAndBarcodeRegistryTest.php`, `InventoryLedgerServiceTest.php`, `SuperAdminPlansAndDevicesTest.php` | Updated existing test fixtures to pre-approve registered devices and align with authoritative DB-only unit conversion factors. |

---

## 3. TDD & Verification Evidence

### RED Phase (Before Fix)
- `OfflineSyncSecurityTest`: **4/4 failing** as expected (`200` for driver sync, `200` for missing/unknown device, `99.999` stock instead of `76.0` on `conversion_factor: 0.001`, tampered `0.01` invoice accepted).

### GREEN Phase (After Fix & Independent Review Rounds 1–3)
Executed in isolated PHPUnit runner (`APP_ENV=testing DB_CONNECTION=sqlite DB_DATABASE=:memory:`):
- `OfflineSyncSecurityTest.php` + `SyncAuthContractTest.php` + `BrandAndBarcodeRegistryTest.php` + `InventoryLedgerServiceTest.php`: **24/24 passed (181 assertions)**.
- `SuperAdminPlansAndDevicesTest.php --filter test_registered_device_seat_limits_and_revocation_across_login_otp_and_sync`: **1/1 passed (38 assertions)**.
- **Total:** **25/25 passed (219 assertions)**.

### Needs Validation (PostgreSQL-Only)
- `SuperAdminPlansAndDevicesTest::test_quota_guard_enforces_plan_limits_across_resources_and_respects_active_overrides` fails on SQLite `:memory:` due to pre-existing `branches.code NOT NULL` PG default behavior; must be validated against PostgreSQL 18 in CI/staging.

---

## 4. Protected Paths & Scope Compliance
- Zero edits to `AuthController.php`, `BillingWebhookController.php`, `routes/api.php`, migrations, lockfiles, or CI workflows.
- `main` (`90753df`) untouched.
