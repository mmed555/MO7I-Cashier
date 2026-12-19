# muqtaren_api

Hand-maintained Dart wire DTOs and HTTP clients for MUQTAREN Cashier Laravel APIs.

- Auth: `AuthClient` (`POST /api/auth/login`, `POST /api/auth/logout`) and `SanctumAuthService` session restore. `SanctumSession` is exported from `package:muqtaren_api/auth.dart` (kept off the main barrel so app screens can keep importing it from their auth module).
- Sync: `/api/sync/batch` snake_case envelope serializers
- Catalog: product/unit DTOs + `CatalogProductsClient` (`GET /api/products`, `GET /api/products/{id}`)
- Inventory: warehouse DTOs + `CatalogWarehousesClient` (`GET /api/inventory/warehouses`)
- Sales: invoice DTOs + `SalesInvoicesClient` (`GET /api/sales/invoices`, `{id}`)
- Customers: customer DTOs + `CustomersClient` (`GET /api/customers`, `{id}`)
- Treasury: safe/summary DTOs + `TreasuryClient` (`GET /api/treasury/dashboard`, `/safes`)

OpenAPI codegen may replace hand-maintained codecs later.
