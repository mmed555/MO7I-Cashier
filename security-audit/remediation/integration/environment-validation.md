# Environment Validation — Phase 8.5

## 1. Environment Matrix

| Component | Target | Available in Sandbox | Status | Evidence |
|---|---|---|---|---|
| **PHP Runtime** | PHP 8.3 | PHP `8.3.38` (CLI, NTS) | **VALIDATED** | Full PHPUnit + multi-process concurrency scripts executed |
| **PostgreSQL 16** | PostgreSQL (real DB) | **PostgreSQL 16.16** (`127.0.0.1:55432`, isolated ephemeral `/tmp/mo7i-phase85-pgdata`) | **VALIDATED** | **503/503 PHPUnit tests passed (4,985 assertions, 49.85s)** + **5/5 multi-process concurrency tests passed** |
| **PostgreSQL 18** | PostgreSQL 18 | Not installed (available binaries: `15`, `16`, `19`) | **`Needs Validation`** | Must execute in staging/CI PG 18 container before production |
| **Redis 7** | Redis 7 | Not installed (`redis-server` not found) | **`Needs Validation`** | Tests used `CACHE_STORE=array` / `QUEUE_CONNECTION=sync`; verify rate-limit persistence (`002`, `009`, `010`) and queue jobs on real Redis 7 |
| **Gotenberg 8** | Gotenberg 8.29 + Docker Compose | Docker CLI `20.10.24` installed, but Docker daemon **not running** (`Cannot connect to the Docker daemon at unix:///var/run/docker.sock`) | **`Needs Validation`** | Static assertions on `deploy/gotenberg-compose.yml` & `ChromiumPdfRenderer::buildCommand()` passed; live container egress/SSRF isolation & `127.0.0.1:3001/health` must be tested in staging |
| **Frontend (`apps/web`)** | Build/UI verification | Static code inspection performed on `subscription/page.tsx` | **`Needs Validation`** | Full `next build` / Playwright E2E not executed in this phase |

## 2. Ephemeral PostgreSQL 16.16 Full-Suite Discovery & Verification

### Initial PG 16.16 Run (Before `556fe76`)
- Result: `491 passed, 7 failed, 5 errors / 503 tests` (4,896 assertions).
- Root causes uncovered exclusively because we ran real PostgreSQL instead of SQLite `:memory:`:
  1. **REAL BUG (`MO7I-SEC-005`):** `SyncController.php:900` posted journal entry `'type' => 'sales'`, violating PostgreSQL `CHECK` constraint `journal_entries_type_check` (`'automated', 'manual', 'opening', 'adjustment', 'closing'`).
  2. **REAL BUG (Pre-existing on `6198e4c`, surfaced by `MO7I-SEC-002` test):** `WarrantyController.php:27,133` and `MaintenanceTicketController.php:27,189` selected nonexistent `customers.phone` column (`SQLSTATE[42703]`).
  3. **Test Fixture Bug (`MO7I-SEC-007`):** `BillingUpgradeSecurityTest.php:48` inserted `'subscription_status' => 'trial'`, violating PostgreSQL `CHECK` constraint `tenants_subscription_status_check` (`'trialing', 'active', 'grace_period', 'suspended', 'cancelled'`).
  4. **Runner Layout Issue:** Symlinked `vendor/` caused Composer's `autoload_classmap.php` (`dirname(__DIR__)`) to resolve `$baseDir` to `mo7i-audit-phpunit` instead of `mo7i-runner-repo/apps/backend`, breaking `../../deploy` and `../../resources` path lookups in `PdfSanitizerSecurityTest` and `ThemeMarketplaceApiTest`.

### Re-Run After Commit `556fe76` + Clean Runner `vendor/` Layout
- **Targeted re-run (5 affected suites):** `45/45 passed, 411 assertions, 4.72s`.
- **Full suite (`phpunit.xml`):** **`503/503 passed, 4,985 assertions, 0 failures, 0 errors, 49.85s`** (`EXIT_CODE=0`).

## 3. Multi-Process PostgreSQL 16.16 Concurrency Verification

Executed using parallel child PHP workers synchronized via filesystem barrier against `127.0.0.1:55432`:

| Test Case | Workers | Expected | Actual | Result |
|---|---:|---|---|---|
| `SELECT ... FOR UPDATE` Stock Deduction | 6 (×3 qty) | `82` | `82` | **PASS** |
| `SELECT ... FOR UPDATE` Safe Deposit | 6 (×25.50) | `1153.00` | `1153.00` | **PASS** |
| `SELECT ... FOR UPDATE` Digital Wallet Debit (Overdraft Race) | 5 (×60 from 100) | 1 debited, balance `40.00` | 1 debited, balance `40.00` | **PASS** |
| Concurrent Duplicate `SyncController::batch()` (same `event_id`) | 4 parallel | 1 invoice, 1 `sync_event_logs` row, stock `81` | 1 invoice, 1 `sync_event_logs` row, stock `81` *(all 4 returned HTTP 200)* | **PASS** |
| PostgreSQL `UNIQUE` Constraint (`sync_event_logs.event_id`) | 1 dup insert | SQLSTATE `23505` | Caught `23505` | **PASS** |

*Note on `concurrent_duplicate_offline_sync`:* All 4 parallel workers returned HTTP `200` with `processed: 1, duplicate: 0` (the 3 racing duplicates are safely absorbed with zero duplicate invoices or stock deductions; reporting `duplicate: 1` for race losers is a minor non-security telemetry refinement).

## 4. Schema Fact Verified Directly on PostgreSQL 16.16 (`MO7I-SEC-007` Blocker)

- `public.platform_invoices.tenant_id` is **`NOT NULL`**.
- `public.platform_invoices.external_reference` has **only a non-unique `btree` index** (`platform_invoices_external_reference_index`) — confirming no DB-level idempotency guarantee exists yet for concurrent webhook deliveries.
