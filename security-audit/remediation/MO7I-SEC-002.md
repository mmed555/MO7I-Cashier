# Remediation Report — MO7I-SEC-002

- **Finding ID**: `MO7I-SEC-002`
- **Title**: Unauthenticated Cross-Tenant Maintenance & Warranty Tracking Leaks Device Passcodes, Customer PII, National IDs, and Cost Prices
- **Severity**: Critical
- **Status**: **Fixed**
- **Branch**: `security/fix-MO7I-SEC-002` (base `90753df`, uncommitted isolated worktree)
- **Worktree**: `/root/.t3/userdata/providers/antigravity/64cac170c477f40591d26aa6c72323bd015c9b62b212c83ae59511ee66f5b7cf/antigravity-acp/worktrees/80666abf-bbaa-428b-bebd-e1600c161fbe/security-fix-MO7I-SEC-002`
- **Independent Security Review**: **APPROVED** (2 rounds; Round 1 findings 1–4 and 6 resolved and verified; Finding 5 documented as schema-migration follow-up under Phase 8 Stop Gate)

---

## 1. Root Cause Analysis

1. `TenantScope::apply()` explicitly exempted `api/maintenance-tickets/track/*`, `api/warranties/check`, and `api/warranties/check/*`, disabling multi-tenant isolation globally on both public endpoints.
2. `MaintenanceTicketController::track()` and `WarrantyController::check()` queried tickets and warranties across all tenants without requiring a resolved tenant context (`current_tenant_id`), without secondary ownership proof (`phone_last4`), and without rate limiting.
3. Both endpoints serialized raw Eloquent models and relations (`customer`, `product`, `invoice`, `branch`, `technician`), directly exposing `passcode`, `customer.national_id`, `customer.phone_1`, `customer.email`, `customer.address`, `product.purchase_price`, `diagnosis_notes`, internal `cost`, and `tenant_id` to unauthenticated callers.
4. `MaintenanceTicket` did not hide `passcode` in `$hidden`, allowing accidental serialization wherever the model was returned.
5. Independent review also caught defense-in-depth gaps:
   - Over-permissive authenticated staff fast-path (allowing low-privilege `cashier`/`driver`, inactive users, or cross-tenant users to bypass `phone_last4` or trigger lazy DB writes on `GET`).
   - IP-only rate limiting being insufficient against distributed brute-force on a 4-digit `phone_last4` PIN.
   - Non-string array `phone_last4` causing HTTP 500 instead of 422, Arabic-Indic digit handling, and multibyte-unsafe masking.

---

## 2. Blast Radius & Compatibility

- **Verified callers**: Checked `apps/web` and `apps/backend/tests/Feature/MaintenanceAndWarrantyTest.php`.
- **Preserved behavior**:
  - Public customers tracking via tenant subdomain/header (`Host` / `X-Tenant-Slug` / `X-Tenant-ID`) with valid `ticket_number`/`code` + `phone_last4` (supporting ASCII, Arabic-Indic `٠-٩`, and Eastern Arabic-Indic `۰-۹` digits) receive safe status, device summary, masked phone/serial, and sanitized public cost/date fields.
  - Authorized maintenance staff (active tenant staff with `maintenance_manage` permission, legacy `owner`/`admin`/`tenant_admin` without `role_id`, or `owner`/`support` SuperAdmin with matching `ImpersonationSession`) continue retrieving operational details on `GET /api/maintenance-tickets/track/{ticketNumber}` and `GET /api/warranties/check/{code}` without needing `phone_last4`, and `MaintenanceTicketController::show()` retains explicit `makeVisible('passcode')` for authenticated staff.
  - `MaintenanceAndWarrantyTest.php` passes 6/6 with zero modifications.
- **No schema changes, no dependency changes, no `AGENTS.md` protected paths touched.**

---

## 3. Files Modified / Added

- `apps/backend/app/Models/Scopes/TenantScope.php`
  - Removed `api/maintenance-tickets/track/*`, `api/warranties/check`, and `api/warranties/check/*` from `$publicTenantExemptPaths`.
- `apps/backend/routes/api.php`
  - Added distinct named throttle middlewares: `throttle:10,1,public_ticket_track` on `GET /api/maintenance-tickets/track/{ticketNumber}` and `throttle:10,1,public_warranty_check` on `GET /api/warranties/check/{code?}`.
- `apps/backend/app/Models/MaintenanceTicket.php`
  - Added `protected $hidden = ['passcode'];` so device passcodes are excluded from default JSON serialization across all endpoints.
- `apps/backend/app/Http/Controllers/Api/MaintenanceTicketController.php`
  - Called `$ticket->makeVisible('passcode')` exclusively on authenticated `show()`.
  - Hardened `track()`:
    - Requires resolved `current_tenant_id` (`403 TENANT_CONTEXT_REQUIRED` otherwise) and scopes query strictly by `tenant_id`.
    - Validates `phone_last4` as `nullable|string|max:10` (returns `422` on array/malformed types).
    - Enforces `isAuthorizedMaintenanceStaff()` (requires `is_active`, tenant match or matching `ImpersonationSession` for `owner`/`support`, and `maintenance_manage` permission or legacy owner/admin role) — blocking `cashier`, `driver`, inactive, and cross-tenant users from staff bypass.
    - Enforces per-`(tenantId, sha256(lower(ticketNumber)))` `RateLimiter` lockout (5 failed attempts / 15-minute decay → `429 TOO_MANY_ATTEMPTS`), applied uniformly across missing/mismatched records to prevent existence oracles and rotating-IP brute-force.
    - Normalizes Arabic-Indic (`٠-٩`) and Eastern Arabic-Indic (`۰-۹`) digits with strict `/^\d{4}\z/` matching against stored customer/ticket phone digits; masks phone numbers with UTF-8-safe `mb_substr`.
    - Returns explicit minimal public DTO (omitting `passcode`, `diagnosis_notes`, `customer`, `national_id`, `phone_1`, `email`, `purchase_price`, `tenant_id`).
- `apps/backend/app/Http/Controllers/Api/WarrantyController.php`
  - Applied identical tenant-context requirement, `isAuthorizedMaintenanceStaff()` gate, per-`(tenantId, code)` brute-force lockout (`429 TOO_MANY_ATTEMPTS`), Arabic-Indic digit normalization, and UTF-8-safe masking to `check()` (both `ProductWarranty` and fallback `MaintenanceTicket` branches).
  - Replaced raw Eloquent model serialization with explicit safe DTOs for both public and staff callers (never leaking `passcode`, `national_id`, `purchase_price`, `phone_1`, or raw relations).
  - Restricted lazy `status = 'expired'` persistence to authorized staff only (unauthenticated `GET` never mutates DB state).
- `apps/backend/tests/Feature/Security/PublicWarrantyTrackingTest.php` *(new)*
  - 17 regression tests covering unauthenticated missing-tenant rejection, cross-tenant isolation, `phone_last4` enforcement (including wrong PIN, short stored phone, Arabic-Indic digits, array input `422`), zero-PII/passcode/cost-price public DTO verification, rotating-IP per-record `429` lockout, IP throttle enforcement, low-privilege (`cashier`/`driver`) & inactive & cross-tenant staff rejection, impersonation tenant binding, `Host` subdomain resolution, `passcode` omission on model lists/warranty fallback, and authorized staff access.

---

## 4. TDD Verification Evidence

- **Before fix (RED)**:
  - Command: isolated PHPUnit runner (SQLite `:memory:`) on `PublicWarrantyTrackingTest.php`
  - Result: **8 tests, 1 passed (authorized staff baseline), 7 FAILED** — unauthenticated `track` and `check` returned `200` across tenants with `passcode: "998877"`, `national_id: "1099887766"`, `purchase_price: 420.25`, `phone_1: "0501234567"`, no `phone_last4` check, and no throttling.
- **After fix + independent review hardening (GREEN)**:
  - Command: isolated PHPUnit runner (SQLite `:memory:`) across:
    - `tests/Feature/Security/PublicWarrantyTrackingTest.php` (17 tests)
    - `tests/Feature/MaintenanceAndWarrantyTest.php` (6 tests)
  - Result: **`{"tool":"phpunit","result":"passed","tests":23,"passed":23,"assertions":208,"duration_ms":1776}`**

---

## 5. Independent Security Review Summary

- **Round 1 Verdict**: `CHANGES_REQUIRED` — Flagged (1) BFLA on authenticated staff fast-path, (2) 4-digit PIN brute-force across rotating IPs and shared throttle key, (3) HTTP 500 on array `phone_last4`, (4) Arabic-Indic digit normalization & UTF-8 masking, (5) advisory on `passcode` encryption at rest, and (6) expanded regression tests.
- **Round 2 Verdict**: **APPROVED** — Findings 1–4 and 6 verified resolved in code and tests; Finding 5 accepted as documented schema-migration follow-up.

---

## 6. Needs Validation / Follow-Up Notes

- **Passcode Encryption at Rest (Follow-up Migration)**: `maintenance_tickets.passcode` is currently defined as `VARCHAR(255)` (`$table->string('passcode')->nullable()`). Laravel `Crypt::encryptString()` on long passcodes exceeds 255 characters, so encrypting `passcode` at rest requires a dedicated DB migration (`TEXT` column + backfill of existing plaintext rows) which is excluded under the Phase 8 Stop Gate (no schema migrations). In the interim, `$hidden = ['passcode']` prevents accidental leakage across all JSON responses.
- **Frontend Coordination**: Public tracking/warranty UI clients that previously omitted `phone_last4` must pass `phone_last4` in query params (`?phone_last4=XXXX`) along with tenant `Host`/`X-Tenant-Slug`.
- **Redis Rate Limiter Validation**: Rate limiting was verified with `CACHE_STORE=array` in PHPUnit; verify throttle key behavior against Redis 7 in staging.
