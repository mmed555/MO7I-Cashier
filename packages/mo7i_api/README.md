# mo7i_api

Hand-maintained Dart wire DTOs and HTTP clients for MO7I Laravel APIs.

- Sync: `/api/sync/batch` snake_case envelope serializers
- Catalog: product/unit DTOs + `CatalogProductsClient` (`GET /api/products`, `GET /api/products/{id}`)
- Inventory: warehouse DTOs + `CatalogWarehousesClient` (`GET /api/inventory/warehouses`)

OpenAPI codegen may replace hand-maintained codecs later.
