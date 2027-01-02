# Changed Files Matrix — Phase 8.5 (`6198e4c..556fe76`)

Total unique paths modified/added across all 9 source branches and integration commits: **52 unique files** (`43` modified tracked files + `9` new security test files).

| File Path | 001 | 002 | 003 | 004 | 005 | 006 | 007 | 009 | 010 | Integration Fix | Notes |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|---|
| `apps/backend/app/Http/Middleware/IdentifyTenant.php` | M | | M | M | | | | | | | Shared (3 branches, manual merge) |
| `apps/backend/app/Models/Scopes/TenantScope.php` | M | M | | M | | | | | | | Shared (3 branches, manual merge) |
| `apps/backend/app/Http/Middleware/EnsureSuperAdmin.php` | | | M | M | | | | | | | Shared (2 branches, order-sensitive merge) |
| `apps/backend/routes/api.php` | | M | | | | | | | M | | Shared (2 branches + `6198e4c`) |
| `apps/backend/tests/Feature/SuperAdminPlansAndDevicesTest.php` | | | M | | M | | | | | | Shared (2 branches + `6198e4c`) |
| `apps/backend/tests/Feature/InvoiceTemplatesAndPdfTest.php` | | | | | | | | | M | | Identical line dedup w/ `6198e4c` |
| `apps/backend/app/Http/Middleware/ActionPermissionMiddleware.php` | M | | | | | | | | | `c947f8b` | `TENANT_REQUIRED` vs `TENANT_MISMATCH` |
| `apps/backend/app/Http/Middleware/EnsureStoreManager.php` | M | | | | | | | | | `c947f8b` | `TENANT_REQUIRED` vs `TENANT_MISMATCH` |
| `apps/backend/app/Models/User.php` | | | | | | | | | | `c947f8b` | Default `$attributes['is_active'] = true` |
| `apps/backend/app/Http/Controllers/Api/MaintenanceTicketController.php` | | M | | | | | | | | `556fe76` | PG fix: `customer:id,name,phone_1,phone_2` |
| `apps/backend/app/Http/Controllers/Api/WarrantyController.php` | | M | | | | | | | | `556fe76` | PG fix: `customer:id,name,phone_1,phone_2` |
| `apps/backend/app/Models/MaintenanceTicket.php` | | M | | | | | | | | | Disjoint |
| `apps/backend/app/Http/Controllers/Api/SuperAdmin/KillSwitchController.php` | | | M | | | | | | | | Disjoint |
| `apps/backend/routes/super_admin.php` | | | M | | | | | | | | Disjoint |
| `apps/backend/routes/super_admin_billing_cms.php` | | | M | | | | | | | | Disjoint |
| `apps/backend/routes/super_admin_catalog.php` | | | M | | | | | | | | Disjoint |
| `apps/backend/routes/super_admin_ops.php` | | | M | | | | | | | | Disjoint |
| `apps/backend/routes/super_admin_plans_devices.php` | | | M | | | | | | | | Disjoint |
| `apps/backend/routes/super_admin_tenants.php` | | | M | | | | | | | | Disjoint |
| `apps/backend/routes/super_admin_themes.php` | | | M | | | | | | | | Disjoint |
| `apps/backend/routes/super_admin_whatsapp.php` | | | M | | | | | | | | Disjoint |
| `apps/backend/app/Http/Controllers/Api/SuperAdmin/ImpersonationController.php` | | | | M | | | | | | | Disjoint |
| `apps/backend/app/Http/Controllers/Api/SyncController.php` | | | | | M | | | | | `556fe76` | PG fix: `'type' => 'automated'` |
| `apps/backend/app/Models/RegisteredDevice.php` | | | | | M | | | | | | Disjoint |
| `apps/backend/app/Services/Inventory/InventoryLedgerService.php` | | | | | M | | | | | | Disjoint |
| `apps/backend/app/Http/Controllers/Api/SalesController.php` | | | | | | M | | | | `08227be` | Recognize `tenant_admin`, drop legacy `role` check |
| `apps/backend/app/Http/Controllers/Api/TreasuryController.php` | | | | | | M | | | | | Disjoint |
| `apps/backend/app/Http/Controllers/Api/StoreSettingsController.php` | | | | | | | M | | | | Non-protected half of SEC-007 |
| `apps/backend/app/Http/Controllers/Api/MetaWebhookController.php` | | | | | | | | M | | | Disjoint |
| `apps/backend/app/Services/Nova/NovaChatService.php` | | | | | | | | M | | | Disjoint |
| `apps/backend/app/Services/Nova/NovaToolRegistry.php` | | | | | | | | M | | | Disjoint |
| `apps/backend/app/Services/WhatsApp/WhatsAppAutomationService.php` | | | | | | | | M | | | Disjoint |
| `apps/backend/app/Services/Printing/CustomHtmlSanitizer.php` | | | | | | | | | M | | Disjoint |
| `apps/backend/app/Services/Printing/InvoiceTemplateRenderer.php` | | | | | | | | | M | | Disjoint |
| `apps/backend/app/Services/Printing/Renderers/ChromiumPdfRenderer.php` | | | | | | | | | M | | Disjoint |
| `apps/backend/resources/views/printing/document.blade.php` | | | | | | | | | M | | Disjoint |
| `deploy/gotenberg-compose.yml` | | | | | | | | | M | | Disjoint |
| `apps/backend/tests/Feature/BrandAndBarcodeRegistryTest.php` | | | | | M | | | | | | Disjoint |
| `apps/backend/tests/Feature/InventoryLedgerServiceTest.php` | | | | | M | | | | | | Disjoint |
| `apps/backend/tests/Feature/QaAuditFixesUnit1Test.php` | | | | | | | M | | | | Disjoint |
| `apps/backend/tests/Feature/SuperAdminAuthTest.php` | | | M | | | | | | | | Disjoint |
| `apps/backend/tests/Feature/SuperAdminOpsTest.php` | | | M | | | | | | | | Disjoint |
| `apps/backend/tests/Feature/SyncAuthContractTest.php` | | | | | M | | | | | | Disjoint |
| `apps/backend/tests/Feature/WhatsAppPhase3And4Test.php` | | | | | | | | M | | | Disjoint |
| `apps/backend/tests/Feature/Security/TenantIsolationRegressionTest.php` | A | | | | | | | | | `c947f8b` | 16 tests / 67 assertions (PG 16) |
| `apps/backend/tests/Feature/Security/PublicWarrantyTrackingTest.php` | | A | | | | | | | | `2b57645` | 18 tests / 161 assertions (PG 16) |
| `apps/backend/tests/Feature/Security/SuperAdminRoleMatrixTest.php` | | | A | | | | | | | | 8 tests / 260 assertions (PG 16) |
| `apps/backend/tests/Feature/Security/ImpersonationIsolationTest.php` | | | | A | | | | | | | 4 tests / 68 assertions (PG 16) |
| `apps/backend/tests/Feature/Security/OfflineSyncSecurityTest.php` | | | | | A | | | | | | 8 tests / 53 assertions (PG 16) |
| `apps/backend/tests/Feature/Security/PosTreasuryIntegrityTest.php` | | | | | | A | | | | | 8 tests / 73 assertions (PG 16) |
| `apps/backend/tests/Feature/Security/BillingUpgradeSecurityTest.php` | | | | | | | A | | | `556fe76` | 3 tests / 21 assertions (PG 16) |
| `apps/backend/tests/Feature/Security/MetaWebhookAndNovaIsolationTest.php` | | | | | | | | A | | | 3 tests / 50 assertions (PG 16) |
| `apps/backend/tests/Feature/Security/PdfSanitizerSecurityTest.php` | | | | | | | | | A | | 8 tests / 129 assertions (PG 16) |

*Note: `apps/backend/app/Http/Controllers/Api/BillingWebhookController.php` has `0` bytes changed relative to `6198e4c`.*
