# MO7I-SEC-006 — POS Sales, Returns, Voids & Treasury Integrity Remediation

- **Finding ID:** `MO7I-SEC-006`
- **Severity:** Critical
- **Branch / Worktree:** `security/fix-MO7I-SEC-006` (branched from `90753df`, no commit/push/merge)
- **Status:** **Fixed**
- **Independent Review:** **APPROVED** (Round 2, subagent `b25fff6b9c10f32201f265e9de41bd9c`)

---

## 1. Root Cause Summary

POS sales, returns, invoice voids, and treasury shift-reconciliation/transfer endpoints trusted client-controlled financial parameters and lacked strict authorization, server-authoritative pricing, safe-type invariants, and concurrency locking:
1. `SalesController::store()` allowed any authenticated user (including `driver`/inactive-role users) to create POS invoices, accepted client `unit_price` overrides (e.g., `0.00`) and unlimited manual discounts without permission or supervisor override, skipped blacklisted/inactive customer and credit-limit enforcement, and allowed fixed-fee digital service fee undercutting via `customer_paid`.
2. `SalesController::storeReturn()` allowed duplicate `invoice_item_id` entries in a single return payload to exceed original sold quantities, trusted client-supplied `discount_reverted: 0` (refunding full pre-discount value), and fell back to client-supplied `conversion_factor` on unlinked returns.
3. `SalesController::voidInvoice()` never reversed `SafeTransaction` inflows for voided cash/card invoices, clamped negative customer balances to `0` (destroying legitimate customer store credits), and originally risked under-reversing card invoices with partial card returns.
4. `TreasuryController::closeShiftReconciliation()` lacked POS operator & shift-ownership authorization, accepted non-`pos_drawer` safes and negative denominations, immediately credited destination `main_safe` with unverified cashier-claimed surpluses (allowing instant money creation), and risked minting cash into `pos_drawer` if a pending shift transfer was later rejected.
5. `TreasuryController::safeDrop()` lacked strict `pos_drawer -> main_safe` enforcement and pending confirmation, `confirmTransfer()` accepted `received_amount > sent_amount` (minting arbitrary balances), `rejectTransfer()` checked transfer status outside the transaction lock, and `createSafe()` double-counted `opening_balance`.

---

## 2. Changes Made

| File | Change Summary |
|---|---|
| `apps/backend/app/Http/Controllers/Api/SalesController.php` | Added `ensurePosSalesAuthorized()` (enforcing POS roles/permissions and denying inactive custom roles early with `403 ROLE_INACTIVE`); added finite upper bounds (`max:999999999` / `max:999999`) on monetary/quantity inputs; enforced server-authoritative catalog pricing (`resolveCatalogUnitPrice()`) and supervisor override/permission gates (`authorizeSensitiveAction()` consuming `SupervisorOverride` tokens) for downward price overrides, manual line/invoice discounts, digital-service fixed-fee reductions, and credit-limit overages; blocked blacklisted (`credit_status === 'blacklisted'`) and inactive (`is_active === false`) customers on credit sales; hardened `storeReturn()` with aggregated per-`invoice_item_id` remaining-quantity validation, server-computed prorated `discount_reverted`, and strict `1.0` fallback conversion factor (never trusting client `conversion_factor`); hardened `voidInvoice()` to preserve signed negative customer credit balances and reverse original `SafeTransaction` inflows net of actual non-reversal `SafeTransaction` credit payouts linked to non-voided `SalesReturnsInvoice` records. |
| `apps/backend/app/Http/Controllers/Api/TreasuryController.php` | Added `ensurePosTreasuryOperator()` and `isTreasuryManager()` (denying inactive assigned custom roles early with `403 ROLE_INACTIVE`); hardened `closeShiftReconciliation()` with ownership check (`SHIFT_OWNERSHIP_DENIED`), `pos_drawer` source and `main_safe` destination checks, non-negative bounded denominations (`min:0|max:1000000`) and float (`max:999999999`), locking inside `DB::transaction()`, unified 2-step ledger settlement (settling verified variance first without minting unverified cashier surplus, then creating a `pending` `SafeTransfer` capped to available book cash and recording `transfer_out` via `TreasuryService::recordTransaction()` so `balance_before - amount === balance_after` always holds and transfer rejection cannot mint cash); hardened `safeDrop()` (`pos_drawer -> main_safe` only, `pending` transfer); hardened `confirmTransfer()` (`received_amount <= sent_amount` + `lockForUpdate()` replay guard); hardened `rejectTransfer()` (`SafeTransfer::lockForUpdate()->findOrFail($id)` and status check inside `DB::transaction()`); fixed `createSafe()` so `opening_balance` is seeded once via `TreasuryService::recordTransaction()` without doubling. |
| `apps/backend/tests/Feature/Security/PosTreasuryIntegrityTest.php` | Added 8 comprehensive security regression tests covering POS role/price/discount overrides & valid `SupervisorOverride` tokens, blacklisted/inactive/credit-capped customers, duplicate return amplification & `discount_reverted` manipulation, invoice void safe reversal & negative customer credit preservation, shift-close ownership/drawer/denomination/pending-transfer enforcement, `safeDrop` vault-drain blocking, `confirmTransfer` cap/replay & `createSafe` opening balance accuracy, plus Round 2 regressions (shift-close transfer rejection balance integrity, free-return `conversion_factor` locking, and card invoice void full reversal after partial card return). |

---

## 3. TDD & Verification Evidence

### RED Phase (Before Fix)
- `PosTreasuryIntegrityTest`: **7/7 failing** cleanly against baseline `90753df`, proving every exploit path (driver POS invoice creation, `unit_price: 0`, 100% discount, blacklisted/over-limit credit sale, duplicate return amplification, `discount_reverted: 0`, unreversed void safe balance & clobbered negative customer credit, cross-cashier shift close with 50,000 surplus minting `main_safe`, `safeDrop` draining `main_safe -> bank_account`, `confirmTransfer` inflating `10 -> 99,999`, and `createSafe` doubling `500 -> 1,000`).

### GREEN Phase (After Fix & Independent Review Rounds 1–2)
Executed in isolated PHPUnit runner (`APP_ENV=testing DB_CONNECTION=sqlite DB_DATABASE=:memory:`):
- `PosTreasuryIntegrityTest.php` + `PosSaleStockDecrementTest.php` + `InclusiveVatSalesTest.php` + `DigitalServicesPosAndSupplierTest.php` + `InventoryLedgerServiceTest.php` + `ProductUnitsAndMediaTest.php` + `RbacGranularRoutesTest.php`: **46/46 passed (498 assertions)**.
- `Round8BugFixesTest.php --filter test_r8_3_closing_shift_with_zero_count_settles_negative_drawer_to_zero`: **1/1 passed (8 assertions)**.
- **Total:** **47/47 passed (506 assertions)**.

### Needs Validation (PostgreSQL-Only)
- `Round8BugFixesTest::test_r8_1_sales_report_uses_database_timezone_safe_hourly_grouping` uses PostgreSQL-only `EXTRACT(HOUR FROM created_at)` and cannot execute on SQLite `:memory:`; must be validated against PostgreSQL 18 in CI/staging.

---

## 4. Protected Paths & Scope Compliance
- Zero edits to `AuthController.php`, `BillingWebhookController.php`, `config/sanctum.php`, `routes/api.php`, migrations, lockfiles, or CI workflows.
- `main` (`90753df`) untouched.
