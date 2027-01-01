# Shared Files Conflict Resolution — Phase 8.5

All 5 shared files across remediation branches (plus `InvoiceTemplatesAndPdfTest.php` against `origin/main` `6198e4c`) were merged manually with strict preservation of every security invariant.

## 1. `apps/backend/app/Models/Scopes/TenantScope.php` (`001`, `002`, `004`)
- **SEC-002 preserved:** Removed public tracking exemptions (`api/maintenance-tickets/track/*`, `api/warranties/check`, `api/warranties/check/*`).
- **SEC-001 preserved:** `super_admin` global-scope bypass requires `(bool) (auth()->user()?->is_active ?? false)`.
- **SEC-004 preserved:** `super_admin` global-scope bypass is blocked when `$request->attributes->has('impersonation_session')` OR token has `impersonation` / `tenant:impersonate` ability OR token name starts with `impersonation:`.
- **Fail-closed default:** Remaining missing-tenant queries enforce `$builder->whereRaw('1 = 0')`.

## 2. `apps/backend/app/Http/Middleware/IdentifyTenant.php` (`001`, `003`, `004`)
- **SEC-001 preserved:**
  - Resets tenant container/config context at request start.
  - Rejects inactive authenticated accounts (`403 ACCOUNT_INACTIVE`).
  - Authoritative tenant binding for non-super-admin authenticated users via `rejectMismatchedTenantSelectors()`.
  - `ctype_digit()` BIGINT guard against PostgreSQL `22P02` errors and host `:port`/trailing `.` normalization.
- **SEC-003 preserved:**
  - Exempts only active platform `owner` (`$user && $user->isSuperAdmin() && $user->is_active && $user->platform_role === 'owner'`) from `user`-scoped KillSwitch lockout.
  - Non-exempt scopes (`global`, `device`, `tenant`) continue to apply during impersonation.
- **SEC-004 preserved:**
  - Expands impersonation token detection to `impersonation`, `tenant:impersonate`, and `impersonation:*` prefix.
  - Enforces `$tokenExpired` validation (`401 IMPERSONATION_EXPIRED`).
  - Rejects missing impersonated tenant (`403 TENANT_MISMATCH`).
  - Consolidates comma-separated header value splitting inside the unified selector validator.

## 3. `apps/backend/app/Http/Middleware/EnsureSuperAdmin.php` (`003`, `004`)
- **Verified Execution Order:**
  1. Verify `$user->isSuperAdmin()` (`403 SUPER_ADMIN_REQUIRED`).
  2. **SEC-004 FIRST:** Reject impersonation context (`403 IMPERSONATION_SUPER_ADMIN_FORBIDDEN`) on all Super-Admin routes except `isAllowedImpersonationEndRoute($request)` (`POST ImpersonationController@end`).
  3. **SEC-003 SECOND:** Validate `platform_role` against `User::PLATFORM_ROLES` and normalize middleware role parameters (`[,|]`), defaulting empty/malformed parameters fail-closed to `['owner']` (`403 INSUFFICIENT_PLATFORM_ROLE`).
- This guarantees impersonating `support` accounts hitting `owner`-only endpoints receive `IMPERSONATION_SUPER_ADMIN_FORBIDDEN` rather than `INSUFFICIENT_PLATFORM_ROLE`.

## 4. `apps/backend/routes/api.php` (`002`, `010`, + `origin/main` `6198e4c`)
- Disjoint line ranges preserved cleanly:
  - `010`: `preview-html`, `preview-pdf` inside `store_manager` + `can_action:settings_general` with throttles; `print/report/pdf` throttled.
  - `002`: `maintenance-tickets/track/{ticketNumber}` and `warranties/check` throttled.
  - `6198e4c`: `POST /api/whatsapp/logs/resend` retained intact.

## 5. `apps/backend/tests/Feature/SuperAdminPlansAndDevicesTest.php` (`003`, `005`, + `origin/main` `6198e4c`)
- Preserved `6198e4c` (`'code' => 'MAIN'`), `003` (`owner` platform role updates), and `005` (pending-device assertion + explicit approval before offline sync).

## 6. `apps/backend/tests/Feature/InvoiceTemplatesAndPdfTest.php` (`010` + `origin/main` `6198e4c`)
- Identical 1-line addition (`'user_type' => 'admin',`) deduplicated cleanly.
