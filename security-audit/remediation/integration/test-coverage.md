# Test Coverage Analysis — Phase 8.5 (Integrated Branch `556fe76`)

## 1. Exact Unique Test Inventory (De-Duplicated)

All figures below are measured directly against the integrated codebase (`integration/phase-8-critical-remediation` @ `556fe76`) running on **PostgreSQL 16.16** (`127.0.0.1:55432`):

| Metric | Count | Notes |
|---|---:|---|
| Total `*Test.php` files in `apps/backend/tests/` | **72** | `63` existing + `9` new security suites |
| Total **unique** PHPUnit test methods | **503** | `427` existing + `76` new security test methods |
| Integrated full-suite PostgreSQL 16.16 result | **503 / 503 passed** | `0` failures, `0` errors, `49.85s` (`EXIT_CODE=0`) |
| Total assertions (PG 16.16 full suite) | **4,985** | `4,103` existing + `882` new security assertions |
| Multi-process PG 16.16 concurrency tests | **5 / 5 passed** | Stock, Safe, Wallet overdraft, 4-worker duplicate `SyncController::batch()`, UNIQUE `23505` |

*Correction vs earlier Phase 8 sum:* The Phase 8 `315` figure summed 9 separate branch runs (including 48 duplicate existing-test executions) and miscounted `MetaWebhookAndNovaIsolationTest.php` as 9 tests instead of 3 methods. On the integrated branch, there are **76 unique new security test methods** (16+18+8+4+8+8+3+3+8; `PublicWarrantyTrackingTest` grew from 17 to 18 in `2b57645`).

## 2. Per-Finding Integrated Test Table (Measured on PostgreSQL 16.16)

| Finding | Security Test File | Original Tests Run (Phase 8 Isolated) | New Tests (Unique Methods) | Integrated PG 16 Result | Assertions (New Suite) | Independent Review |
|---|---|---:|---:|---|---:|---|
| `MO7I-SEC-001` | `TenantIsolationRegressionTest.php` | 37 (isolated) | **16** | **16 / 16 PASS** (2.94s) | **67** | Pending Phase 8.5 verifier |
| `MO7I-SEC-002` | `PublicWarrantyTrackingTest.php` | 6 (isolated) | **18** | **18 / 18 PASS** (3.15s) | **161** | Pending Phase 8.5 verifier |
| `MO7I-SEC-003` | `SuperAdminRoleMatrixTest.php` | 43 (isolated) | **8** | **8 / 8 PASS** (2.98s) | **260** | Pending Phase 8.5 verifier |
| `MO7I-SEC-004` | `ImpersonationIsolationTest.php` | 21 (isolated) | **4** | **4 / 4 PASS** (2.77s) | **68** | Pending Phase 8.5 verifier |
| `MO7I-SEC-005` | `OfflineSyncSecurityTest.php` | 17 (isolated) | **8** | **8 / 8 PASS** (2.68s) | **53** | Pending Phase 8.5 verifier |
| `MO7I-SEC-006` | `PosTreasuryIntegrityTest.php` | 39 (isolated) | **8** | **8 / 8 PASS** (7.74s) | **73** | Pending Phase 8.5 verifier |
| `MO7I-SEC-007` | `BillingUpgradeSecurityTest.php` | 22 (isolated) | **3** | **3 / 3 PASS** (3.19s) | **21** | **PARTIAL** (Webhook uncovered) |
| `MO7I-SEC-009` | `MetaWebhookAndNovaIsolationTest.php` | 43 (isolated) | **3** | **3 / 3 PASS** (3.37s) | **50** | Pending Phase 8.5 verifier |
| `MO7I-SEC-010` | `PdfSanitizerSecurityTest.php` | 12 (isolated) | **8** | **8 / 8 PASS** (3.00s) | **129** | Pending Phase 8.5 verifier |
| **Combined Existing** | `63` existing `*Test.php` files | *(~228 previously unrun)* | — | **427 / 427 PASS** | **4,103** | Pending Phase 8.5 verifier |
| **TOTAL (Unique)** | **72 `*Test.php` files** | — | **76** | **503 / 503 PASS** | **4,985** | — |

## 3. Remaining Coverage Gaps

1. **`MO7I-SEC-007` Protected Webhook (CRITICAL GAP):** Zero security tests for `BillingWebhookController.php` (fail-closed secrets, Paymob `order.data` forgery, amount/currency mismatch, Stripe/Paymob replay protection). All 4 existing tests in `BillingWebhookTest.php` currently rely on the fail-open `! app()->isProduction()` bug.
2. **`MO7I-SEC-009` Method Atomicity:** `MetaWebhookAndNovaIsolationTest.php` packs multiple scenarios into 3 test methods.
3. **Frontend / E2E Coverage:** Zero automated Playwright/Next.js build tests run on `apps/web` during Phase 8.5.
4. **Live Infrastructure Coverage (`Needs Validation`):** PostgreSQL 18, Redis 7 rate-limiter persistence, and live Gotenberg 8.29 Docker egress isolation remain untested in this sandbox.
