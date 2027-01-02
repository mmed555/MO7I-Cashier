# MO7I-Cashier — Phase 8.5 Controlled Integration Report

## 1. Executive Summary

All 9 Phase 8 Critical security remediation branches have been cleanly committed on their original isolated branches and integrated into **`integration/phase-8-critical-remediation` @ `556fe76`** (branched from **`origin/main` @ `6198e4c`**). Running the **full 503-test backend PHPUnit suite against real PostgreSQL 16.16** uncovered and resolved a **critical PostgreSQL check-constraint bug** in `SyncController.php:900` (`'type' => 'sales'` → `'automated'`), a **PostgreSQL undefined-column 500** in `WarrantyController`/`MaintenanceTicketController` (`customers.phone` → `phone_1,phone_2`), and an enum mismatch in `BillingUpgradeSecurityTest` (`'trial'` → `'trialing'`).

- **Integrated Full Suite (PostgreSQL 16.16):** **`503 / 503 passed`** (`4,985` assertions, `0` failures, `0` errors, `49.85s`).
- **Multi-Process PG 16.16 Concurrency Suite:** **`5 / 5 passed`** (`SELECT ... FOR UPDATE` stock/safe/wallet + 4-worker duplicate `SyncController::batch()` + `sync_event_logs` UNIQUE `23505`).
- **Independent Reviews:** Security Verifier **`APPROVED`** (`0` Critical/High bypasses); Regression Critic **`APPROVED`** (`0` dropped tests/assertions).
- **Protected Blocker:** `MO7I-SEC-007` remains **Partially Fixed** because `BillingWebhookController.php` is protected by `AGENTS.md:133` and remains byte-for-byte untouched.
- **Final Decision:** **`INTEGRATION PASSED WITH BLOCKERS`**

---

## 2. Base Commit & 3. Integration Branch

- **Local `main` (untouched):** `90753df` (`fix(whatsapp): include queued status in WhatsAppMessageLog type (#275)`)
- **Base Commit (`origin/main`, untouched):** `6198e4c` (`feat(whatsapp): add message selection and bulk/single resend (#276)`)
- **Integration Branch:** `integration/phase-8-critical-remediation` @ `556fe76c5cdd64909fe54403866742c601b32ce9` (`13` commits ahead of `6198e4c`)

---

## 4. Source Branches & 5. Commit Hashes

| # | Finding | Branch | Source Commit | Integrated Commit | Status |
|---|---|---|---|---|---|
| 1 | `MO7I-SEC-001` | `security/fix-MO7I-SEC-001` | `08c513f` | `64b1178` | Fixed & Integrated |
| 2 | `MO7I-SEC-002` | `security/fix-MO7I-SEC-002` | `66cea21` | `d78b811` | Fixed & Integrated |
| 3 | `MO7I-SEC-003` | `security/fix-MO7I-SEC-003` | `ca12dfa` | `2d1239f` | Fixed & Integrated |
| 4 | `MO7I-SEC-004` | `security/fix-MO7I-SEC-004` | `53d818c` | `19db48b` | Fixed & Integrated |
| 5 | `MO7I-SEC-005` | `security/fix-MO7I-SEC-005` | `c17adce` | `db522da` | Fixed & Integrated (+ PG fix `556fe76`) |
| 6 | `MO7I-SEC-006` | `security/fix-MO7I-SEC-006` | `b3639b2` | `c6c451d` | Fixed & Integrated |
| 7 | `MO7I-SEC-007` | `security/fix-MO7I-SEC-007` | `00cdb90` | `2b138ab` | **Partially Fixed** (`changePlan()` only; webhook blocked) |
| 8 | `MO7I-SEC-009` | `security/fix-MO7I-SEC-009` | `182380a` | `f65e0e4` | Fixed & Integrated |
| 9 | `MO7I-SEC-010` | `security/fix-MO7I-SEC-010` | `e1f3831` | `c208cdd` | Fixed & Integrated |

Full hashes and diff stats: [commits-inventory.md](./commits-inventory.md) and [branch-inventory.md](./branch-inventory.md).

---

## 6. Cherry-Pick Order

1. **Wave 1 — Tenant Isolation & Authorization:** `001` (`64b1178`) → `002` (`d78b811`) → `2b57645` (test alignment) → `003` (`2d1239f`) → `004` (`19db48b`).
2. **Wave 2 — Financial Integrity:** `005` (`db522da`) → `006` (`c6c451d`).
3. **Wave 3 — Billing (non-protected half):** `007` (`2b138ab`).
4. **Wave 4 — Webhook, AI & PDF:** `009` (`f65e0e4`) → `c947f8b` (integration fix) → `010` (`c208cdd`) → `08227be` (integration fix) → `556fe76` (PostgreSQL compatibility fix).

---

## 7. Shared Files Resolution

All 3 critical shared security files (`TenantScope.php`, `IdentifyTenant.php`, `EnsureSuperAdmin.php`), `routes/api.php`, `SuperAdminPlansAndDevicesTest.php`, and `InvoiceTemplatesAndPdfTest.php` were merged preserving every invariant from SEC-001/002/003/004/005/010 and `origin/main` (`6198e4c`). See [shared-files-resolution.md](./shared-files-resolution.md).

---

## 8. Regression Fixes

- `2b57645`: Aligned `PublicWarrantyTrackingTest` with `SEC-001` middleware precedence (`403 ACCOUNT_INACTIVE` / `403 TENANT_MISMATCH`) and strengthened PII non-disclosure assertions (`17` → `18` tests).
- `c947f8b`: Added `User::$attributes['is_active'] = true` and separated `TENANT_REQUIRED` (orphan, no header) vs `TENANT_MISMATCH` (header spoofing) in `ActionPermissionMiddleware` & `EnsureStoreManager`.
- `08227be`: Recognized `tenant_admin` in `SalesController::storeReturn()` and `authorizeSensitiveAction()` and dropped legacy `role === 'super_admin'` fallback.
- `556fe76`: Fixed PostgreSQL `CHECK` constraint crash in `SyncController.php:900` (`'sales'` → `'automated'`), nonexistent `customers.phone` SQL 500 in `WarrantyController` & `MaintenanceTicketController` (`phone_1,phone_2`), and `BillingUpgradeSecurityTest` fixture (`'trial'` → `'trialing'`).

Details: [regression-analysis.md](./regression-analysis.md).

---

## 9. POS Device Operational Impact & 10. Subscription UI Impact

- **POS Devices (`005` × `003`):** Unknown terminals register as `status = 'pending'`, `is_approved = false` and receive `403 DEVICE_PENDING_APPROVAL` on offline sync until approved by `super_admin:owner,support` via `POST /api/super-admin/tenants/{tenantId}/devices/{deviceId}/approve`.
- **Subscription UI (`007`):** `apps/web/src/app/admin/settings/subscription/page.tsx` cleanly surfaces HTTP `402 PAYMENT_REQUIRED` Arabic guidance in its error banner without crashing; self-service paid upgrades stay blocked until server-side checkout initiation + webhook hardening ADR are approved.

---

## 11. Unified Test Results & 12. PostgreSQL / Redis / Gotenberg Results

| Suite | Environment | Result | Assertions |
|---|---|---|---:|
| Full Backend Suite (`72` files: `63` existing + `9` security) | **PostgreSQL 16.16** (`127.0.0.1:55432`) | **503 / 503 PASS** (`49.85s`) | **4,985** |
| New Security Suites (`9` files, unique methods) | **PostgreSQL 16.16** | **76 / 76 PASS** | **882** |
| Multi-Process Concurrency (`stock`, `safe`, `wallet`, `SyncController::batch()`, `UNIQUE 23505`) | **PostgreSQL 16.16** | **5 / 5 PASS** | — |
| PostgreSQL 18 / Redis 7 / Gotenberg 8.29 Docker Compose | Unavailable in sandbox | **`Needs Validation`** | — |

Full per-finding breakdown: [test-coverage.md](./test-coverage.md) and [environment-validation.md](./environment-validation.md).

---

## 13. Independent Verifier Results

- **Fresh Independent Security Verifier:** **`APPROVED`** (`0` Critical/High bypasses; 3 Low defense-in-depth follow-ups).
- **Integration Regression Critic:** **`APPROVED`** (`0` dropped tests/assertions; 2 non-blocking follow-ups).

Details: [independent-verification.md](./independent-verification.md).

---

## 14. Remaining Findings & 15. Needs Validation

- **Critical Open Blocker:** `MO7I-SEC-007` (`BillingWebhookController.php` — untouched per `AGENTS.md:133`). Direct PostgreSQL 16.16 schema inspection re-confirmed `platform_invoices.tenant_id` is `NOT NULL` and `external_reference` has only a non-unique `btree` index. Requires formal ADR (`docs/adr/0034-*`) addressing all 6 draft patch gaps documented in [blockers.md](./blockers.md).
- **Low Follow-Ups (from Phase 8.5 reviewers):**
  1. `IdentifyTenant.php:194` vs `SyncController.php:137` device-fingerprint header/body precedence mismatch for `scope='device'` KillSwitch.
  2. `User.php:20-22` `$attributes['is_active'] = true` drift vs DB migration default `false`.
  3. `TenantScope.php:69-74` direct `ImpersonationSession` DB check parity.
  4. `packages/muqtaren_api/lib/src/maintenance/maintenance.dart:202-207` fallback expecting `customer['phone']` instead of `phone_1`/`phone_2`.
- **`Needs Validation`:** PostgreSQL 18, Redis 7 rate-limiter/queue persistence, live `deploy/gotenberg-compose.yml` SSRF/egress test, and `apps/web` build/E2E tests.
- **High/Medium/Low Phase 8 Audit Findings:** Explicitly out of scope for Phase 8.5 (not started).

---

## 16. Git Status

- `main`: `90753df` (clean of tracked changes; only untracked `security-audit/`).
- `origin/main`: `6198e4c` (untouched; zero pushes).
- All 9 `security/fix-MO7I-SEC-*` branches and worktrees: committed, intact, `CLEAN`.
- `integration/phase-8-critical-remediation`: `556fe76`, `CLEAN`, zero protected files modified, zero `security-audit/` files tracked.

---

## 17. Next Recommended Phase

1. **Owner Approval + ADR (`docs/adr/0034-*`) for `MO7I-SEC-007` (`BillingWebhookController.php`)**: Implement server-side checkout binding (`pending_platform_checkouts` or nullable `tenant_id`), unique webhook idempotency constraint, `invoice.payment_succeeded` replay guard, strict Paymob 20-field HMAC verification, and updated `BillingWebhookTest` + `BillingWebhookSecurityTest`.
2. **Optional Small Hardening PR on Integration Branch**: Fix the 3 Low follow-ups (`device_fingerprint` header/body mismatch check, Dart `phone_1`/`phone_2` fallback, `User` `is_active` default alignment).
3. **Staging CI Gate (`Needs Validation`)**: Execute full PHPUnit + concurrency suite on **PostgreSQL 18 + Redis 7**, live **`deploy/gotenberg-compose.yml`** SSRF smoke test, and `apps/web` build/E2E tests before authorizing merge to `main` and production rollout.

---

## Final Decision

# **`INTEGRATION PASSED WITH BLOCKERS`**

*Integration of all 8 fixed Critical remediations plus the non-protected half of `MO7I-SEC-007` passed cleanly with 503/503 PostgreSQL 16.16 tests, 5/5 concurrency tests, and dual independent `APPROVED` verdicts. Merge to `main` and production release remain blocked until `MO7I-SEC-007` (`BillingWebhookController.php`) is closed via approved ADR and PostgreSQL 18 / Redis 7 / Gotenberg 8 live staging checks pass.*
